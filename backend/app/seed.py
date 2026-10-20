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

from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session

import uuid

from . import config, models
from .database import Base, SessionLocal, engine
from .timeutil import now_local, parse_iso, today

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
    ensure_demo_owner(session)
    return {k: len(data[k]) for k in ("salons", "masters", "services", "reviews", "bookings")}


def add_missing_columns() -> list[str]:
    """
    Простейшая миграция: добавляет в существующие таблицы колонки, появившиеся в моделях
    (база, созданная прошлой версией, продолжает работать). Для продакшена — Alembic.
    """
    added = []
    insp = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name in have:
                    continue
                kind = col.type.compile(dialect=engine.dialect)
                default = " DEFAULT '[]'" if kind.upper() in ("JSON", "JSONB") else ""
                conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN {col.name} {kind}{default}'))
                added.append(f"{table.name}.{col.name}")
    return added


def ensure_demo_owner(session: Session) -> None:
    """Владелец демо-салона «Сая Beauty Room»: вход в кабинет по номеру config.DEMO_OWNER_PHONE."""
    saya = session.scalar(select(models.Salon.id).where(models.Salon.name == "Сая Beauty Room"))
    if not saya:
        return
    user = session.scalar(select(models.User).where(models.User.phone == config.DEMO_OWNER_PHONE))
    if user is None:
        session.add(models.User(id=str(uuid.uuid4()), phone=config.DEMO_OWNER_PHONE, name="Владелец Сая Beauty Room", role="owner", salon_id=saya, created_at=now_local()))
    elif user.role != "owner":
        user.role, user.salon_id = "owner", saya
    session.commit()


def ensure_seeded() -> dict | None:
    """Создаёт таблицы (и недостающие колонки); если салонов нет — загружает демо-данные."""
    Base.metadata.create_all(engine)
    add_missing_columns()
    with SessionLocal() as session:
        if session.scalar(select(models.Salon.id).limit(1)) is None:
            return seed(session)
        ensure_demo_owner(session)
    return None


if __name__ == "__main__":
    if "--reset" in sys.argv:
        Base.metadata.drop_all(engine)
    counts = ensure_seeded()
    print(f"Загружено: {counts}" if counts else "База уже заполнена (для перезагрузки: python -m app.seed --reset)")
