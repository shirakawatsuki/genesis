"""Вход по номеру телефона."""
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config, models, sms
from ..auth import CODE_ATTEMPTS, CODE_RESEND, CODE_TTL, CurrentUser, _bearer, get_or_create_user, new_code, same, sha, start_session
from ..database import get_session
from ..errors import fail
from ..phone import normalize_phone, phone_error
from ..timeutil import now_local

router = APIRouter(prefix="/auth", tags=["Вход"])
SessionDep = Annotated[Session, Depends(get_session)]


class CodeRequest(BaseModel):
    phone: str = Field(examples=["+7 701 000 00 02"])


class CodeSent(BaseModel):
    phone: str
    expires_in: int = Field(description="секунд до истечения кода")
    demo_code: str | None = Field(None, description="только в демо-режиме, пока не подключён SMS-провайдер")


class VerifyRequest(BaseModel):
    phone: str
    code: str = Field(examples=["1234"])
    name: str | None = None


class UserOut(BaseModel):
    id: str
    phone: str
    name: str
    role: str = Field(description="client | owner (владелец салона) | master (частный мастер)")
    salon_id: str | None
    master_id: str | None


class TokenOut(BaseModel):
    token: str
    user: UserOut


def user_out(u: models.User) -> dict:
    return {"id": u.id, "phone": u.phone, "name": u.name, "role": u.role, "salon_id": u.salon_id, "master_id": u.master_id}


@router.post("/code", response_model=CodeSent, summary="Отправить код входа")
def send_code(body: CodeRequest, session: SessionDep):
    if phone_error(body.phone):
        raise fail(422, "Укажите телефон в формате +7 7XX XXX XX XX")
    phone = normalize_phone(body.phone)
    now = now_local()
    last = session.scalar(select(models.AuthCode).where(models.AuthCode.phone == phone).order_by(models.AuthCode.created_at.desc()).limit(1))
    if last and now - last.created_at < CODE_RESEND:
        raise fail(429, "Код уже отправлен. Повторно — через 30 секунд.")
    code = new_code()
    session.add(models.AuthCode(phone=phone, code_hash=sha(phone + code), expires_at=now + CODE_TTL, created_at=now))
    session.commit()
    sms.send(phone, f"Genesis: код входа {code}")
    return {"phone": phone, "expires_in": int(CODE_TTL.total_seconds()), "demo_code": code if config.DEMO_AUTH else None}


@router.post("/verify", response_model=TokenOut, summary="Подтвердить код и получить токен")
def verify(body: VerifyRequest, session: SessionDep):
    phone = normalize_phone(body.phone)
    now = now_local()
    c = session.scalar(
        select(models.AuthCode).where(models.AuthCode.phone == phone, models.AuthCode.used.is_(False)).order_by(models.AuthCode.created_at.desc()).limit(1)
    )
    if not c or c.expires_at < now:
        raise fail(400, "Код истёк. Запросите новый.")
    if c.attempts >= CODE_ATTEMPTS:
        raise fail(429, "Слишком много попыток. Запросите новый код.")
    if not same(c.code_hash, sha(phone + body.code.strip())):
        c.attempts += 1
        session.commit()
        raise fail(400, "Неверный код")
    c.used = True
    user = get_or_create_user(session, phone)
    if body.name and not user.name:
        user.name = body.name.strip()[:80]
    token = start_session(session, user)
    session.commit()
    return {"token": token, "user": user_out(user)}


@router.get("/me", response_model=UserOut, summary="Кто вошёл")
def me(user: CurrentUser):
    return user_out(user)


@router.post("/logout", status_code=204, summary="Выйти")
def logout(session: SessionDep, _: CurrentUser, authorization: Annotated[str | None, Header()] = None):
    token = _bearer(authorization)
    s = session.get(models.AuthSession, sha(token)) if token else None
    if s:
        session.delete(s)
        session.commit()
