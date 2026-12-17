"""
Акции: публичный список действующих акций, управление акциями в кабинете (владелец салона, частный мастер)
и акции платформы (администратор). Применение акции — при записи (POST /bookings, поле promotion_id).
"""
import uuid
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import models, notify
from .. import promotions as promo
from ..auth import CatalogWorkspace, CurrentAdmin, CurrentUser, log
from ..catalog import Catalog
from ..database import get_session
from ..errors import fail
from ..timeutil import now_local, today

router = APIRouter(tags=["Акции"])
SessionDep = Annotated[Session, Depends(get_session)]
MAX_DAYS = 366


class PromotionIn(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    description: str = Field("", max_length=600)
    service_ids: list[str] = Field(default_factory=list, description="пусто — все услуги владельца")
    weekdays: list[int] = Field(default_factory=list, description="дни недели визита 1–7; пусто — любой")
    discount_pct: int | None = Field(None, ge=1, le=90)
    discount_fixed: int | None = Field(None, ge=100, le=1_000_000)
    starts_on: date
    ends_on: date
    max_uses: int | None = Field(None, ge=1, le=100_000)
    is_active: bool = True
    notify_clients: bool = Field(True, description="разослать уведомление клиентам (только при создании)")


class PromotionPatch(BaseModel):
    title: str | None = Field(None, min_length=3, max_length=120)
    description: str | None = Field(None, max_length=600)
    service_ids: list[str] | None = None
    weekdays: list[int] | None = None
    discount_pct: int | None = Field(None, ge=1, le=90)
    discount_fixed: int | None = Field(None, ge=100, le=1_000_000)
    starts_on: date | None = None
    ends_on: date | None = None
    max_uses: int | None = Field(None, ge=1, le=100_000)
    is_active: bool | None = None


class Owner:
    def __init__(self, salon_id: str | None = None, master_id: str | None = None, user: models.User | None = None):
        self.salon_id, self.master_id, self.user = salon_id, master_id, user

    def owns(self, p: models.Promotion) -> bool:
        return p.salon_id == self.salon_id and p.master_id == self.master_id

    def query(self):
        return select(models.Promotion).where(
            models.Promotion.salon_id.is_(None) if self.salon_id is None else models.Promotion.salon_id == self.salon_id,
            models.Promotion.master_id.is_(None) if self.master_id is None else models.Promotion.master_id == self.master_id,
        )


def business_owner(ws: CatalogWorkspace) -> Owner:
    return Owner(salon_id=ws.salon_id if ws.kind == "salon" else None, master_id=ws.master_id if ws.kind == "private" else None)


def admin_owner(user: CurrentAdmin) -> Owner:
    return Owner(user=user)


def out(cat: Catalog, p: models.Promotion, with_stats: dict | None = None) -> dict:
    salon = cat.salons.get(p.salon_id) if p.salon_id else None
    master = cat.masters.get(p.master_id) if p.master_id else None
    d = today()
    state = "inactive" if not p.is_active else "ended" if p.ends_on < d else "scheduled" if p.starts_on > d else "exhausted" if p.max_uses is not None and p.uses >= p.max_uses else "running"
    data = {
        "id": p.id,
        "title": p.title,
        "description": p.description,
        "owner": {"kind": "salon" if salon else "master" if master else "platform", "id": p.salon_id or p.master_id, "name": salon.name if salon else master.name if master else "Genesis"},
        "city": promo.city_of(cat, p),
        "service_ids": p.service_ids or [],
        "weekdays": p.weekdays or [],
        "services": [{"id": sid, "name": cat.services[sid].name, "price": cat.services[sid].price} for sid in (p.service_ids or []) if sid in cat.services],
        "discount_pct": p.discount_pct,
        "discount_fixed": p.discount_fixed,
        "starts_on": p.starts_on.isoformat(),
        "ends_on": p.ends_on.isoformat(),
        "max_uses": p.max_uses,
        "uses": p.uses,
        "remaining": None if p.max_uses is None else max(0, p.max_uses - p.uses),
        "is_active": p.is_active,
        "state": state,
    }
    if with_stats is not None:
        data["stats"] = with_stats
    return data


def _weekdays(v: list[int]) -> list[int]:
    if any(d < 1 or d > 7 for d in v):
        raise fail(422, "Дни недели — числа от 1 (пн) до 7 (вс)")
    return sorted(set(v))


def _validate(cat: Catalog, owner: Owner, pct: int | None, fixed: int | None, a: date, b: date, service_ids: list[str], new: bool) -> None:
    if (pct is None) == (fixed is None):
        raise fail(422, "Укажите скидку: процент или сумму")
    if b < a:
        raise fail(422, "Дата окончания раньше начала")
    if (b - a).days > MAX_DAYS:
        raise fail(422, "Акция — не дольше года")
    if new and b < today():
        raise fail(422, "Акция уже закончилась бы — выберите даты в будущем")
    probe = models.Promotion(salon_id=owner.salon_id, master_id=owner.master_id, service_ids=[])
    for sid in service_ids:
        svc = cat.services.get(sid)
        if not svc or not promo.covers_service(cat, probe, svc):
            raise fail(422, "В акции есть чужая или несуществующая услуга")


def _announce(session: Session, cat: Catalog, owner: Owner, p: models.Promotion) -> int:
    """Уведомление клиентам владельца (кто уже записывался) или всем клиентам платформы."""
    if owner.salon_id or owner.master_id:
        q = select(models.Booking.phone, models.Booking.user_id).distinct()
        q = q.where(models.Booking.salon_id == owner.salon_id) if owner.salon_id else q.where(models.Booking.master_id == owner.master_id, models.Booking.salon_id.is_(None))
        pairs = session.execute(q).all()
        phones = {ph for ph, _ in pairs}
        ids = {uid for _, uid in pairs if uid}
        if not phones and not ids:
            return 0
        users = session.scalars(select(models.User).where(models.User.role == "client", or_(models.User.phone.in_(phones), models.User.id.in_(ids))))
    else:
        users = session.scalars(select(models.User).where(models.User.role == "client"))
    name = out(cat, p)["owner"]["name"]
    discount = f"−{p.discount_pct}%" if p.discount_pct else f"−{p.discount_fixed} ₸"
    return notify.send(session, users, "promotion", f"Акция: {p.title}", f"{name}: {discount} до {p.ends_on:%d.%m}",
                       {"promotion_id": p.id, "title": p.title, "owner": name, "discount_pct": p.discount_pct,
                        "discount_fixed": p.discount_fixed, "ends_on": p.ends_on.isoformat(), "city": promo.city_of(cat, p)})


# ---------------------------------------------------------------- публичные


@router.get("/promotions", summary="Действующие акции (для клиентов)")
def public_list(
    session: SessionDep,
    city: str | None = None,
    salon_id: str | None = None,
    master_id: str | None = None,
    service_id: str | None = None,
    visit_date: Annotated[date | None, Query(description="дата визита: акции, действующие в этот день")] = None,
):
    cat = Catalog(session)
    d = today()
    q = select(models.Promotion).where(models.Promotion.is_active.is_(True), models.Promotion.ends_on >= d)
    items = []
    svc = cat.services.get(service_id) if service_id else None
    if service_id and not svc:
        return {"items": [], "total": 0}
    for p in session.scalars(q.order_by(models.Promotion.ends_on)):
        if p.max_uses is not None and p.uses >= p.max_uses:
            continue
        if visit_date and not (p.starts_on <= visit_date <= p.ends_on):
            continue
        if visit_date and p.weekdays and visit_date.isoweekday() not in p.weekdays:
            continue
        if not visit_date and p.starts_on > d + timedelta(days=30):
            continue
        c = promo.city_of(cat, p)
        if city and c and c != city:
            continue
        if salon_id and p.salon_id != salon_id:
            continue
        if master_id and p.master_id != master_id and not (p.salon_id and cat.masters.get(master_id) and cat.masters[master_id].salon_id == p.salon_id):
            continue
        if svc and not promo.covers_service(cat, p, svc):
            continue
        if p.salon_id and p.salon_id not in cat.salons or p.master_id and p.master_id not in cat.masters:
            continue
        items.append(out(cat, p))
    return {"items": items, "total": len(items)}


@router.get("/promotions/{promotion_id}", summary="Акция")
def public_get(promotion_id: str, session: SessionDep):
    p = session.get(models.Promotion, promotion_id)
    if not p or not p.is_active:
        raise fail(404, "Акция не найдена")
    return out(Catalog(session), p)


# ---------------------------------------------------------------- управление (кабинет и администратор)


def _list(session: Session, owner: Owner) -> dict:
    cat = Catalog(session)
    rows = list(session.scalars(owner.query().order_by(models.Promotion.starts_on.desc())))
    items = [out(cat, p, promo.stats(session, p)) for p in rows]
    return {"items": items, "total": len(items)}


def _create(session: Session, owner: Owner, body: PromotionIn, user_id: str | None) -> dict:
    cat = Catalog(session)
    _validate(cat, owner, body.discount_pct, body.discount_fixed, body.starts_on, body.ends_on, body.service_ids, True)
    p = models.Promotion(
        id=str(uuid.uuid4()), title=body.title.strip(), description=body.description.strip(),
        salon_id=owner.salon_id, master_id=owner.master_id, service_ids=list(dict.fromkeys(body.service_ids)), weekdays=_weekdays(body.weekdays),
        discount_pct=body.discount_pct, discount_fixed=body.discount_fixed, starts_on=body.starts_on, ends_on=body.ends_on,
        max_uses=body.max_uses, uses=0, is_active=body.is_active, created_by=user_id, created_at=now_local(),
    )
    session.add(p)
    session.flush()
    sent = _announce(session, cat, owner, p) if body.notify_clients and body.is_active and body.starts_on <= today() + timedelta(days=14) else 0
    log(session, user_id, "promotion_create", "promotion", p.id, notified=sent)
    session.commit()
    return {**out(cat, p, promo.stats(session, p)), "notified": sent}


def _patch(session: Session, owner: Owner, promotion_id: str, body: PromotionPatch, user_id: str | None) -> dict:
    cat = Catalog(session)
    p = session.get(models.Promotion, promotion_id)
    if not p or not owner.owns(p):
        raise fail(404, "Акция не найдена")
    fields = body.model_fields_set
    pct = body.discount_pct if "discount_pct" in fields else p.discount_pct
    fixed = body.discount_fixed if "discount_fixed" in fields else p.discount_fixed
    if "discount_pct" in fields and body.discount_pct is not None and "discount_fixed" not in fields:
        fixed = None
    if "discount_fixed" in fields and body.discount_fixed is not None and "discount_pct" not in fields:
        pct = None
    a = body.starts_on or p.starts_on
    b = body.ends_on or p.ends_on
    ids = body.service_ids if body.service_ids is not None else p.service_ids
    _validate(cat, owner, pct, fixed, a, b, ids, False)
    if body.max_uses is not None and body.max_uses < p.uses:
        raise fail(409, f"По акции уже записались {p.uses} — лимит не может быть меньше")
    p.discount_pct, p.discount_fixed, p.starts_on, p.ends_on, p.service_ids = pct, fixed, a, b, list(dict.fromkeys(ids))
    for k in ("title", "description"):
        if getattr(body, k) is not None:
            setattr(p, k, getattr(body, k).strip())
    if "max_uses" in fields:
        p.max_uses = body.max_uses
    if body.weekdays is not None:
        p.weekdays = _weekdays(body.weekdays)
    if body.is_active is not None:
        p.is_active = body.is_active
    p.updated_at = now_local()
    log(session, user_id, "promotion_update", "promotion", p.id)
    session.commit()
    return out(cat, p, promo.stats(session, p))


def _delete(session: Session, owner: Owner, promotion_id: str, user_id: str | None) -> None:
    p = session.get(models.Promotion, promotion_id)
    if not p or not owner.owns(p):
        raise fail(404, "Акция не найдена")
    used = session.scalar(select(models.Booking.id).where(models.Booking.promotion_id == p.id).limit(1))
    if used:
        raise fail(409, "По акции уже есть записи — её можно только выключить, чтобы сохранить статистику")
    session.delete(p)
    log(session, user_id, "promotion_delete", "promotion", promotion_id)
    session.commit()


BusinessOwner = Annotated[Owner, Depends(business_owner)]
AdminOwner = Annotated[Owner, Depends(admin_owner)]


@router.get("/business/promotions", summary="Акции салона / мастера со статистикой")
def biz_list(owner: BusinessOwner, session: SessionDep):
    return _list(session, owner)


@router.post("/business/promotions", status_code=status.HTTP_201_CREATED, summary="Новая акция (клиенты получат уведомление)")
def biz_create(body: PromotionIn, owner: BusinessOwner, session: SessionDep, user: CurrentUser):
    return _create(session, owner, body, user.id)


@router.patch("/business/promotions/{promotion_id}", summary="Изменить акцию")
def biz_patch(promotion_id: str, body: PromotionPatch, owner: BusinessOwner, session: SessionDep, user: CurrentUser):
    return _patch(session, owner, promotion_id, body, user.id)


@router.delete("/business/promotions/{promotion_id}", status_code=204, summary="Удалить акцию без записей")
def biz_delete(promotion_id: str, owner: BusinessOwner, session: SessionDep, user: CurrentUser):
    _delete(session, owner, promotion_id, user.id)


@router.get("/admin/promotions", summary="Акции платформы (администратор)")
def admin_list(owner: AdminOwner, session: SessionDep):
    return _list(session, owner)


@router.post("/admin/promotions", status_code=status.HTTP_201_CREATED, summary="Новая акция платформы — на все салоны и мастеров")
def admin_create(body: PromotionIn, owner: AdminOwner, session: SessionDep):
    return _create(session, owner, body, owner.user.id)


@router.patch("/admin/promotions/{promotion_id}", summary="Изменить акцию платформы")
def admin_patch(promotion_id: str, body: PromotionPatch, owner: AdminOwner, session: SessionDep):
    return _patch(session, owner, promotion_id, body, owner.user.id)


@router.delete("/admin/promotions/{promotion_id}", status_code=204, summary="Удалить акцию платформы без записей")
def admin_delete(promotion_id: str, owner: AdminOwner, session: SessionDep):
    _delete(session, owner, promotion_id, owner.user.id)
