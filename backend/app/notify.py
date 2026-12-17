"""
Уведомления: запись в таблицу notifications (сайт показывает их в колокольчике, приложение получает push).

Текст хранится по-русски как запасной, а сайт и приложение строят фразу на языке интерфейса по kind и data.
Кому: клиенту — по аккаунту записи (user_id) или по номеру телефона; мастеру — по аккаунту мастера;
салону — владельцу. Учитываются настройки пользователя (user.notify).
"""
import uuid
from collections.abc import Iterable

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from . import models
from .timeutil import now_local

# kind → настройка пользователя, которая его включает
PREF = {
    "booking_new": "bookings",
    "booking_confirmed": "bookings",
    "booking_cancelled": "bookings",
    "booking_moved": "bookings",
    "booking_pending": "bookings",
    "reminder": "reminders",
    "promotion": "promotions",
    "schedule": "schedule",
}


def _wants(user: models.User, kind: str) -> bool:
    pref = PREF.get(kind)
    return not pref or (user.notify or {}).get(pref, True)


def send(session: Session, users: Iterable[models.User], kind: str, title: str, body: str, data: dict | None = None) -> int:
    """Создаёт уведомления (коммитит вызывающий). Возвращает, скольким пользователям."""
    now = now_local()
    seen: set[str] = set()
    for u in users:
        if u is None or u.id in seen or not _wants(u, kind):
            continue
        seen.add(u.id)
        session.add(models.Notification(id=str(uuid.uuid4()), user_id=u.id, kind=kind, title=title, body=body, data=data or {}, created_at=now))
    return len(seen)


def client_of(session: Session, b: models.Booking) -> list[models.User]:
    conds = [models.User.phone == b.phone]
    if b.user_id:
        conds.append(models.User.id == b.user_id)
    return list(session.scalars(select(models.User).where(or_(*conds))))


def business_of(session: Session, b: models.Booking) -> list[models.User]:
    """Мастер записи и (для салона) владелец салона."""
    conds = [models.User.master_id == b.master_id]
    if b.salon_id:
        conds.append((models.User.role == "owner") & (models.User.salon_id == b.salon_id))
    return list(session.scalars(select(models.User).where(or_(*conds))))


def booking_data(b: models.Booking, service_name: dict | None = None, master_name: str | None = None, **extra) -> dict:
    from .timeutil import to_iso

    return {"booking_id": b.id, "starts_at": to_iso(b.starts_at), "service": service_name or {}, "master": master_name or "", "client": b.client_name, **extra}
