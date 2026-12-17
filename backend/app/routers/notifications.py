"""Уведомления пользователя: список, счётчик непрочитанных, отметка «прочитано», push-токены устройств."""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .. import models
from ..auth import CurrentAdmin, CurrentUser, _bearer, sha
from ..database import get_session
from ..timeutil import now_local, to_iso

router = APIRouter(prefix="/notifications", tags=["Уведомления"])
SessionDep = Annotated[Session, Depends(get_session)]


class NotificationOut(BaseModel):
    id: str
    kind: str = Field(description="booking_new | booking_pending | booking_confirmed | booking_cancelled | booking_moved | reminder | promotion | schedule")
    title: str
    body: str
    data: dict
    read: bool
    created_at: str


class NotificationsPage(BaseModel):
    items: list[NotificationOut]
    unread: int


class ReadRequest(BaseModel):
    ids: list[str] | None = Field(None, description="какие отметить; не передано — все")


class DeviceIn(BaseModel):
    token: str = Field(min_length=10, max_length=200, description="Expo push token: ExponentPushToken[…]")
    platform: Literal["ios", "android"]
    lang: Literal["ru", "kk", "en"] = "ru"


def _out(n: models.Notification) -> dict:
    return {"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "data": n.data or {}, "read": n.read_at is not None, "created_at": to_iso(n.created_at)}


@router.get("", response_model=NotificationsPage, summary="Мои уведомления (новые сверху)")
def list_notifications(session: SessionDep, user: CurrentUser, limit: Annotated[int, Query(ge=1, le=100)] = 30, unread_only: bool = False):
    q = select(models.Notification).where(models.Notification.user_id == user.id)
    if unread_only:
        q = q.where(models.Notification.read_at.is_(None))
    rows = session.scalars(q.order_by(models.Notification.created_at.desc()).limit(limit))
    unread = session.scalar(select(func.count()).select_from(models.Notification).where(models.Notification.user_id == user.id, models.Notification.read_at.is_(None)))
    return {"items": [_out(n) for n in rows], "unread": unread or 0}


@router.post("/read", status_code=204, summary="Отметить прочитанными")
def mark_read(body: ReadRequest, session: SessionDep, user: CurrentUser):
    q = update(models.Notification).where(models.Notification.user_id == user.id, models.Notification.read_at.is_(None))
    if body.ids is not None:
        q = q.where(models.Notification.id.in_(body.ids))
    session.execute(q.values(read_at=now_local()))
    session.commit()


@router.post("/devices", status_code=204, summary="Push-токен устройства (приложение присылает после входа)")
def register_device(body: DeviceIn, session: SessionDep, user: CurrentUser, authorization: Annotated[str | None, Header()] = None):
    now = now_local()
    d = session.get(models.DeviceToken, body.token)
    if d is None:
        d = models.DeviceToken(token=body.token, created_at=now)
        session.add(d)
    d.user_id, d.platform, d.lang, d.last_seen_at = user.id, body.platform, body.lang, now
    d.session_hash = sha(_bearer(authorization) or "")
    session.commit()


@router.delete("/devices/{token}", status_code=204, summary="Отключить push на устройстве")
def unregister_device(token: str, session: SessionDep, user: CurrentUser):
    d = session.get(models.DeviceToken, token)
    if d and d.user_id == user.id:
        session.delete(d)
        session.commit()


@router.post("/jobs/run", summary="Запустить напоминания и push сейчас (администратор; обычно — автоматически раз в минуту)")
def run_jobs(session: SessionDep, admin: CurrentAdmin):
    from .. import jobs

    return jobs.run_once(session)
