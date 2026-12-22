"""
Таблицы базы данных.

Переводимые тексты ({ru, kk, en}), фото, часы работы и списки хранятся в JSON-колонках —
так же, как их отдаёт API. Время записей — «настенное» время Алматы (UTC+5, без перехода
на летнее время) без часового пояса; в ответах API к нему добавляется "+05:00".
"""
from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Column, Date, DateTime, Float, ForeignKey, Index, Integer, String, Table, Text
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
    # True — запись подтверждается сразу; False — мастер подтверждает каждую запись сам
    auto_confirm: Mapped[bool] = mapped_column(Boolean, default=True)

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
    # аккаунт клиента (если записался, войдя в аккаунт); записи гостя связываются по номеру телефона
    user_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    # когда мастер подтвердил запись; None — ждёт подтверждения (если у мастера выключено автоподтверждение)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # кто отменил: client | master | system
    cancelled_by: Mapped[str | None] = mapped_column(String(10), nullable=True)
    cancel_reason: Mapped[str] = mapped_column(Text, default="")
    # акция, по которой записались: цена price уже со скидкой, price_before — без неё
    promotion_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    discount: Mapped[int] = mapped_column(Integer, default=0)
    price_before: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    __table_args__ = (Index("ix_bookings_master_time", "master_id", "starts_at"),)


# ---------------------------------------------------------------- вход и кабинет


class User(Base):
    """
    Аккаунт. Телефон — логин (подтверждается кодом из SMS), пароль хранится только как хэш (scrypt).
    Роли: client — клиент; owner — владелец салона (salon_id), видит весь салон;
    master — мастер (master_id): частный (salon_id пустой) или сотрудник салона (salon_id салона).
    is_admin — администратор платформы (независимо от роли).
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
    email: Mapped[str | None] = mapped_column(String(120), nullable=True, unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(200), nullable=True)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    city: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # настройки уведомлений: {"push": bool, "bookings": bool, "reminders": bool, "promotions": bool}
    notify: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # фото профиля: data:image/…;base64 (сжимается на устройстве до ~320 px)
    avatar: Mapped[str | None] = mapped_column(Text, nullable=True)


class AuthCode(Base):
    """Одноразовый код входа. Хранится только хэш; живёт 5 минут, 5 попыток."""

    __tablename__ = "auth_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    phone: Mapped[str] = mapped_column(String(16), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    # login — вход по коду, register — регистрация, reset — восстановление пароля
    purpose: Mapped[str] = mapped_column(String(10), default="login")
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
    # web | ios | android — чтобы показывать, где открыт аккаунт
    client: Mapped[str] = mapped_column(String(10), default="web")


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


# ---------------------------------------------------------------- платформа: журнал, выходные, акции, уведомления


class ActivityLog(Base):
    """Журнал действий пользователя: вход, регистрация, записи, изменения профиля и расписания."""

    __tablename__ = "activity_log"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    action: Mapped[str] = mapped_column(String(40))
    entity: Mapped[str | None] = mapped_column(String(20), nullable=True)
    entity_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    meta: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, index=True)


class TimeOff(Base):
    """Закрытое время мастера (выходной, отпуск, личное дело): в эти часы окон нет."""

    __tablename__ = "time_off"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    master_id: Mapped[str] = mapped_column(ForeignKey("masters.id", ondelete="CASCADE"), index=True)
    starts_at: Mapped[datetime] = mapped_column(DateTime)
    ends_at: Mapped[datetime] = mapped_column(DateTime)
    reason: Mapped[str] = mapped_column(String(120), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime)


class Promotion(Base):
    """
    Акция. Владелец — салон (salon_id), частный мастер (master_id) или вся платформа (оба пусты, создаёт администратор).
    service_ids пустой — на все услуги владельца. Скидка — процент или фиксированная сумма.
    """

    __tablename__ = "promotions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default="")
    salon_id: Mapped[str | None] = mapped_column(ForeignKey("salons.id"), nullable=True, index=True)
    master_id: Mapped[str | None] = mapped_column(ForeignKey("masters.id"), nullable=True, index=True)
    service_ids: Mapped[list] = mapped_column(JSON, default=list)
    # дни недели визита (1 = пн … 7 = вс); пусто — любой день
    weekdays: Mapped[list] = mapped_column(JSON, default=list)
    discount_pct: Mapped[int | None] = mapped_column(Integer, nullable=True)
    discount_fixed: Mapped[int | None] = mapped_column(Integer, nullable=True)
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    uses: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Notification(Base):
    """Уведомление пользователю: показывается на сайте и в приложении, на телефон уходит push."""

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    # booking_new | booking_confirmed | booking_cancelled | booking_moved | reminder | promotion | schedule
    kind: Mapped[str] = mapped_column(String(24))
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text, default="")
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    read_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    pushed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, index=True)


class DeviceToken(Base):
    """Push-токен устройства (Expo push token) — приложение присылает его после входа."""

    __tablename__ = "device_tokens"

    token: Mapped[str] = mapped_column(String(200), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    platform: Mapped[str] = mapped_column(String(10))
    # сессия, в которой токен прислали: при выходе на этом устройстве push туда больше не идут
    session_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    # язык приложения (ru | kk | en) — на нём приходят push
    lang: Mapped[str] = mapped_column(String(2), default="ru")
    created_at: Mapped[datetime] = mapped_column(DateTime)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime)


class ReminderMark(Base):
    """Какие напоминания о визите уже отправлены (чтобы не дублировать)."""

    __tablename__ = "reminder_marks"

    booking_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    # 24h | 2h
    kind: Mapped[str] = mapped_column(String(4), primary_key=True)
    sent_at: Mapped[datetime] = mapped_column(DateTime)
