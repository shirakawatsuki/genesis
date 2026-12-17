"""
Аккаунты и вход.

- Регистрация: код из SMS подтверждает номер (POST /auth/code purpose=register), затем POST /auth/register с паролем.
- Вход: по номеру или e-mail и паролю (POST /auth/login) или по одноразовому коду (POST /auth/verify).
- Восстановление: код из SMS (purpose=reset) + новый пароль; все старые сессии закрываются.
Токен передаётся в заголовке Authorization: Bearer <token>. В базе хранятся только хэши кодов, токенов и паролей.
"""
import hashlib
import hmac
import secrets
import uuid
from dataclasses import dataclass
from datetime import timedelta
from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from . import models
from .database import get_session
from .errors import fail
from .timeutil import now_local

CODE_TTL = timedelta(minutes=5)
CODE_ATTEMPTS = 5
CODE_RESEND = timedelta(seconds=30)
SESSION_TTL = timedelta(days=30)
LOGIN_ATTEMPTS = 5
LOGIN_LOCK = timedelta(minutes=15)
PASSWORD_MIN = 8

# scrypt из стандартной библиотеки: n=2^14, r=8, p=1 — рекомендованные параметры для интерактивного входа
_SCRYPT = {"n": 2**14, "r": 8, "p": 1}


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, dklen=32, **_SCRYPT)
    return f"scrypt${_SCRYPT['n']}${_SCRYPT['r']}${_SCRYPT['p']}${salt.hex()}${dk.hex()}"


def check_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        algo, n, r, p, salt, want = stored.split("$")
        if algo != "scrypt":
            return False
        dk = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), dklen=32, n=int(n), r=int(r), p=int(p))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(dk.hex(), want)


def password_error(password: str) -> str | None:
    if len(password) < PASSWORD_MIN:
        return f"Пароль — минимум {PASSWORD_MIN} символов"
    if len(password) > 128:
        return "Пароль слишком длинный"
    if password.isdigit() or password.isalpha():
        return "Пароль должен содержать буквы и цифры"
    return None


def sha(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def new_code() -> str:
    return f"{secrets.randbelow(10_000):04d}"


def new_token() -> str:
    return secrets.token_urlsafe(32)


def same(a: str, b: str) -> bool:
    return hmac.compare_digest(a, b)


def link_master(session: Session, user: models.User) -> None:
    """Номер мастера из каталога (частного или сотрудника салона) — аккаунт сразу становится аккаунтом мастера."""
    if user.role != "client":
        return
    master = session.scalar(select(models.Master).where(models.Master.phone == user.phone))
    if master:
        user.role, user.master_id, user.salon_id = "master", master.id, master.salon_id
        user.name = user.name or master.name


def get_or_create_user(session: Session, phone: str) -> models.User:
    user = session.scalar(select(models.User).where(models.User.phone == phone))
    if user is None:
        user = models.User(id=str(uuid.uuid4()), phone=phone, role="client", created_at=now_local())
        session.add(user)
    link_master(session, user)
    session.flush()
    return user


def consume_code(session: Session, phone: str, code: str, purpose: str) -> None:
    """Проверяет одноразовый код и гасит его. Ошибки — понятным текстом для пользователя."""
    c = session.scalar(
        select(models.AuthCode)
        .where(models.AuthCode.phone == phone, models.AuthCode.used.is_(False), models.AuthCode.purpose == purpose)
        .order_by(models.AuthCode.created_at.desc())
        .limit(1)
    )
    if not c or c.expires_at < now_local():
        raise fail(400, "Код истёк. Запросите новый.")
    if c.attempts >= CODE_ATTEMPTS:
        raise fail(429, "Слишком много попыток. Запросите новый код.")
    if not same(c.code_hash, sha(phone + code.strip())):
        c.attempts += 1
        session.commit()
        raise fail(400, "Неверный код")
    c.used = True


def log(session: Session, user_id: str | None, action: str, entity: str | None = None, entity_id: str | None = None, **meta) -> None:
    """Запись в журнал действий (коммитит вызывающий)."""
    if user_id:
        session.add(models.ActivityLog(user_id=user_id, action=action, entity=entity, entity_id=entity_id, meta=meta, created_at=now_local()))


def purge_expired(session: Session) -> None:
    """Просроченные коды и сессии не храним: удаляются при каждом новом входе."""
    now = now_local()
    session.execute(delete(models.AuthCode).where(models.AuthCode.expires_at < now))
    session.execute(delete(models.AuthSession).where(models.AuthSession.expires_at < now))


def start_session(session: Session, user: models.User, client: str = "web") -> str:
    token = new_token()
    now = now_local()
    session.add(models.AuthSession(token_hash=sha(token), user_id=user.id, expires_at=now + SESSION_TTL, created_at=now, client=client if client in ("web", "ios", "android") else "web"))
    user.last_login_at = now
    return token


def _bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    kind, _, token = authorization.partition(" ")
    return token.strip() if kind.lower() == "bearer" and token.strip() else None


def optional_user(
    session: Annotated[Session, Depends(get_session)],
    authorization: Annotated[str | None, Header()] = None,
) -> models.User | None:
    token = _bearer(authorization)
    if not token:
        return None
    s = session.get(models.AuthSession, sha(token))
    if not s or s.expires_at < now_local():
        raise fail(401, "Сессия истекла. Войдите заново.")
    return session.get(models.User, s.user_id)


def current_user(user: Annotated[models.User | None, Depends(optional_user)]) -> models.User:
    if user is None:
        raise fail(401, "Войдите по номеру телефона")
    return user


@dataclass(frozen=True)
class Workspace:
    """
    Чей кабинет:
    salon   — владелец салона: весь салон (salon_id);
    private — частный мастер (master_id);
    staff   — мастер-сотрудник салона: только свои записи и своё расписание (master_id, salon_id);
    platform — администратор платформы: все салоны и мастера (только чтение аналитики и акции платформы).
    """

    kind: str
    salon_id: str | None = None
    master_id: str | None = None

    def owns_booking(self, b: models.Booking) -> bool:
        if self.kind == "salon":
            return b.salon_id == self.salon_id
        if self.kind == "staff":
            return b.master_id == self.master_id
        if self.kind == "platform":
            return True
        return b.salon_id is None and b.master_id == self.master_id

    @property
    def manages_catalog(self) -> bool:
        """Услуги, предоплата, фото и акции меняет владелец салона или частный мастер, но не сотрудник."""
        return self.kind in ("salon", "private")


def workspace_of(user: models.User | None) -> Workspace | None:
    if user and user.role == "owner" and user.salon_id:
        return Workspace("salon", salon_id=user.salon_id)
    if user and user.role == "master" and user.master_id:
        if user.salon_id:
            return Workspace("staff", salon_id=user.salon_id, master_id=user.master_id)
        return Workspace("private", master_id=user.master_id)
    return None


def current_workspace(user: Annotated[models.User, Depends(current_user)]) -> Workspace:
    ws = workspace_of(user)
    if ws is None:
        raise fail(403, "Кабинет доступен только владельцу салона или частному мастеру")
    return ws


def current_admin(user: Annotated[models.User, Depends(current_user)]) -> models.User:
    if not user.is_admin:
        raise fail(403, "Только для администратора платформы")
    return user


def catalog_workspace(ws: Annotated[Workspace, Depends(current_workspace)]) -> Workspace:
    if not ws.manages_catalog:
        raise fail(403, "Это меняет владелец салона")
    return ws


OptionalUser = Annotated[models.User | None, Depends(optional_user)]
CurrentUser = Annotated[models.User, Depends(current_user)]
CurrentWorkspace = Annotated[Workspace, Depends(current_workspace)]
CurrentAdmin = Annotated[models.User, Depends(current_admin)]
CatalogWorkspace = Annotated[Workspace, Depends(catalog_workspace)]
