"""
Вход по номеру телефона: POST /auth/code → код (SMS; в демо — в ответе), POST /auth/verify → токен.
Токен передаётся в заголовке Authorization: Bearer <token>. В базе хранятся только хэши кодов и токенов.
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
    # номер частного мастера из каталога — вход сразу в его кабинет
    if user.role == "client":
        master = session.scalar(select(models.Master).where(models.Master.phone == phone, models.Master.salon_id.is_(None)))
        if master:
            user.role, user.master_id = "master", master.id
            user.name = user.name or master.name
    session.flush()
    return user


def purge_expired(session: Session) -> None:
    """Просроченные коды и сессии не храним: удаляются при каждом новом входе."""
    now = now_local()
    session.execute(delete(models.AuthCode).where(models.AuthCode.expires_at < now))
    session.execute(delete(models.AuthSession).where(models.AuthSession.expires_at < now))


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


@dataclass(frozen=True)
class Workspace:
    """Чей кабинет: салона (salon_id) или частного мастера (master_id)."""

    kind: str  # salon | private
    salon_id: str | None = None
    master_id: str | None = None

    def owns_booking(self, b: models.Booking) -> bool:
        if self.kind == "salon":
            return b.salon_id == self.salon_id
        return b.salon_id is None and b.master_id == self.master_id


def workspace_of(user: models.User | None) -> Workspace | None:
    if user and user.role == "owner" and user.salon_id:
        return Workspace("salon", salon_id=user.salon_id)
    if user and user.role == "master" and user.master_id:
        return Workspace("private", master_id=user.master_id)
    return None


def current_workspace(user: Annotated[models.User, Depends(current_user)]) -> Workspace:
    ws = workspace_of(user)
    if ws is None:
        raise fail(403, "Кабинет доступен только владельцу салона или частному мастеру")
    return ws


OptionalUser = Annotated[models.User | None, Depends(optional_user)]
CurrentUser = Annotated[models.User, Depends(current_user)]
CurrentWorkspace = Annotated[Workspace, Depends(current_workspace)]
