"""
Загрузка демо-данных (seed/seed.json.gz — выгрузка из src/data фронтенда, см. npm run seed:export).

Демо-записи сгенерированы относительно даты выгрузки (anchor_date); при загрузке они сдвигаются
на сегодняшний день, чтобы в базе всегда были прошлые визиты и занятые окна на ближайшие дни.

Запуск вручную:  python -m app.seed          — заполнить пустую базу
                 python -m app.seed --reset  — пересоздать таблицы и заполнить заново
"""
import gzip
import json
import sys
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .database import Base, SessionLocal, engine
from .timeutil import parse_iso, today

SEED_FILE = Path(__file__).resolve().parent.parent / "seed" / "seed.json.gz"

SALON_FIELDS = ["id", "name", "city", "district", "address", "lat", "lng", "rating", "reviews_count", "photos", "working_hours", "categories", "price_level", "description", "phone", "instagram", "amenities", "prepay_policy", "created_at"]
MASTER_FIELDS = ["id", "salon_id", "city", "name", "role", "categories", "experience_years", "rating", "reviews_count", "bio", "styles", "nail_tags", "spec_tags", "avatar", "portfolio", "working_days", "working_hours", "break_hours", "home_visit", "district", "address", "lat", "lng", "phone", "price_level", "prepay_policy"]
SERVICE_FIELDS = ["id", "salon_id", "category", "name", "description", "duration_min", "price", "prepay_override", "price_unit", "requires_consultation", "consultation_service_id", "min_age", "minor_with_parent", "needs_reference", "is_active"]
REVIEW_FIELDS = ["id", "target_type", "target_id", "author", "rating", "text", "created_at", "service_name"]
BOOKING_FIELDS = ["id", "service_id", "master_id", "salon_id", "client_name", "phone", "comment", "status", "reference_text", "reference_photos", "age_confirmed", "prepaid", "prepaid_amount", "prepay_amount", "payment_status", "payment_method", "reschedule_count", "price", "source"]


def load_seed() -> dict:
    with gzip.open(SEED_FILE, "rt", encoding="utf-8") as f:
        return json.load(f)


def pick(row: dict, fields: list[str]) -> dict:
    return {k: row.get(k) for k in fields}


def seed(session: Session, data: dict | None = None, on: date | None = None) -> dict:
    """Заполняет базу демо-данными. on — дата, на которую сдвигаются записи (по умолчанию сегодня)."""
    data = data or load_seed()
    shift = timedelta(days=((on or today()) - date.fromisoformat(data["anchor_date"])).days)

    masters_by_id = {}
    session.add_all(models.Salon(**pick(s, SALON_FIELDS)) for s in data["salons"])
    for m in data["masters"]:
        master = models.Master(**pick(m, MASTER_FIELDS))
        masters_by_id[master.id] = master
        session.add(master)
    for s in data["services"]:
        svc = models.Service(**pick(s, SERVICE_FIELDS))
        svc.masters = [masters_by_id[mid] for mid in s["master_ids"] if mid in masters_by_id]
        session.add(svc)
    session.add_all(models.Review(**pick(r, REVIEW_FIELDS)) for r in data["reviews"])
    session.flush()

    for b in data["bookings"]:
        session.add(
            models.Booking(
                **pick(b, BOOKING_FIELDS),
                starts_at=parse_iso(b["starts_at"]) + shift,
                ends_at=parse_iso(b["ends_at"]) + shift,
                created_at=parse_iso(b["created_at"]) + shift,
            )
        )
    session.commit()
    return {k: len(data[k]) for k in ("salons", "masters", "services", "reviews", "bookings")}


def ensure_seeded() -> dict | None:
    """Создаёт таблицы; если салонов нет — загружает демо-данные."""
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        if session.scalar(select(models.Salon.id).limit(1)) is None:
            return seed(session)
    return None


if __name__ == "__main__":
    if "--reset" in sys.argv:
        Base.metadata.drop_all(engine)
    counts = ensure_seeded()
    print(f"Загружено: {counts}" if counts else "База уже заполнена (для перезагрузки: python -m app.seed --reset)")
