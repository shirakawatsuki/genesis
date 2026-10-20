"""
Вход по номеру телефона: POST /auth/code → код (SMS; в демо — в ответе), POST /auth/verify → токен.
Токен передаётся в заголовке Authorization: Bearer <token>. В базе хранятся только хэши кодов и токенов.
"""
import hashlib
import hmac
import secrets
import uuid
from datetime import timedelta
from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .database import get_session
from .errors import fail
from .timeutil import now_local

CODE_TTL = timedelta(minutes=5)
CODE_ATTEMPTS = 5
CODE_RESEND = timedelta(seconds=30)
SESSION_TTL = timedelta(days=30)


def sha(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def new_code() -> str:
    return f"{secrets.randbelow(10_000):04d}"


def new_token() -> str:
    return secrets.token_urlsafe(32)


def same(a: str, b: str) -> bool:
    return hmac.compare_digest(a, b)


def get_or_create_user(session: Session, phone: str) -> models.User:
    user = session.scalar(select(models.User).where(models.User.phone == phone))
    if user is None:
        user = models.User(id=str(uuid.uuid4()), phone=phone, role="client", created_at=now_local())
        session.add(user)
        session.flush()
    return user


def start_session(session: Session, user: models.User) -> str:
    token = new_token()
    now = now_local()
    session.add(models.AuthSession(token_hash=sha(token), user_id=user.id, expires_at=now + SESSION_TTL, created_at=now))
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


def current_owner(user: Annotated[models.User, Depends(current_user)]) -> models.User:
    if user.role != "owner" or not user.salon_id:
        raise fail(403, "Кабинет доступен только владельцу салона")
    return user


OptionalUser = Annotated[models.User | None, Depends(optional_user)]
CurrentUser = Annotated[models.User, Depends(current_user)]
CurrentOwner = Annotated[models.User, Depends(current_owner)]
