"""Аккаунты: регистрация, вход по паролю или коду, восстановление доступа, профиль и журнал действий."""
import base64
import binascii
import re
import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from .. import config, models, sms
from ..auth import (
    CODE_RESEND,
    CODE_TTL,
    LOGIN_ATTEMPTS,
    LOGIN_LOCK,
    CurrentUser,
    _bearer,
    check_password,
    consume_code,
    get_or_create_user,
    hash_password,
    link_master,
    log,
    new_code,
    password_error,
    purge_expired,
    sha,
    start_session,
)
from ..database import get_session
from ..errors import fail
from ..phone import normalize_phone, phone_error
from ..schemas import Category, City
from ..timeutil import now_local

router = APIRouter(prefix="/auth", tags=["Вход"])
SessionDep = Annotated[Session, Depends(get_session)]
Purpose = Literal["login", "register", "reset"]
ClientKind = Literal["web", "ios", "android"]

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[a-zA-Z]{2,24}$")
CITY_CENTER = {"almaty": (43.2389, 76.9286), "astana": (51.169, 71.449)}
SMS_TEXT = {"login": "код входа", "register": "код регистрации", "reset": "код восстановления доступа"}


class CodeRequest(BaseModel):
    phone: str = Field(examples=["+7 701 000 00 02"])
    purpose: Purpose = "login"


class CodeSent(BaseModel):
    phone: str
    expires_in: int = Field(description="секунд до истечения кода")
    demo_code: str | None = Field(None, description="только в демо-режиме, пока не подключён SMS-провайдер")


class VerifyRequest(BaseModel):
    phone: str
    code: str = Field(examples=["1234"])
    name: str | None = None
    client: ClientKind = "web"


class RegisterRequest(BaseModel):
    phone: str
    code: str = Field(description="код из SMS, запрошенный с purpose=register")
    password: str
    name: str = Field(min_length=1, max_length=80)
    email: str | None = None
    role: Literal["client", "master"] = "client"
    city: City = "almaty"
    categories: list[Category] = Field(default_factory=list, description="для мастера: чем занимается")
    client: ClientKind = "web"


class LoginRequest(BaseModel):
    login: str = Field(description="телефон или e-mail", examples=["+7 701 000 00 02"])
    password: str
    client: ClientKind = "web"


class ForgotRequest(BaseModel):
    phone: str


class ResetRequest(BaseModel):
    phone: str
    code: str
    password: str
    client: ClientKind = "web"


class ProfilePatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=80)
    email: str | None = Field(None, description="пустая строка — удалить e-mail")
    city: City | None = None
    notify: dict[str, bool] | None = Field(None, description="какие уведомления присылать: bookings, reminders, promotions, schedule; push — дублировать в приложение")


class PasswordChange(BaseModel):
    current_password: str | None = Field(None, description="не нужен, если пароль ещё не задан (вход был по коду)")
    new_password: str


class UserOut(BaseModel):
    id: str
    phone: str
    name: str
    email: str | None = None
    role: str = Field(description="client | owner (владелец салона) | master (частный мастер или мастер салона)")
    salon_id: str | None
    master_id: str | None
    is_admin: bool = False
    has_password: bool = False
    city: str | None = None
    notify: dict = Field(default_factory=dict)
    created_at: datetime | None = None
    avatar: str | None = Field(None, description="фото профиля (data:image/…;base64) или null")


class AvatarIn(BaseModel):
    avatar: str | None = Field(None, description="data:image/jpeg|png|webp;base64,… до 400 КБ; null — удалить фото")


class TokenOut(BaseModel):
    token: str
    user: UserOut


class ActivityOut(BaseModel):
    id: int
    action: str
    entity: str | None
    entity_id: str | None
    meta: dict
    created_at: datetime


NOTIFY_DEFAULT = {"bookings": True, "reminders": True, "promotions": True, "schedule": True, "push": True}


def user_out(u: models.User) -> dict:
    return {
        "id": u.id,
        "phone": u.phone,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "salon_id": u.salon_id,
        "master_id": u.master_id,
        "is_admin": bool(u.is_admin),
        "has_password": bool(u.password_hash),
        "city": u.city,
        "notify": {**NOTIFY_DEFAULT, **(u.notify or {})},
        "created_at": u.created_at,
        "avatar": u.avatar,
    }


def _phone(raw: str) -> str:
    if phone_error(raw):
        raise fail(422, "Укажите телефон в формате +7 7XX XXX XX XX")
    return normalize_phone(raw)


def _email(session: Session, raw: str | None, user_id: str | None = None) -> str | None:
    if raw is None or not raw.strip():
        return None
    email = raw.strip().lower()
    if not EMAIL_RE.match(email):
        raise fail(422, "Проверьте e-mail")
    taken = session.scalar(select(models.User.id).where(func.lower(models.User.email) == email, models.User.id != (user_id or "")))
    if taken:
        raise fail(409, "Этот e-mail уже привязан к другому аккаунту")
    return email


def _check_password(pw: str) -> None:
    err = password_error(pw)
    if err:
        raise fail(422, err)


def _issue(session: Session, user: models.User, client: str, action: str) -> dict:
    token = start_session(session, user, client)
    log(session, user.id, action, client=client)
    session.commit()
    return {"token": token, "user": user_out(user)}


@router.post("/code", response_model=CodeSent, summary="Отправить код из SMS (вход, регистрация или восстановление)")
def send_code(body: CodeRequest, session: SessionDep):
    phone = _phone(body.phone)
    now = now_local()
    purge_expired(session)
    user = session.scalar(select(models.User).where(models.User.phone == phone))
    if body.purpose == "register" and user and user.password_hash:
        raise fail(409, "Аккаунт с этим номером уже есть — войдите или восстановите пароль")
    if body.purpose == "reset" and not user:
        raise fail(404, "Аккаунт с этим номером не найден — зарегистрируйтесь")
    last = session.scalar(select(models.AuthCode).where(models.AuthCode.phone == phone).order_by(models.AuthCode.created_at.desc()).limit(1))
    if last and now - last.created_at < CODE_RESEND:
        raise fail(429, "Код уже отправлен. Повторно — через 30 секунд.")
    code = new_code()
    session.add(models.AuthCode(phone=phone, code_hash=sha(phone + code), expires_at=now + CODE_TTL, created_at=now, purpose=body.purpose))
    session.commit()
    sms.send(phone, f"Genesis: {SMS_TEXT[body.purpose]} {code}")
    return {"phone": phone, "expires_in": int(CODE_TTL.total_seconds()), "demo_code": code if config.DEMO_AUTH else None}


@router.post("/verify", response_model=TokenOut, summary="Войти по коду из SMS")
def verify(body: VerifyRequest, session: SessionDep):
    phone = normalize_phone(body.phone)
    consume_code(session, phone, body.code, "login")
    user = get_or_create_user(session, phone)
    if body.name and not user.name:
        user.name = body.name.strip()[:80]
    return _issue(session, user, body.client, "login_code")


def _create_private_master(session: Session, user: models.User, body: RegisterRequest) -> None:
    """Новый частный мастер: карточка в каталоге с базовым графиком, дальше он сам добавляет услуги и фото."""
    lat, lng = CITY_CENTER[body.city]
    mid = str(uuid.uuid4())
    session.add(
        models.Master(
            id=mid,
            salon_id=None,
            city=body.city,
            name=user.name,
            role={"ru": "Мастер", "kk": "Шебер", "en": "Beauty specialist"},
            categories=list(dict.fromkeys(body.categories)) or ["nails"],
            experience_years=0,
            rating=0.0,
            reviews_count=0,
            bio={"ru": "", "kk": "", "en": ""},
            avatar={"id": str(uuid.uuid4()), "url": None, "gradient": ["#33456C", "#7B5CC4"], "caption": {"ru": "", "kk": "", "en": ""}},
            portfolio=[],
            working_days=[1, 2, 3, 4, 5, 6],
            working_hours={"start": "10:00", "end": "19:00"},
            break_hours=None,
            home_visit=False,
            lat=lat,
            lng=lng,
            phone=user.phone,
            price_level=1,
            prepay_policy={"enabled": False, "mode": "fixed", "amount": 2000, "percent": 20},
            auto_confirm=True,
        )
    )
    user.role, user.master_id, user.salon_id = "master", mid, None


@router.post("/register", response_model=TokenOut, status_code=201, summary="Регистрация клиента или мастера")
def register(body: RegisterRequest, session: SessionDep):
    phone = _phone(body.phone)
    _check_password(body.password)
    existing = session.scalar(select(models.User).where(models.User.phone == phone))
    if existing and existing.password_hash:
        raise fail(409, "Аккаунт с этим номером уже есть — войдите или восстановите пароль")
    email = _email(session, body.email, existing.id if existing else None)
    consume_code(session, phone, body.code, "register")
    user = get_or_create_user(session, phone)  # аккаунт, которым уже входили по коду, получает пароль
    user.name = body.name.strip()[:80]
    user.email = email
    user.city = body.city
    user.password_hash = hash_password(body.password)
    user.updated_at = now_local()
    if body.role == "master" and user.role == "client":
        _create_private_master(session, user, body)
    session.flush()
    return _issue(session, user, body.client, "register")


@router.post("/login", response_model=TokenOut, summary="Войти по телефону или e-mail и паролю")
def login(body: LoginRequest, session: SessionDep):
    raw = body.login.strip()
    if "@" in raw:
        user = session.scalar(select(models.User).where(func.lower(models.User.email) == raw.lower()))
    else:
        user = session.scalar(select(models.User).where(models.User.phone == normalize_phone(raw))) if not phone_error(raw) else None
    now = now_local()
    if user and user.locked_until and user.locked_until > now:
        mins = max(1, int((user.locked_until - now).total_seconds() // 60) + 1)
        raise fail(429, f"Слишком много неудачных попыток. Попробуйте через {mins} мин или восстановите пароль.")
    if not user or not check_password(body.password, user.password_hash):
        if user:
            user.failed_logins = (user.failed_logins or 0) + 1
            if user.failed_logins >= LOGIN_ATTEMPTS:
                user.failed_logins, user.locked_until = 0, now + LOGIN_LOCK
                log(session, user.id, "login_locked")
            session.commit()
        raise fail(401, "Неверный логин или пароль")
    user.failed_logins, user.locked_until = 0, None
    link_master(session, user)
    return _issue(session, user, body.client, "login_password")


@router.post("/password/forgot", response_model=CodeSent, summary="Восстановление доступа: код из SMS")
def forgot(body: ForgotRequest, session: SessionDep):
    return send_code(CodeRequest(phone=body.phone, purpose="reset"), session)


@router.post("/password/reset", response_model=TokenOut, summary="Новый пароль по коду из SMS; все старые сессии закрываются")
def reset(body: ResetRequest, session: SessionDep):
    phone = _phone(body.phone)
    _check_password(body.password)
    user = session.scalar(select(models.User).where(models.User.phone == phone))
    if not user:
        raise fail(404, "Аккаунт с этим номером не найден")
    consume_code(session, phone, body.code, "reset")
    user.password_hash = hash_password(body.password)
    user.failed_logins, user.locked_until, user.updated_at = 0, None, now_local()
    session.execute(delete(models.AuthSession).where(models.AuthSession.user_id == user.id))
    log(session, user.id, "password_reset")
    return _issue(session, user, body.client, "login_password")


@router.get("/me", response_model=UserOut, summary="Кто вошёл")
def me(user: CurrentUser):
    return user_out(user)


@router.patch("/me", response_model=UserOut, summary="Изменить личные данные")
def patch_me(body: ProfilePatch, session: SessionDep, user: CurrentUser):
    changed = []
    if body.name is not None and body.name.strip():
        user.name = body.name.strip()[:80]
        changed.append("name")
        if user.role == "master" and user.master_id and not user.salon_id:
            m = session.get(models.Master, user.master_id)
            if m:
                m.name = user.name  # карточка частного мастера в каталоге — то же имя
    if body.email is not None:
        user.email = _email(session, body.email, user.id)
        changed.append("email")
    if body.city is not None:
        user.city = body.city
        changed.append("city")
    if body.notify is not None:
        user.notify = {k: bool(v) for k, v in body.notify.items() if k in NOTIFY_DEFAULT}
        changed.append("notify")
    if changed:
        user.updated_at = now_local()
        log(session, user.id, "profile_update", fields=changed)
        session.commit()
    return user_out(user)


MAX_AVATAR_CHARS = 400_000
AVATAR_PREFIXES = ("data:image/jpeg;base64,", "data:image/png;base64,", "data:image/webp;base64,")


@router.put("/me/avatar", response_model=UserOut, summary="Загрузить или удалить фото профиля")
def put_avatar(body: AvatarIn, session: SessionDep, user: CurrentUser):
    pic = (body.avatar or "").strip() or None
    if pic is not None:
        if not pic.startswith(AVATAR_PREFIXES):
            raise fail(422, "Фото — изображение JPEG, PNG или WebP")
        if len(pic) > MAX_AVATAR_CHARS:
            raise fail(422, "Фото слишком большое — до 300 КБ")
        try:
            base64.b64decode(pic.split(",", 1)[1], validate=True)
        except (binascii.Error, ValueError):
            raise fail(422, "Файл фото повреждён")
    user.avatar = pic
    user.updated_at = now_local()
    if user.role == "master" and user.master_id and not user.salon_id:
        m = session.get(models.Master, user.master_id)
        if m:
            # карточка частного мастера в каталоге показывает то же фото
            m.avatar = {**(m.avatar or {}), "url": pic}
    log(session, user.id, "avatar_update" if pic else "avatar_remove")
    session.commit()
    return user_out(user)


@router.post("/me/password", status_code=204, summary="Сменить или задать пароль")
def change_password(body: PasswordChange, session: SessionDep, user: CurrentUser, authorization: Annotated[str | None, Header()] = None):
    if user.password_hash and not check_password(body.current_password or "", user.password_hash):
        raise fail(400, "Текущий пароль указан неверно")
    _check_password(body.new_password)
    user.password_hash = hash_password(body.new_password)
    user.updated_at = now_local()
    # другие устройства выходят, текущее остаётся
    keep = sha(_bearer(authorization) or "")
    session.execute(delete(models.AuthSession).where(models.AuthSession.user_id == user.id, models.AuthSession.token_hash != keep))
    log(session, user.id, "password_change")
    session.commit()


@router.get("/me/activity", response_model=list[ActivityOut], summary="Журнал моих действий")
def activity(session: SessionDep, user: CurrentUser, limit: Annotated[int, Query(ge=1, le=200)] = 50, offset: Annotated[int, Query(ge=0)] = 0):
    rows = session.scalars(
        select(models.ActivityLog)
        .where(models.ActivityLog.user_id == user.id)
        .order_by(models.ActivityLog.created_at.desc(), models.ActivityLog.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return [{"id": r.id, "action": r.action, "entity": r.entity, "entity_id": r.entity_id, "meta": r.meta or {}, "created_at": r.created_at} for r in rows]


@router.post("/logout", status_code=204, summary="Выйти")
def logout(session: SessionDep, user: CurrentUser, authorization: Annotated[str | None, Header()] = None):
    token = _bearer(authorization)
    s = session.get(models.AuthSession, sha(token)) if token else None
    if s:
        session.delete(s)
        session.execute(delete(models.DeviceToken).where(models.DeviceToken.user_id == user.id, models.DeviceToken.session_hash == s.token_hash))
        log(session, user.id, "logout")
        session.commit()


DELETED_NAME = "Удалённый клиент"
DELETED_PHONE = "+70000000000"


@router.delete(
    "/me",
    status_code=204,
    summary="Удалить аккаунт и мои данные",
    description="Удаляет пользователя, его сессии, коды входа, избранное, уведомления и журнал. В прошедших записях имя, телефон, "
    "комментарий и фото заменяются обезличенными значениями (салону остаётся только факт визита для учёта). "
    "Если есть предстоящие записи — сначала их нужно отменить (409). Аккаунты салонов и мастеров удаляются через поддержку (403).",
)
def delete_me(session: SessionDep, user: CurrentUser):
    if user.role != "client":
        raise fail(403, "Аккаунт салона или мастера удаляется через поддержку: в нём записи и расписание других людей.")
    now = now_local()
    mine = or_(models.Booking.phone == user.phone, models.Booking.user_id == user.id)
    upcoming = session.scalar(select(models.Booking.id).where(mine, models.Booking.status == "confirmed", models.Booking.ends_at > now).limit(1))
    if upcoming:
        raise fail(409, "Сначала отмените предстоящие записи — мастер ждёт вас.")
    session.execute(
        update(models.Booking)
        .where(mine)
        .values(client_name=DELETED_NAME, phone=DELETED_PHONE, comment="", reference_text="", reference_photos=[], manage_token_hash=None, user_id=None)
    )
    for model in (models.Favorite, models.AuthSession, models.ActivityLog, models.Notification, models.DeviceToken):
        session.execute(delete(model).where(model.user_id == user.id))
    session.execute(delete(models.AuthCode).where(models.AuthCode.phone == user.phone))
    session.execute(delete(models.Lead).where(models.Lead.phone == user.phone))
    session.delete(user)
    session.commit()
