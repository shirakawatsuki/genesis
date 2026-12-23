"""Каталог: салоны, мастера, услуги, отзывы и единая выдача для каталога и карты."""
import math
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models
from ..catalog import Busy, Catalog, nearest_slot
from ..database import get_session
from ..errors import fail
from ..schemas import Category, City, Lang, MasterDetails, Page, Review, Salon, SalonDetails, SearchItem, Service
from ..schemas import Master as MasterOut
from ..timeutil import today, weekday

router = APIRouter(tags=["Каталог"])
SessionDep = Annotated[Session, Depends(get_session)]
NOT_FOUND = {404: {"description": "Не найдено"}}


@router.get("/salons", response_model=Page[Salon], summary="Салоны города")
def list_salons(session: SessionDep, city: City = "almaty", district: str | None = None, category: Category | None = None):
    cat = Catalog(session)
    items = [s for s in cat.salons.values() if s.city == city]
    if district:
        items = [s for s in items if s.district == district]
    if category:
        items = [s for s in items if category in s.categories]
    return {"items": [cat.salon_out(s) for s in items], "total": len(items)}


@router.get("/salons/{salon_id}", response_model=SalonDetails, responses=NOT_FOUND, summary="Салон с мастерами и услугами")
def get_salon(salon_id: str, session: SessionDep):
    cat = Catalog(session)
    s = cat.salons.get(salon_id)
    if not s:
        raise fail(404, "Салон не найден")
    return {
        "salon": cat.salon_out(s),
        "masters": [cat.master_out(m) for m in cat.salon_masters(salon_id)],
        "services": [cat.service_out(x) for x in cat.active_services(salon_id=salon_id)],
    }


@router.get("/masters", response_model=Page[MasterOut], summary="Мастера")
def list_masters(
    session: SessionDep,
    city: City = "almaty",
    salon_id: str | None = None,
    kind: Literal["private", "salon"] | None = None,
    category: Category | None = None,
    sort: Literal["rating"] | None = None,
):
    cat = Catalog(session)
    items = list(cat.masters.values())
    items = [m for m in items if m.salon_id == salon_id] if salon_id else [m for m in items if m.city == city]
    if kind == "private":
        items = [m for m in items if m.salon_id is None]
    elif kind == "salon":
        items = [m for m in items if m.salon_id is not None]
    if category:
        items = [m for m in items if category in m.categories]
    if sort == "rating":
        items.sort(key=lambda m: (-m.rating, -m.reviews_count))
    return {"items": [cat.master_out(m) for m in items], "total": len(items)}


@router.get("/masters/{master_id}", response_model=MasterDetails, responses=NOT_FOUND, summary="Мастер, его салон и услуги")
def get_master(master_id: str, session: SessionDep):
    cat = Catalog(session)
    m = cat.masters.get(master_id)
    if not m:
        raise fail(404, "Мастер не найден")
    salon = cat.salons.get(m.salon_id) if m.salon_id else None
    return {
        "master": cat.master_out(m),
        "salon": cat.salon_out(salon) if salon else None,
        "services": [cat.service_out(x) for x in cat.active_services(master_id=master_id)],
    }


@router.get("/services", response_model=Page[Service], summary="Услуги")
def list_services(
    session: SessionDep,
    salon_id: str | None = None,
    master_id: str | None = None,
    category: Category | None = None,
    include_inactive: bool = False,
):
    cat = Catalog(session)
    items = [s for s in cat.services.values() if include_inactive or s.is_active]
    if salon_id:
        items = [s for s in items if s.salon_id == salon_id]
    if master_id:
        items = [s for s in items if master_id in cat.service_masters[s.id]]
    if category:
        items = [s for s in items if s.category == category]
    return {"items": [cat.service_out(s) for s in items], "total": len(items)}


@router.get("/services/{service_id}", response_model=Service, responses=NOT_FOUND, summary="Услуга")
def get_service(service_id: str, session: SessionDep):
    cat = Catalog(session)
    s = cat.services.get(service_id)
    if not s:
        raise fail(404, "Услуга не найдена")
    return cat.service_out(s)


@router.get("/reviews", response_model=Page[Review], summary="Отзывы о салоне или мастере")
def list_reviews(
    session: SessionDep,
    target_type: Literal["salon", "master"],
    target_id: str,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=50)] = 6,
):
    where = (models.Review.target_type == target_type, models.Review.target_id == target_id)
    rows = session.scalars(select(models.Review).where(*where).order_by(models.Review.created_at.desc()).offset(offset).limit(limit)).all()
    count = session.scalar(select(func.count()).select_from(models.Review).where(*where)) or 0
    owner = session.get(models.Salon if target_type == "salon" else models.Master, target_id)
    # total — «всего отзывов» на карточке (reviews_count), даже если в базе хранится часть из них
    return {"items": rows, "total": max(owner.reviews_count if owner else 0, count)}


# ---------- единая выдача ----------

def _haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    r = 6371
    dlat, dlng = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlng / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def _loc(text: dict | str | None, lang: str) -> str:
    if not text:
        return ""
    return text if isinstance(text, str) else text.get(lang) or text.get("ru", "")


def _all_langs(text: dict) -> str:
    return " ".join(text.values())


def _stem(word: str) -> str:
    """Грубая основа слова: брови → бров (бровей), окрашивание → окрашиван."""
    return word[: max(4, len(word) - 2)] if len(word) > 4 else word


@router.get("/search", response_model=Page[SearchItem], summary="Каталог и карта: салоны и частные мастера")
def search(
    session: SessionDep,
    city: City = "almaty",
    q: str | None = None,
    category: Category | None = None,
    district: str | None = None,
    price_level: Annotated[int | None, Query(ge=1, le=3)] = None,
    price_min: int | None = None,
    price_max: int | None = None,
    rating_min: float | None = None,
    available_today: bool = False,
    date_: Annotated[str | None, Query(alias="date", description="YYYY-MM-DD или weekend")] = None,
    kind: Literal["salon", "private"] | None = None,
    sort: Literal["rating", "price_asc", "price_desc", "nearest_slot", "reviews"] | None = None,
    near_lat: float | None = None,
    near_lng: float | None = None,
    lang: Lang = "ru",
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
):
    cat = Catalog(session)
    start = today()
    city_masters = [m for m in cat.masters.values() if m.city == city]
    # окна на неделю вперёд (и на выбранную дату) — одним запросом
    days_ahead = 7
    if date_ and date_ != "weekend":
        try:
            days_ahead = max(days_ahead, (date.fromisoformat(date_) - start).days + 1)
        except ValueError:
            raise fail(422, "Дата в формате YYYY-MM-DD или weekend")
    busy = Busy(session, [m.id for m in city_masters], start, min(days_ahead, 62))

    def min_price(services: list[models.Service], fallback: int = 0) -> int:
        lst = [s for s in services if not category or s.category == category]
        return min((s.price for s in lst), default=fallback)

    items: list[dict] = []
    for s in cat.salons.values():
        if s.city != city:
            continue
        ms = [m for m in city_masters if m.salon_id == s.id]
        own = cat.active_services(salon_id=s.id)
        items.append({
            "kind": "salon", "id": s.id, "name": s.name, "subtitle": _loc(s.description, lang), "city": s.city,
            "district": s.district, "address": s.address, "lat": s.lat, "lng": s.lng, "rating": s.rating,
            "reviews_count": s.reviews_count, "categories": s.categories, "price_level": s.price_level,
            "min_price": min_price(own, min((x.price for x in own), default=0)), "home_visit": False,
            "distance_km": None, "salon": cat.salon_out(s), "master": None, "_masters": ms,
        })
    for m in city_masters:
        if m.salon_id is not None or m.lat is None or m.lng is None:
            continue
        own = cat.active_services(master_id=m.id)
        if not own:
            continue  # новый мастер без услуг: записаться к нему нельзя — в каталоге появится, когда добавит услугу
        items.append({
            "kind": "private", "id": m.id, "name": m.name, "subtitle": _loc(m.bio, lang), "city": m.city,
            "district": m.district or "", "address": m.address or "", "lat": m.lat, "lng": m.lng, "rating": m.rating,
            "reviews_count": m.reviews_count, "categories": m.categories, "price_level": m.price_level or 2,
            "min_price": min_price(own), "home_visit": m.home_visit,
            "distance_km": None, "salon": None, "master": cat.master_out(m), "_masters": [m],
        })

    if category:
        items = [i for i in items if category in i["categories"]]
    if district:
        items = [i for i in items if i["district"] == district]
    if kind:
        items = [i for i in items if i["kind"] == kind]
    if price_level:
        items = [i for i in items if i["price_level"] == price_level]
    if price_min is not None:
        items = [i for i in items if i["min_price"] >= price_min]
    if price_max is not None:
        items = [i for i in items if i["min_price"] <= price_max]
    if rating_min:
        items = [i for i in items if i["rating"] >= rating_min]
    if q and q.strip():
        words = q.strip().lower().split()

        def hay(i: dict) -> str:
            svcs = cat.active_services(salon_id=i["id"]) if i["kind"] == "salon" else cat.active_services(master_id=i["id"])
            parts = [i["name"], i["address"], i["subtitle"], *(_all_langs(s.name) for s in svcs)]
            if i["kind"] == "private":
                parts.append(_all_langs(i["_masters"][0].role))
            return " ".join(parts).lower()

        items = [i for i in items if all(_stem(w) in hay(i) for w in words)]

    for i in items:
        i["nearest_slot"] = nearest_slot(cat, busy, i["_masters"], category)
    if available_today:
        items = [i for i in items if i["nearest_slot"] and i["nearest_slot"]["starts_at"].startswith(start.isoformat())]
    if date_:
        wd = weekday(start)
        if date_ == "weekend":
            sat = start if wd == 7 else start + timedelta(days=(6 - wd) % 7)
            days = [start] if wd == 7 else [sat, sat + timedelta(days=1)]
        else:
            days = [date.fromisoformat(date_)]
        items = [i for i in items if any(nearest_slot(cat, busy, i["_masters"], category, 1, d) for d in days)]
    if near_lat is not None and near_lng is not None:
        for i in items:
            i["distance_km"] = round(_haversine_km((near_lat, near_lng), (i["lat"], i["lng"])), 1)

    far = "9999"
    if near_lat is not None and near_lng is not None and not sort:
        items.sort(key=lambda i: i["distance_km"] or 0)
    elif sort == "price_asc":
        items.sort(key=lambda i: i["min_price"])
    elif sort == "price_desc":
        items.sort(key=lambda i: -i["min_price"])
    elif sort == "reviews":
        items.sort(key=lambda i: -i["reviews_count"])
    elif sort == "nearest_slot":
        items.sort(key=lambda i: (i["nearest_slot"] or {}).get("starts_at", far))
    else:
        items.sort(key=lambda i: (-i["rating"], -i["reviews_count"]))
    return {"items": items[offset : offset + limit], "total": len(items)}
