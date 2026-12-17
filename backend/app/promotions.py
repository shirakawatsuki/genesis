"""
Акции: к каким услугам применимы, какая скидка, резерв лимита использований и статистика эффективности.

Владелец акции — салон (salon_id), частный мастер (master_id) или вся платформа (оба пусты, создаёт администратор).
Акция действует на визиты с starts_on по ends_on включительно. Лимит max_uses резервируется атомарно
(UPDATE … WHERE uses < max_uses) при создании записи и возвращается, если запись отменили.
"""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from . import models
from .catalog import Catalog
from .timeutil import today


def discount_for(p: models.Promotion, price: int) -> int:
    if p.discount_pct:
        return min(price, price * p.discount_pct // 100)
    return min(price, p.discount_fixed or 0)


def covers_service(cat: Catalog, p: models.Promotion, svc: models.Service) -> bool:
    if p.service_ids and svc.id not in p.service_ids:
        return False
    if p.salon_id:
        return svc.salon_id == p.salon_id
    if p.master_id:
        return svc.salon_id is None and p.master_id in cat.service_masters.get(svc.id, [])
    return True


def city_of(cat: Catalog, p: models.Promotion) -> str | None:
    if p.salon_id and p.salon_id in cat.salons:
        return cat.salons[p.salon_id].city
    if p.master_id and p.master_id in cat.masters:
        return cat.masters[p.master_id].city
    return None


def is_running(p: models.Promotion, on: date | None = None) -> bool:
    d = on or today()
    return p.is_active and p.starts_on <= d <= p.ends_on and (p.max_uses is None or p.uses < p.max_uses)


def applicable(cat: Catalog, p: models.Promotion, svc: models.Service, visit: date) -> str | None:
    """None — акция подходит; иначе текст ошибки для клиента."""
    if not p.is_active or p.ends_on < today():
        return "Акция уже закончилась"
    if not (p.starts_on <= visit <= p.ends_on):
        return f"Акция действует на визиты с {p.starts_on:%d.%m} по {p.ends_on:%d.%m}"
    if p.weekdays and visit.isoweekday() not in p.weekdays:
        return "Акция действует только в определённые дни недели — выберите другой день"
    if p.max_uses is not None and p.uses >= p.max_uses:
        return "Места по акции закончились"
    if not covers_service(cat, p, svc):
        return "Акция не распространяется на эту услугу"
    return None


def reserve(session: Session, promotion_id: str) -> bool:
    """Атомарно занимает одно использование. False — лимит исчерпан (кто-то успел раньше)."""
    q = (
        update(models.Promotion)
        .where(models.Promotion.id == promotion_id)
        .where((models.Promotion.max_uses.is_(None)) | (models.Promotion.uses < models.Promotion.max_uses))
        .values(uses=models.Promotion.uses + 1)
    )
    return session.execute(q).rowcount == 1


def release(session: Session, b: models.Booking) -> None:
    """Запись по акции отменили — использование возвращается."""
    if b.promotion_id:
        session.execute(
            update(models.Promotion).where(models.Promotion.id == b.promotion_id, models.Promotion.uses > 0).values(uses=models.Promotion.uses - 1)
        )


def owner_bookings(session: Session, p: models.Promotion, a: date, b: date) -> list[models.Booking]:
    q = select(models.Booking).where(
        models.Booking.starts_at >= _dt(a), models.Booking.starts_at < _dt(b + timedelta(days=1))
    )
    if p.salon_id:
        q = q.where(models.Booking.salon_id == p.salon_id)
    elif p.master_id:
        q = q.where(models.Booking.master_id == p.master_id, models.Booking.salon_id.is_(None))
    return list(session.scalars(q))


def _dt(d: date):
    from datetime import datetime

    return datetime(d.year, d.month, d.day)


def stats(session: Session, p: models.Promotion) -> dict:
    """Эффективность: записи и выручка по акции, сумма скидок, новые клиенты, спрос до и во время акции."""
    rows = list(session.scalars(select(models.Booking).where(models.Booking.promotion_id == p.id)))
    active = [x for x in rows if x.status != "cancelled"]
    done = [x for x in rows if x.status == "completed"]
    phones = {x.phone for x in active}
    new_clients = 0
    if phones:
        q = select(models.Booking.phone, models.Booking.starts_at, models.Booking.id).where(models.Booking.phone.in_(phones))
        if p.salon_id:
            q = q.where(models.Booking.salon_id == p.salon_id)
        elif p.master_id:
            q = q.where(models.Booking.master_id == p.master_id)
        first: dict[str, tuple] = {}
        for phone, starts, bid in session.execute(q):
            if phone not in first or starts < first[phone][0]:
                first[phone] = (starts, bid)
        promo_ids = {x.id for x in active}
        new_clients = sum(1 for v in first.values() if v[1] in promo_ids)

    # спрос во время акции против такого же отрезка до неё (только прошедшие дни, только для салона/мастера)
    uplift = None
    end = min(p.ends_on, today() - timedelta(days=1))
    if (p.salon_id or p.master_id) and end >= p.starts_on:
        n = (end - p.starts_on).days + 1
        during = [x for x in owner_bookings(session, p, p.starts_on, end) if x.status != "cancelled"]
        before = [x for x in owner_bookings(session, p, p.starts_on - timedelta(days=n), p.starts_on - timedelta(days=1)) if x.status != "cancelled"]
        uplift = {
            "days": n,
            "during": len(during),
            "before": len(before),
            "change": round((len(during) - len(before)) / len(before), 4) if before else None,
        }
    return {
        "bookings": len(active),
        "completed": len(done),
        "cancelled": len(rows) - len(active),
        "revenue": sum(x.price for x in done),
        "discount_total": sum(x.discount or 0 for x in active),
        "avg_check": round(sum(x.price for x in done) / len(done)) if done else 0,
        "new_clients": new_clients,
        "uplift": uplift,
    }
