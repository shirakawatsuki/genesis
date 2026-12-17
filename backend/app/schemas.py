"""
Pydantic-схемы ответов и запросов. Поля и названия совпадают с TypeScript-типами фронтенда (src/types),
поэтому сайт переключается с моков на API без изменений в экранах.
"""
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field

Lang = Literal["ru", "kk", "en"]
City = Literal["almaty", "astana"]
Category = Literal["hair", "nails", "brows", "makeup", "face", "epilation", "barber", "tattoo", "piercing"]
BookingStatus = Literal["confirmed", "cancelled", "completed", "no_show"]
PaymentStatus = Literal["not_required", "pending", "paid", "refunded", "kept"]
PaymentMethod = Literal["kaspi_qr", "card"]

T = TypeVar("T")


class LocalizedText(BaseModel):
    ru: str
    kk: str
    en: str


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int


class TimeRange(BaseModel):
    start: str = Field(examples=["10:00"])
    end: str = Field(examples=["20:00"])


class PrepayPolicy(BaseModel):
    enabled: bool
    mode: Literal["fixed", "percent"]
    amount: int
    percent: int


class Photo(BaseModel):
    id: str
    url: str | None
    gradient: list[str]
    caption: LocalizedText
    style: str | None = None
    nail: dict | None = None
    tags: list[str] | None = None


class Salon(BaseModel):
    id: str
    name: str
    city: City
    district: str
    address: str
    lat: float
    lng: float
    rating: float
    reviews_count: int
    photos: list[Photo]
    working_hours: dict[str, TimeRange | None]
    categories: list[Category]
    price_level: int
    description: LocalizedText
    phone: str
    instagram: str | None
    amenities: list[LocalizedText]
    min_price: int
    masters_count: int
    prepay_policy: PrepayPolicy
    created_at: str


class Master(BaseModel):
    id: str
    salon_id: str | None
    city: City
    name: str
    role: LocalizedText
    categories: list[Category]
    experience_years: int
    rating: float
    reviews_count: int
    bio: LocalizedText
    styles: list[str]
    nail_tags: list[str]
    spec_tags: list[str]
    avatar: Photo
    portfolio: list[Photo]
    service_ids: list[str]
    working_days: list[int]
    working_hours: TimeRange
    break_hours: TimeRange | None
    home_visit: bool
    district: str | None
    address: str | None
    lat: float | None
    lng: float | None
    phone: str | None
    prepay_policy: PrepayPolicy | None
    auto_confirm: bool = Field(True, description="записи подтверждаются сразу; false — мастер подтверждает сам")


class Service(BaseModel):
    id: str
    salon_id: str | None
    category: Category
    name: LocalizedText
    description: LocalizedText
    duration_min: int
    price: int
    prepay_amount: int = Field(description="предоплата при записи, ₸; 0 — без предоплаты")
    prepay_override: int | None
    price_unit: Literal["service", "hour"]
    requires_consultation: bool
    consultation_service_id: str | None
    min_age: int | None
    minor_with_parent: bool
    needs_reference: bool
    master_ids: list[str]
    is_active: bool


class SalonDetails(BaseModel):
    salon: Salon
    masters: list[Master]
    services: list[Service]


class MasterDetails(BaseModel):
    master: Master
    salon: Salon | None
    services: list[Service]


class Review(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    target_type: Literal["salon", "master"]
    target_id: str
    author: str
    rating: int
    text: LocalizedText | str
    created_at: str
    service_name: str | None


class Slot(BaseModel):
    master_id: str
    starts_at: str = Field(examples=["2026-10-21T14:30:00+05:00"])
    ends_at: str


class DaySlots(BaseModel):
    date: str
    is_working: bool
    slots: list[Slot]


class DayCount(BaseModel):
    date: str
    is_working: bool
    count: int


class NearestSlot(BaseModel):
    master_id: str
    starts_at: str


class SearchItem(BaseModel):
    kind: Literal["salon", "private"]
    id: str
    name: str
    subtitle: str
    city: City
    district: str
    address: str
    lat: float
    lng: float
    rating: float
    reviews_count: int
    categories: list[Category]
    price_level: int
    min_price: int
    nearest_slot: NearestSlot | None
    home_visit: bool
    distance_km: float | None
    salon: Salon | None
    master: Master | None


class Booking(BaseModel):
    id: str
    service_id: str
    master_id: str
    salon_id: str | None
    starts_at: str
    ends_at: str
    client_name: str
    phone: str
    comment: str
    status: BookingStatus
    reference_text: str
    reference_photos: list[str]
    age_confirmed: bool
    prepaid: bool
    prepaid_amount: int
    prepay_amount: int
    payment_status: PaymentStatus
    payment_method: PaymentMethod | None
    reschedule_count: int
    price: int
    source: str
    created_at: str
    awaiting_confirmation: bool = Field(False, description="мастер ещё не подтвердил запись (у него выключено автоподтверждение)")
    cancelled_by: str | None = Field(None, description="client | master | system")
    cancel_reason: str = ""
    promotion_id: str | None = None
    discount: int = Field(0, description="скидка по акции, ₸")
    price_before: int | None = Field(None, description="цена без скидки")


class BookingExpanded(Booking):
    service: Service
    master: Master
    salon: Salon | None


class BookingCreated(BookingExpanded):
    manage_token: str = Field(description="секрет для управления записью без входа (заголовок X-Booking-Token). Показывается один раз.")


class BookingCreate(BaseModel):
    service_id: str
    master_id: str = Field(description='id мастера или "any" — любой свободный')
    starts_at: str = Field(examples=["2026-10-21T14:30:00+05:00"])
    client_name: str
    phone: str = Field(examples=["+7 777 123 45 67"])
    comment: str = ""
    prepay: bool = Field(description="true — предоплата внесена сразу (демо), false — «оплачу позже»")
    payment_method: PaymentMethod | None = None
    reference_text: str = ""
    reference_photos: list[str] = []
    age_confirmed: bool = False
    promotion_id: str | None = Field(None, description="акция: цена считается со скидкой, лимит акции резервируется")


class BookingUpdate(BaseModel):
    starts_at: str | None = Field(None, description="перенос записи")
    status: BookingStatus | None = Field(None, description="для мастера: completed / no_show")
    reason: str = Field("", max_length=300, description="причина переноса (видит клиент, если переносит мастер)")


class CancelRequest(BaseModel):
    reason: str = Field("", max_length=300, description="причина отмены — увидит другая сторона")


class PayRequest(BaseModel):
    method: PaymentMethod


class CancelResult(BaseModel):
    booking: BookingExpanded
    deposit_refunded: bool


class ApiError(BaseModel):
    detail: str
