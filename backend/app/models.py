"""
Таблицы базы данных.

Переводимые тексты ({ru, kk, en}), фото, часы работы и списки хранятся в JSON-колонках —
так же, как их отдаёт API. Время записей — «настенное» время Алматы (UTC+5, без перехода
на летнее время) без часового пояса; в ответах API к нему добавляется "+05:00".
"""
from datetime import datetime

from sqlalchemy import JSON, Boolean, Column, DateTime, Float, ForeignKey, Index, Integer, String, Table, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

service_masters = Table(
    "service_masters",
    Base.metadata,
    Column("service_id", ForeignKey("services.id", ondelete="CASCADE"), primary_key=True),
    Column("master_id", ForeignKey("masters.id", ondelete="CASCADE"), primary_key=True),
)


class Salon(Base):
    __tablename__ = "salons"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str] = mapped_column(String(20), index=True)
    district: Mapped[str] = mapped_column(String(30))
    address: Mapped[str] = mapped_column(String(200))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    rating: Mapped[float] = mapped_column(Float)
    reviews_count: Mapped[int] = mapped_column(Integer)
    photos: Mapped[list] = mapped_column(JSON)
    # {"1": {"start": "10:00", "end": "21:00"} | null, … "7": …}
    working_hours: Mapped[dict] = mapped_column(JSON)
    categories: Mapped[list] = mapped_column(JSON)
    price_level: Mapped[int] = mapped_column(Integer)
    description: Mapped[dict] = mapped_column(JSON)
    phone: Mapped[str] = mapped_column(String(20))
    instagram: Mapped[str | None] = mapped_column(String(60), nullable=True)
    amenities: Mapped[list] = mapped_column(JSON)
    # {"enabled": bool, "mode": "fixed"|"percent", "amount": int, "percent": int}
    prepay_policy: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[str] = mapped_column(String(32))
    # фото, загруженные владельцем в кабинете (до 4); заменяют иллюстрации на сайте
    uploaded_photos: Mapped[list] = mapped_column(JSON, default=list)

    masters: Mapped[list["Master"]] = relationship(back_populates="salon")


class Master(Base):
    __tablename__ = "masters"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    # None — частный мастер
    salon_id: Mapped[str | None] = mapped_column(ForeignKey("salons.id"), nullable=True, index=True)
    city: Mapped[str] = mapped_column(String(20), index=True)
    name: Mapped[str] = mapped_column(String(120))
    role: Mapped[dict] = mapped_column(JSON)
    categories: Mapped[list] = mapped_column(JSON)
    experience_years: Mapped[int] = mapped_column(Integer)
    rating: Mapped[float] = mapped_column(Float)
    reviews_count: Mapped[int] = mapped_column(Integer)
    bio: Mapped[dict] = mapped_column(JSON)
    styles: Mapped[list] = mapped_column(JSON, default=list)
    nail_tags: Mapped[list] = mapped_column(JSON, default=list)
    spec_tags: Mapped[list] = mapped_column(JSON, default=list)
    avatar: Mapped[dict] = mapped_column(JSON)
    portfolio: Mapped[list] = mapped_column(JSON)
    # 1 = пн … 7 = вс
    working_days: Mapped[list] = mapped_column(JSON)
    working_hours: Mapped[dict] = mapped_column(JSON)
    break_hours: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    home_visit: Mapped[bool] = mapped_column(Boolean, default=False)
    # своя точка на карте — только у частных мастеров
    district: Mapped[str | None] = mapped_column(String(30), nullable=True)
    address: Mapped[str | None] = mapped_column(String(200), nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # уровень цен частного мастера (1–3) и его правило предоплаты; у мастера салона — None
    price_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    prepay_policy: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    salon: Mapped[Salon | None] = relationship(back_populates="masters")


class Service(Base):
    __tablename__ = "services"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    salon_id: Mapped[str | None] = mapped_column(ForeignKey("salons.id"), nullable=True, index=True)
    category: Mapped[str] = mapped_column(String(20), index=True)
    name: Mapped[dict] = mapped_column(JSON)
    description: Mapped[dict] = mapped_column(JSON)
    duration_min: Mapped[int] = mapped_column(Integer)
    price: Mapped[int] = mapped_column(Integer)
    # своя сумма предоплаты; None — по правилу салона / мастера
    prepay_override: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # service — цена за услугу, hour — за час (тату-сеанс)
    price_unit: Mapped[str] = mapped_column(String(10), default="service")
    requires_consultation: Mapped[bool] = mapped_column(Boolean, default=False)
    consultation_service_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    min_age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    minor_with_parent: Mapped[bool] = mapped_column(Boolean, default=False)
    needs_reference: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    masters: Mapped[list[Master]] = relationship(secondary=service_masters)


class Review(Base):
    __tablename__ = "reviews"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    target_type: Mapped[str] = mapped_column(String(10))
    target_id: Mapped[str] = mapped_column(String(36))
    author: Mapped[str] = mapped_column(String(80))
    rating: Mapped[int] = mapped_column(Integer)
    # демо-отзывы переведены ({ru, kk, en}); отзыв клиента — строка на его языке
    text: Mapped[dict | str] = mapped_column(JSON)
    created_at: Mapped[str] = mapped_column(String(32))
    service_name: Mapped[str | None] = mapped_column(String(120), nullable=True)

    __table_args__ = (Index("ix_reviews_target", "target_type", "target_id"),)


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    service_id: Mapped[str] = mapped_column(ForeignKey("services.id"))
    master_id: Mapped[str] = mapped_column(ForeignKey("masters.id"))
    salon_id: Mapped[str | None] = mapped_column(ForeignKey("salons.id"), nullable=True, index=True)
    starts_at: Mapped[datetime] = mapped_column(DateTime)
    ends_at: Mapped[datetime] = mapped_column(DateTime)
    client_name: Mapped[str] = mapped_column(String(80))
    # "+77771234567"
    phone: Mapped[str] = mapped_column(String(16), index=True)
    comment: Mapped[str] = mapped_column(Text, default="")
    # confirmed | cancelled | completed | no_show
    status: Mapped[str] = mapped_column(String(12), default="confirmed")
    reference_text: Mapped[str] = mapped_column(Text, default="")
    reference_photos: Mapped[list] = mapped_column(JSON, default=list)
    age_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    prepaid: Mapped[bool] = mapped_column(Boolean, default=False)
    prepaid_amount: Mapped[int] = mapped_column(Integer, default=0)
    prepay_amount: Mapped[int] = mapped_column(Integer, default=0)
    # not_required | pending | paid | refunded | kept
    payment_status: Mapped[str] = mapped_column(String(14), default="not_required")
    payment_method: Mapped[str | None] = mapped_column(String(10), nullable=True)
    reschedule_count: Mapped[int] = mapped_column(Integer, default=0)
    price: Mapped[int] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(String(12), default="genesis")
    created_at: Mapped[datetime] = mapped_column(DateTime)
    # хэш секрета, который получает гость при записи: им можно отменить, перенести и оплатить запись без входа
    manage_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)

    __table_args__ = (Index("ix_bookings_master_time", "master_id", "starts_at"),)


# ---------------------------------------------------------------- вход и кабинет


class User(Base):
    """
    Пользователь — это номер телефона. Владелец салона (role=owner, salon_id) видит кабинет салона,
    частный мастер (role=master, master_id) — свой кабинет, остальные — клиенты.
    """

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    phone: Mapped[str] = mapped_column(String(16), unique=True)
    name: Mapped[str] = mapped_column(String(80), default="")
    # client | owner | master
    role: Mapped[str] = mapped_column(String(10), default="client")
    salon_id: Mapped[str | None] = mapped_column(ForeignKey("salons.id"), nullable=True)
    master_id: Mapped[str | None] = mapped_column(ForeignKey("masters.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class AuthCode(Base):
    """Одноразовый код входа. Хранится только хэш; живёт 5 минут, 5 попыток."""

    __tablename__ = "auth_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    phone: Mapped[str] = mapped_column(String(16), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class AuthSession(Base):
    """Сессия входа: клиент присылает токен в заголовке Authorization: Bearer …; в базе — его хэш."""

    __tablename__ = "auth_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class Favorite(Base):
    __tablename__ = "favorites"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    # salon | master
    kind: Mapped[str] = mapped_column(String(10), primary_key=True)
    target_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class Lead(Base):
    """Заявка на подключение с лендинга «Для бизнеса»."""

    __tablename__ = "leads"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(16))
    # salon | private | home
    kind: Mapped[str] = mapped_column(String(10))
    masters_count: Mapped[int] = mapped_column(Integer)
    district: Mapped[str | None] = mapped_column(String(30), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class HotSlot(Base):
    """Горящее окно со скидкой, выставленное салоном."""

    __tablename__ = "hot_slots"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    # у частного мастера салона нет
    salon_id: Mapped[str | None] = mapped_column(ForeignKey("salons.id"), nullable=True, index=True)
    master_id: Mapped[str] = mapped_column(ForeignKey("masters.id"))
    service_id: Mapped[str] = mapped_column(ForeignKey("services.id"))
    starts_at: Mapped[datetime] = mapped_column(DateTime)
    discount_pct: Mapped[int] = mapped_column(Integer)
    price: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class Reminder(Base):
    """Напоминание клиентам, которые давно не приходили. Отправка — через провайдера WhatsApp/SMS (пока очередь)."""

    __tablename__ = "reminders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    salon_id: Mapped[str | None] = mapped_column(ForeignKey("salons.id"), nullable=True, index=True)
    # напоминание от частного мастера
    master_id: Mapped[str | None] = mapped_column(ForeignKey("masters.id"), nullable=True)
    phones: Mapped[list] = mapped_column(JSON)
    # queued | sent
    status: Mapped[str] = mapped_column(String(10), default="queued")
    created_at: Mapped[datetime] = mapped_column(DateTime)
