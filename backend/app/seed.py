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
from .auth import hash_password, link_master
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
                confirmed_at=parse_iso(b["created_at"]) + shift,
            )
        )
    session.commit()
    ensure_demo_owner(session)
    return {k: len(data[k]) for k in ("salons", "masters", "services", "reviews", "bookings")}


def _default_sql(col, kind: str) -> str:
    """DEFAULT для новой колонки в старой таблице — чтобы у существующих строк было осмысленное значение."""
    arg = getattr(col.default, "arg", None)
    if isinstance(arg, bool):
        return " DEFAULT " + (("TRUE" if arg else "FALSE") if engine.dialect.name == "postgresql" else ("1" if arg else "0"))
    if isinstance(arg, (int, float)):
        return f" DEFAULT {arg}"
    if isinstance(arg, str):
        return " DEFAULT '" + arg.replace("'", "''") + "'"
    if kind.upper() in ("JSON", "JSONB"):
        return " DEFAULT '{}'" if callable(arg) and getattr(arg, "__name__", "") == "dict" else " DEFAULT '[]'"
    return ""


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
                default = _default_sql(col, kind)
                conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN {col.name} {kind}{default}'))
                added.append(f"{table.name}.{col.name}")
    return added


DEMO_PASSWORD = "Genesis2026"
DEMO_ADMIN_PHONE = "+77010000001"
DEMO_STAFF_PHONE = "+77010000003"


def ensure_demo_owner(session: Session) -> None:
    """
    Демо-аккаунты (номер → роль). Владелец «Сая Beauty Room» есть всегда; при DEMO_AUTH у всех демо-аккаунтов
    пароль DEMO_PASSWORD, чтобы на защите войти без SMS:
    +7 701 000 00 01 — администратор платформы; +7 701 000 00 02 — владелец салона;
    +7 701 000 00 03 — мастер салона (Жанна Сейтова); +7 701 555 10 31 — частный мастер; +7 701 555 01 01 — клиент.
    """
    saya = session.scalar(select(models.Salon.id).where(models.Salon.name == "Сая Beauty Room"))
    if not saya:
        return
    now = now_local()

    def account(phone: str, name: str) -> models.User:
        user = session.scalar(select(models.User).where(models.User.phone == phone))
        if user is None:
            user = models.User(id=str(uuid.uuid4()), phone=phone, name=name, role="client", created_at=now)
            session.add(user)
        if config.DEMO_AUTH and not user.password_hash:
            user.password_hash = hash_password(DEMO_PASSWORD)
        return user

    owner = account(config.DEMO_OWNER_PHONE, "Владелец Сая Beauty Room")
    if owner.role != "owner":
        owner.role, owner.salon_id, owner.master_id = "owner", saya, None
    if config.DEMO_AUTH:
        admin = account(DEMO_ADMIN_PHONE, "Администратор Genesis")
        admin.is_admin = True
        staff = session.scalar(select(models.Master).where(models.Master.salon_id == saya, models.Master.name == "Жанна Сейтова"))
        if staff and not staff.phone and not session.scalar(select(models.Master.id).where(models.Master.phone == DEMO_STAFF_PHONE)):
            staff.phone = DEMO_STAFF_PHONE
        for phone, name in ((DEMO_STAFF_PHONE, "Жанна Сейтова"), ("+77015551031", "Айжан Сейтказы"), ("+77015550101", "Аружан")):
            u = account(phone, name)
            session.flush()
            link_master(session, u)
    session.commit()


def ensure_seeded() -> dict | None:
    """Создаёт таблицы (и недостающие колонки); если салонов нет — загружает демо-данные."""
    Base.metadata.create_all(engine)
    added = add_missing_columns()
    if "bookings.confirmed_at" in added:
        # записи, сделанные до появления подтверждения мастером, считаются подтверждёнными
        with engine.begin() as conn:
            conn.execute(text("UPDATE bookings SET confirmed_at = created_at WHERE confirmed_at IS NULL"))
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
