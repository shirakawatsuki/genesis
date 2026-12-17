"""
Кабинет: записи, статистика, клиенты, услуги, расписание, предоплата, фото, горящие окна и напоминания.
Три вида кабинета (auth.Workspace): салона — у владельца (роль owner), частного мастера — у самого мастера,
мастера-сотрудника — только его записи, клиенты и расписание. Чей кабинет, берётся из пользователя, а не из запроса.
Услуги, предоплату, фото и горящие окна меняет только владелец салона или частный мастер (CatalogWorkspace).
"""
import uuid
from collections import defaultdict
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import models, notify
from ..auth import CatalogWorkspace, CurrentUser, CurrentWorkspace, Workspace, link_master, log
from ..catalog import Catalog
from ..database import get_session
from ..errors import fail
from ..schemas import BookingExpanded, BookingStatus, Category, LocalizedText, Master, Page, PrepayPolicy, Salon, Service, TimeRange
from ..phone import normalize_phone, phone_error
from ..timeutil import hhmm_to_min, now_local, parse_iso, to_iso
from .bookings import booking_out

router = APIRouter(prefix="/business", tags=["Кабинет салона"])
SessionDep = Annotated[Session, Depends(get_session)]
LAPSED_DAYS = 45


# ---------- схемы кабинета ----------

class BusinessMe(BaseModel):
    kind: str = Field(description="salon — кабинет салона, private — частного мастера, staff — мастера салона")
    salon: Salon | None
    masters: list[Master]


class DayStat(BaseModel):
    date: str
    bookings: int
    revenue: int


class TopService(BaseModel):
    service_id: str
    name: LocalizedText
    count: int
    revenue: int


class BusinessStats(BaseModel):
    period_from: str
    period_to: str
    bookings_total: int
    bookings_completed: int
    bookings_cancelled: int
    bookings_no_show: int
    revenue: int
    no_show_rate: float
    prepay_saved: int = Field(description="депозиты, оставшиеся у мастера при неявке")
    avg_check: int
    by_day: list[DayStat]
    top_services: list[TopService]


class Client(BaseModel):
    phone: str
    name: str
    visits: int
    no_shows: int
    total_spent: int
    last_visit_at: str | None
    next_visit_at: str | None
    is_lapsed: bool = Field(description=f"не был больше {LAPSED_DAYS} дней и не записан")


class ServiceCreate(BaseModel):
    name: LocalizedText
    category: Category
    description: LocalizedText
    price: int
    duration_min: int
    prepay_override: int | None = None
    master_ids: list[str]


class ServicePatch(BaseModel):
    name: LocalizedText | None = None
    category: Category | None = None
    description: LocalizedText | None = None
    price: int | None = None
    duration_min: int | None = None
    prepay_override: int | None = None
    is_active: bool | None = None
    master_ids: list[str] | None = None


class Schedule(BaseModel):
    master_id: str
    working_days: list[int]
    working_hours: TimeRange
    break_hours: TimeRange | None


class HotSlotIn(BaseModel):
    master_id: str
    service_id: str
    starts_at: str
    discount_pct: int = Field(ge=5, le=50)
    price: int


class Created(BaseModel):
    id: str


class RemindIn(BaseModel):
    phones: list[str]


class Queued(BaseModel):
    queued: int


# ---------- helpers ----------

def _ws_bookings(session: Session, ws: Workspace, start: date | None = None, end: date | None = None) -> list[models.Booking]:
    if ws.kind == "salon":
        q = select(models.Booking).where(models.Booking.salon_id == ws.salon_id)
    elif ws.kind == "staff":
        q = select(models.Booking).where(models.Booking.master_id == ws.master_id)
    elif ws.kind == "platform":
        q = select(models.Booking)
    else:
        q = select(models.Booking).where(models.Booking.master_id == ws.master_id, models.Booking.salon_id.is_(None))
    if start:
        q = q.where(models.Booking.starts_at >= parse_iso(f"{start.isoformat()}T00:00:00"))
    if end:
        q = q.where(models.Booking.starts_at < parse_iso(f"{(end + timedelta(days=1)).isoformat()}T00:00:00"))
    return list(session.scalars(q.order_by(models.Booking.starts_at)))


def _period(from_: str, to: str) -> tuple[date, date]:
    try:
        a, b = date.fromisoformat(from_), date.fromisoformat(to)
    except ValueError:
        raise fail(422, "Даты в формате YYYY-MM-DD")
    if b < a or (b - a).days > 366:
        raise fail(422, "Период — от одного дня до года")
    return a, b


def _ws_masters(cat: Catalog, ws: Workspace) -> list[models.Master]:
    if ws.kind == "salon":
        return cat.salon_masters(ws.salon_id)
    return [cat.masters[ws.master_id]] if ws.master_id in cat.masters else []


def _owns_service(cat: Catalog, ws: Workspace, svc: models.Service | None) -> bool:
    if not svc:
        return False
    if ws.kind == "salon":
        return svc.salon_id == ws.salon_id
    if ws.kind == "staff":
        return svc.salon_id == ws.salon_id and ws.master_id in cat.service_masters.get(svc.id, [])
    return svc.salon_id is None and ws.master_id in cat.service_masters.get(svc.id, [])


def _policy_holder(session: Session, ws: Workspace) -> models.Salon | models.Master:
    """Правило предоплаты хранится у салона или у частного мастера."""
    return session.get(models.Salon, ws.salon_id) if ws.kind in ("salon", "staff") else session.get(models.Master, ws.master_id)


def _validate_service(name: dict, price: int, duration: int, prepay_override: int | None, master_ids: list[str], salon_masters: set[str]) -> None:
    if not any(v.strip() for v in name.values()):
        raise fail(422, "Укажите название услуги")
    if price <= 0:
        raise fail(422, "Цена — целое число тенге больше нуля")
    if duration < 15 or duration % 15:
        raise fail(422, "Длительность — от 15 минут, шаг 15 минут")
    if prepay_override is not None and not 0 <= prepay_override <= price:
        raise fail(422, "Предоплата не может быть больше цены услуги")
    if not master_ids:
        raise fail(422, "Назначьте хотя бы одного мастера")
    if not set(master_ids) <= salon_masters:
        raise fail(422, "Мастер не из этого кабинета")


# ---------- endpoints ----------

@router.get("/me", response_model=BusinessMe, summary="Мой кабинет: салон и мастера (или сам частный мастер)")
def me(ws: CurrentWorkspace, session: SessionDep):
    cat = Catalog(session)
    salon = cat.salon_out(cat.salons[ws.salon_id]) if ws.kind in ("salon", "staff") else None
    return {"kind": ws.kind, "salon": salon, "masters": [cat.master_out(m) for m in _ws_masters(cat, ws)]}


@router.get("/bookings", response_model=Page[BookingExpanded], summary="Записи салона за период")
def bookings(
    ws: CurrentWorkspace,
    session: SessionDep,
    from_: Annotated[str, Query(alias="from", examples=["2026-10-20"])],
    to: Annotated[str, Query(examples=["2026-10-26"])],
    master_id: str | None = None,
    status_: Annotated[BookingStatus | None, Query(alias="status")] = None,
    service_id: str | None = None,
    category: Category | None = None,
    q: Annotated[str | None, Query(max_length=60, description="поиск по имени или телефону клиента")] = None,
):
    a, b = _period(from_, to)
    cat = Catalog(session)
    needle = (q or "").strip().lower()
    digits = "".join(ch for ch in needle if ch.isdigit())

    def keep(x: models.Booking) -> bool:
        if master_id and x.master_id != master_id or status_ and x.status != status_ or service_id and x.service_id != service_id:
            return False
        if category and cat.services[x.service_id].category != category:
            return False
        if needle and needle not in x.client_name.lower() and not (len(digits) >= 3 and digits in x.phone):
            return False
        return True

    rows = [x for x in _ws_bookings(session, ws, a, b) if keep(x)]
    return {"items": [booking_out(cat, x) for x in rows], "total": len(rows)}


@router.get("/stats", response_model=BusinessStats, summary="Статистика за период")
def stats(
    ws: CurrentWorkspace,
    session: SessionDep,
    from_: Annotated[str, Query(alias="from")],
    to: str,
):
    a, b = _period(from_, to)
    cat = Catalog(session)
    rows = _ws_bookings(session, ws, a, b)
    completed = [x for x in rows if x.status == "completed"]
    no_show = [x for x in rows if x.status == "no_show"]
    cancelled = [x for x in rows if x.status == "cancelled"]
    revenue = sum(x.price for x in completed)
    per_day: dict[date, list[models.Booking]] = defaultdict(list)
    for x in rows:
        if x.status != "cancelled":
            per_day[x.starts_at.date()].append(x)
    by_day = []
    for i in range((b - a).days + 1):
        d = a + timedelta(days=i)
        lst = per_day.get(d, [])
        by_day.append({"date": d.isoformat(), "bookings": len(lst), "revenue": sum(x.price for x in lst if x.status == "completed")})
    top: dict[str, dict] = {}
    for x in completed:
        t = top.setdefault(x.service_id, {"service_id": x.service_id, "name": cat.services[x.service_id].name, "count": 0, "revenue": 0})
        t["count"] += 1
        t["revenue"] += x.price
    finished = len(completed) + len(no_show)
    return {
        "period_from": a.isoformat(),
        "period_to": b.isoformat(),
        "bookings_total": len(rows),
        "bookings_completed": len(completed),
        "bookings_cancelled": len(cancelled),
        "bookings_no_show": len(no_show),
        "revenue": revenue,
        "no_show_rate": len(no_show) / finished if finished else 0,
        "prepay_saved": sum(x.prepaid_amount for x in no_show),
        "avg_check": round(revenue / len(completed)) if completed else 0,
        "by_day": by_day,
        "top_services": sorted(top.values(), key=lambda t: -t["revenue"])[:5],
    }


@router.get("/clients", response_model=Page[Client], summary="Клиенты салона")
def clients(ws: CurrentWorkspace, session: SessionDep):
    now = now_local()
    acc: dict[str, dict] = {}
    for x in _ws_bookings(session, ws):
        c = acc.setdefault(x.phone, {"phone": x.phone, "name": x.client_name, "visits": 0, "no_shows": 0, "total_spent": 0, "last": None, "next": None})
        if x.status == "completed":
            c["visits"] += 1
            c["total_spent"] += x.price
            c["last"] = max(c["last"] or x.starts_at, x.starts_at)
        elif x.status == "no_show":
            c["no_shows"] += 1
        elif x.status == "confirmed" and x.starts_at > now:
            c["next"] = min(c["next"] or x.starts_at, x.starts_at)
    items = []
    for c in acc.values():
        if not c["visits"] and not c["next"]:
            continue
        lapsed = not c["next"] and c["last"] is not None and (now.date() - c["last"].date()).days > LAPSED_DAYS
        items.append({
            **{k: c[k] for k in ("phone", "name", "visits", "no_shows", "total_spent")},
            "last_visit_at": to_iso(c["last"]) if c["last"] else None,
            "next_visit_at": to_iso(c["next"]) if c["next"] else None,
            "is_lapsed": lapsed,
        })
    items.sort(key=lambda c: c["last_visit_at"] or "", reverse=True)
    return {"items": items, "total": len(items)}


@router.get("/services", response_model=Page[Service], summary="Услуги салона (включая выключенные)")
def services(ws: CurrentWorkspace, session: SessionDep):
    cat = Catalog(session)
    items = [cat.service_out(s) for s in cat.services.values() if _owns_service(cat, ws, s)]
    return {"items": items, "total": len(items)}


def _service_masters(session: Session, ids: list[str]) -> list[models.Master]:
    return list(session.scalars(select(models.Master).where(models.Master.id.in_(ids))))


@router.post("/services", response_model=Service, status_code=status.HTTP_201_CREATED, summary="Новая услуга")
def create_service(body: ServiceCreate, ws: CatalogWorkspace, session: SessionDep):
    cat = Catalog(session)
    _validate_service(body.name.model_dump(), body.price, body.duration_min, body.prepay_override, body.master_ids, {m.id for m in _ws_masters(cat, ws)})
    ink = body.category in ("tattoo", "piercing")
    svc = models.Service(
        id=str(uuid.uuid4()), salon_id=ws.salon_id, category=body.category, name=body.name.model_dump(), description=body.description.model_dump(),
        duration_min=body.duration_min, price=body.price, prepay_override=body.prepay_override, price_unit="service", requires_consultation=False,
        consultation_service_id=None, min_age=18 if ink else None, minor_with_parent=body.category == "piercing", needs_reference=ink, is_active=True,
    )
    svc.masters = _service_masters(session, body.master_ids)
    session.add(svc)
    session.commit()
    return Catalog(session).service_out(svc)


@router.patch("/services/{service_id}", response_model=Service, summary="Изменить услугу")
def update_service(service_id: str, body: ServicePatch, ws: CatalogWorkspace, session: SessionDep):
    svc = session.get(models.Service, service_id)
    cat = Catalog(session)
    if not _owns_service(cat, ws, svc):
        raise fail(404, "Услуга не найдена")
    patch = body.model_dump(exclude_unset=True)
    merged = {**cat.service_out(svc), **patch}
    _validate_service(merged["name"], merged["price"], merged["duration_min"], merged["prepay_override"], merged["master_ids"], {m.id for m in _ws_masters(cat, ws)})
    for k, v in patch.items():
        if k == "master_ids":
            svc.masters = _service_masters(session, v)
        else:
            setattr(svc, k, v)
    session.commit()
    return Catalog(session).service_out(svc)


@router.put("/masters/{master_id}/schedule", response_model=Schedule, summary="Расписание мастера")
def update_schedule(master_id: str, body: Schedule, ws: CurrentWorkspace, session: SessionDep, user: CurrentUser):
    m = session.get(models.Master, master_id)
    mine = m is not None and (m.salon_id == ws.salon_id if ws.kind == "salon" else m.id == ws.master_id)  # сотрудник — только своё
    if not mine or body.master_id != master_id:
        raise fail(404, "Мастер не найден")
    if not body.working_days or not set(body.working_days) <= set(range(1, 8)):
        raise fail(422, "Выберите хотя бы один рабочий день")
    if hhmm_to_min(body.working_hours.start) >= hhmm_to_min(body.working_hours.end):
        raise fail(422, "Начало рабочего дня должно быть раньше конца")
    if body.break_hours and hhmm_to_min(body.break_hours.start) >= hhmm_to_min(body.break_hours.end):
        raise fail(422, "Перерыв указан неверно")
    m.working_days = sorted(set(body.working_days))
    m.working_hours = body.working_hours.model_dump()
    m.break_hours = body.break_hours.model_dump() if body.break_hours else None
    log(session, user.id, "schedule_update", "master", m.id)
    if ws.kind == "salon":
        _tell_master(session, m, "schedule", "Владелец салона изменил ваш график", f"Рабочие часы: {body.working_hours.start}–{body.working_hours.end}")
    session.commit()
    return body


@router.get("/prepay-policy", response_model=PrepayPolicy, summary="Правило предоплаты салона")
def get_prepay_policy(ws: CurrentWorkspace, session: SessionDep):
    return _policy_holder(session, ws).prepay_policy


@router.put("/prepay-policy", response_model=PrepayPolicy, summary="Изменить правило предоплаты")
def put_prepay_policy(body: PrepayPolicy, ws: CatalogWorkspace, session: SessionDep):
    if body.mode == "fixed" and not 500 <= body.amount <= 20000:
        raise fail(422, "Фиксированная предоплата — от 500 до 20 000 ₸")
    if body.mode == "percent" and not 10 <= body.percent <= 50:
        raise fail(422, "Процент предоплаты — от 10 до 50")
    _policy_holder(session, ws).prepay_policy = body.model_dump()
    session.commit()
    return body


MAX_PHOTO_BYTES = 1_500_000


@router.get("/photos", response_model=list[str], summary="Фото салона, загруженные владельцем")
def get_photos(ws: CurrentWorkspace, session: SessionDep):
    if ws.kind != "salon":
        return []
    return session.get(models.Salon, ws.salon_id).uploaded_photos or []


@router.put("/photos", response_model=list[str], summary="Заменить фото салона (до 4)")
def put_photos(body: list[str], ws: CatalogWorkspace, session: SessionDep):
    if ws.kind != "salon":
        raise fail(422, "Фото салона загружает только салон")
    if len(body) > 4:
        raise fail(422, "Можно загрузить до 4 фото")
    for p in body:
        if not (p.startswith("data:image/") or p.startswith("https://")):
            raise fail(422, "Фото — data:image/… или https-ссылка")
        if len(p) > MAX_PHOTO_BYTES:
            raise fail(422, "Фото слишком большое — до 1 МБ")
    session.get(models.Salon, ws.salon_id).uploaded_photos = body
    session.commit()
    return body


@router.post("/hot-slots", response_model=Created, status_code=status.HTTP_201_CREATED, summary="Горящее окно со скидкой")
def post_hot_slot(body: HotSlotIn, ws: CatalogWorkspace, session: SessionDep):
    cat = Catalog(session)
    svc = session.get(models.Service, body.service_id)
    m = session.get(models.Master, body.master_id)
    if not _owns_service(cat, ws, svc) or not m or m.id not in {x.id for x in _ws_masters(cat, ws)}:
        raise fail(404, "Услуга или мастер не найдены")
    starts = parse_iso(body.starts_at)
    if starts < now_local():
        raise fail(422, "Окно уже в прошлом")
    h = models.HotSlot(id=str(uuid.uuid4()), salon_id=ws.salon_id, master_id=m.id, service_id=svc.id, starts_at=starts, discount_pct=body.discount_pct, price=body.price, created_at=now_local())
    session.add(h)
    session.commit()
    return {"id": h.id}


@router.post("/reminders", response_model=Queued, status_code=status.HTTP_202_ACCEPTED, summary="Напомнить клиентам о себе (очередь)")
def remind(body: RemindIn, ws: CurrentWorkspace, session: SessionDep):
    known = {x.phone for x in _ws_bookings(session, ws)}
    phones = [p for p in dict.fromkeys(body.phones) if p in known]
    if not phones:
        raise fail(422, "Нет клиентов с такими номерами")
    session.add(models.Reminder(id=str(uuid.uuid4()), salon_id=ws.salon_id, master_id=ws.master_id, phones=phones, status="queued", created_at=now_local()))
    session.commit()
    return {"queued": len(phones)}


class MasterPhone(BaseModel):
    phone: str | None = Field(None, description="номер мастера; null — отвязать. По этому номеру мастер входит в свой кабинет")


class MasterPhoneOut(BaseModel):
    master_id: str
    phone: str | None
    has_account: bool


@router.put("/masters/{master_id}/phone", response_model=MasterPhoneOut, summary="Номер мастера салона — доступ в его кабинет")
def put_master_phone(master_id: str, body: MasterPhone, ws: CurrentWorkspace, session: SessionDep, user: CurrentUser):
    if ws.kind != "salon":
        raise fail(403, "Номер мастера указывает владелец салона")
    m = session.get(models.Master, master_id)
    if not m or m.salon_id != ws.salon_id:
        raise fail(404, "Мастер не найден")
    phone = None
    if body.phone:
        if phone_error(body.phone):
            raise fail(422, "Укажите телефон в формате +7 7XX XXX XX XX")
        phone = normalize_phone(body.phone)
        if session.scalar(select(models.Master.id).where(models.Master.phone == phone, models.Master.id != m.id)):
            raise fail(409, "Этот номер уже у другого мастера")
        other = session.scalar(select(models.User).where(models.User.phone == phone))
        if other and other.role == "owner":
            raise fail(409, "Это номер владельца салона")
    # старый аккаунт мастера (если номер меняется) снова становится клиентским
    if m.phone and m.phone != phone:
        old = session.scalar(select(models.User).where(models.User.phone == m.phone, models.User.master_id == m.id))
        if old:
            old.role, old.master_id, old.salon_id = "client", None, None
            session.execute(delete(models.AuthSession).where(models.AuthSession.user_id == old.id))
    m.phone = phone
    acc = None
    if phone:
        session.flush()
        acc = session.scalar(select(models.User).where(models.User.phone == phone))
        if acc:
            link_master(session, acc)
    log(session, user.id, "master_phone", "master", m.id)
    session.commit()
    return {"master_id": m.id, "phone": phone, "has_account": acc is not None}



def _tell_master(session: Session, m: models.Master, kind: str, title: str, body: str, **data) -> None:
    users = session.scalars(select(models.User).where(models.User.master_id == m.id))
    notify.send(session, users, kind, title, body, {"master_id": m.id, **data})


def _my_master(session: Session, ws: Workspace, master_id: str) -> models.Master:
    m = session.get(models.Master, master_id)
    mine = m is not None and (m.salon_id == ws.salon_id if ws.kind == "salon" else m.id == ws.master_id)
    if not mine:
        raise fail(404, "Мастер не найден")
    return m


# ---------- закрытое время: выходные, отпуск, личные дела ----------

class TimeOffIn(BaseModel):
    master_id: str
    starts_at: str = Field(examples=["2026-10-24T00:00:00+05:00"])
    ends_at: str = Field(examples=["2026-10-25T00:00:00+05:00"])
    reason: str = Field("", max_length=120)


class TimeOffOut(BaseModel):
    id: str
    master_id: str
    starts_at: str
    ends_at: str
    reason: str


def _time_off_out(t: models.TimeOff) -> dict:
    return {"id": t.id, "master_id": t.master_id, "starts_at": to_iso(t.starts_at), "ends_at": to_iso(t.ends_at), "reason": t.reason or ""}


@router.get("/time-off", response_model=list[TimeOffOut], summary="Закрытое время мастеров (с сегодняшнего дня)")
def list_time_off(ws: CurrentWorkspace, session: SessionDep):
    ids = [m.id for m in _ws_masters(Catalog(session), ws)]
    today = parse_iso(f"{now_local().date().isoformat()}T00:00:00")
    rows = session.scalars(
        select(models.TimeOff).where(models.TimeOff.master_id.in_(ids), models.TimeOff.ends_at > today).order_by(models.TimeOff.starts_at)
    )
    return [_time_off_out(t) for t in rows]


@router.post("/time-off", response_model=TimeOffOut, status_code=status.HTTP_201_CREATED, summary="Закрыть время (в эти часы клиенты не смогут записаться)")
def add_time_off(body: TimeOffIn, ws: CurrentWorkspace, session: SessionDep, user: CurrentUser):
    m = _my_master(session, ws, body.master_id)
    try:
        a, b = parse_iso(body.starts_at), parse_iso(body.ends_at)
    except ValueError:
        raise fail(422, "Время в формате ISO 8601")
    if b <= a:
        raise fail(422, "Конец должен быть позже начала")
    if (b - a).days > 60:
        raise fail(422, "Закрыть можно не больше 60 дней подряд")
    if b < now_local():
        raise fail(422, "Это время уже прошло")
    clash = session.scalars(
        select(models.Booking).where(
            models.Booking.master_id == m.id, models.Booking.status == "confirmed", models.Booking.starts_at < b, models.Booking.ends_at > a
        )
    ).all()
    if clash:
        raise fail(409, f"На это время есть записи ({len(clash)}). Сначала перенесите или отмените их.")
    t = models.TimeOff(id=str(uuid.uuid4()), master_id=m.id, starts_at=a, ends_at=b, reason=body.reason.strip(), created_at=now_local())
    session.add(t)
    log(session, user.id, "time_off_add", "master", m.id)
    if ws.kind == "salon":
        _tell_master(session, m, "schedule", "Владелец салона закрыл время в вашем расписании", f"{a:%d.%m %H:%M} — {b:%d.%m %H:%M}")
    session.commit()
    return _time_off_out(t)


@router.delete("/time-off/{time_off_id}", status_code=204, summary="Открыть закрытое время")
def delete_time_off(time_off_id: str, ws: CurrentWorkspace, session: SessionDep, user: CurrentUser):
    t = session.get(models.TimeOff, time_off_id)
    if not t:
        raise fail(404, "Не найдено")
    _my_master(session, ws, t.master_id)
    session.delete(t)
    log(session, user.id, "time_off_remove", "master", t.master_id)
    session.commit()


class MasterSettings(BaseModel):
    auto_confirm: bool = Field(description="true — записи подтверждаются сразу; false — мастер подтверждает каждую сам")


@router.put("/masters/{master_id}/settings", response_model=MasterSettings, summary="Настройки записи мастера")
def put_master_settings(master_id: str, body: MasterSettings, ws: CurrentWorkspace, session: SessionDep, user: CurrentUser):
    m = _my_master(session, ws, master_id)
    m.auto_confirm = body.auto_confirm
    log(session, user.id, "schedule_update", "master", m.id, auto_confirm=body.auto_confirm)
    session.commit()
    return body



class ClientHistory(BaseModel):
    phone: str
    name: str
    visits: int
    no_shows: int
    cancelled: int
    total_spent: int
    avg_check: int
    first_visit_at: str | None
    last_visit_at: str | None
    next_visit_at: str | None
    favorite_services: list[TopService]
    bookings: list[BookingExpanded]


@router.get("/clients/{phone}", response_model=ClientHistory, summary="История клиента: визиты, услуги, траты")
def client_history(phone: str, ws: CurrentWorkspace, session: SessionDep):
    if phone_error(phone):
        raise fail(422, "Укажите телефон в формате +7 7XX XXX XX XX")
    phone = normalize_phone(phone)
    rows = [x for x in _ws_bookings(session, ws) if x.phone == phone]
    if not rows:
        raise fail(404, "Клиент не найден")
    cat = Catalog(session)
    now = now_local()
    done = [x for x in rows if x.status == "completed"]
    top: dict[str, dict] = {}
    for x in done:
        t = top.setdefault(x.service_id, {"service_id": x.service_id, "name": cat.services[x.service_id].name, "count": 0, "revenue": 0})
        t["count"] += 1
        t["revenue"] += x.price
    upcoming = [x.starts_at for x in rows if x.status == "confirmed" and x.starts_at > now]
    spent = sum(x.price for x in done)
    return {
        "phone": phone,
        "name": max(rows, key=lambda x: x.starts_at).client_name,
        "visits": len(done),
        "no_shows": sum(x.status == "no_show" for x in rows),
        "cancelled": sum(x.status == "cancelled" for x in rows),
        "total_spent": spent,
        "avg_check": round(spent / len(done)) if done else 0,
        "first_visit_at": to_iso(min(x.starts_at for x in done)) if done else None,
        "last_visit_at": to_iso(max(x.starts_at for x in done)) if done else None,
        "next_visit_at": to_iso(min(upcoming)) if upcoming else None,
        "favorite_services": sorted(top.values(), key=lambda t: (-t["count"], -t["revenue"]))[:3],
        "bookings": [booking_out(cat, x) for x in sorted(rows, key=lambda x: x.starts_at, reverse=True)],
    }
