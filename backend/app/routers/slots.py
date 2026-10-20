"""Свободные окна для записи."""
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..catalog import Busy, Catalog, compute_slots, nearest_slot
from ..database import get_session
from ..errors import fail
from ..schemas import Category, DayCount, DaySlots, NearestSlot
from ..timeutil import today

router = APIRouter(prefix="/slots", tags=["Свободные окна"])
SessionDep = Annotated[Session, Depends(get_session)]


def _service_and_masters(cat: Catalog, service_id: str, master_id: str):
    svc = cat.services.get(service_id)
    if not svc or not svc.is_active:
        raise fail(404, "Услуга не найдена")
    mids = cat.service_masters[svc.id]
    if master_id != "any" and master_id not in mids:
        raise fail(422, "Этот мастер не выполняет выбранную услугу")
    return svc, mids if master_id == "any" else [master_id]


def _parse_date(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise fail(422, "Дата в формате YYYY-MM-DD")


@router.get("", response_model=DaySlots, summary="Окна на день")
def day(
    session: Annotated[Session, Depends(get_session)],
    service_id: str,
    date_: Annotated[str, Query(alias="date", description="YYYY-MM-DD")],
    master_id: Annotated[str, Query(description='id мастера или "any"')] = "any",
    exclude_booking_id: Annotated[str | None, Query(description="не считать занятой эту запись (перенос)")] = None,
):
    cat = Catalog(session)
    svc, mids = _service_and_masters(cat, service_id, master_id)
    d = _parse_date(date_)
    return compute_slots(cat, Busy(session, mids, d, 1), svc, master_id, d, exclude_booking_id)


@router.get("/days", response_model=list[DayCount], summary="Сколько окон в каждый день (лента дат)")
def days(
    session: SessionDep,
    service_id: str,
    master_id: str = "any",
    from_: Annotated[str | None, Query(alias="from")] = None,
    days: Annotated[int, Query(ge=1, le=60)] = 14,
    exclude_booking_id: str | None = None,
):
    cat = Catalog(session)
    svc, mids = _service_and_masters(cat, service_id, master_id)
    start = _parse_date(from_) if from_ else today()
    busy = Busy(session, mids, start, days)
    out = []
    for i in range(days):
        d = start + timedelta(days=i)
        r = compute_slots(cat, busy, svc, master_id, d, exclude_booking_id)
        out.append({"date": r["date"], "is_working": r["is_working"], "count": len(r["slots"])})
    return out


@router.get("/nearest", response_model=NearestSlot | None, summary="Ближайшее окно мастера или салона")
def nearest(session: SessionDep, master_id: str | None = None, salon_id: str | None = None, category: Category | None = None):
    if not master_id and not salon_id:
        raise fail(422, "Укажите master_id или salon_id")
    cat = Catalog(session)
    ms = [m for m in cat.masters.values() if (m.id == master_id if master_id else m.salon_id == salon_id)]
    return nearest_slot(cat, Busy(session, [m.id for m in ms], today(), 7), ms, category)
