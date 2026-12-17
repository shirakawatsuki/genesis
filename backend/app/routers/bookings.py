"""
Записи: создание, перенос, отмена, предоплата.

Правила те же, что на сайте (src/api/bookings.ts):
- записаться можно только на свободное окно (сервер пересчитывает окна сам, время от клиента не принимается на веру);
- двойной записи нет: создание и перенос идут под блокировкой мастера, окно проверяется ещё раз внутри неё;
- отмена раньше чем за 24 ч — предоплата возвращается, позже — остаётся у мастера;
- один бесплатный перенос; неявка — предоплата остаётся у мастера.
Оплата — демо: деньги не списываются, статус меняется сразу.

Доступ: свои записи видит клиент (по аккаунту или номеру телефона); запись салона — владелец и мастер записи, запись частного мастера — сам мастер.
Мастер может подтвердить запись (если выключено автоподтверждение), перенести или отменить её — клиент получает уведомление,
предоплата при отмене мастером возвращается всегда, а перенос мастером не тратит бесплатный перенос клиента.
Гость (записался без входа) управляет записью по секрету manage_token из ответа POST /bookings —
в заголовке X-Booking-Token. Отметить визит (completed / no_show) может только владелец салона.
"""
import threading
import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Body, Depends, Header, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import promotions as promo
from .. import models, notify
from ..auth import CurrentUser, OptionalUser, log, new_token, same, sha, workspace_of
from ..catalog import Busy, Catalog, compute_slots
from ..database import get_session
from ..errors import fail
from ..phone import normalize_phone, phone_error
from ..prepay import FREE_CANCEL_HOURS, FREE_RESCHEDULES, price_total
from ..schemas import BookingCreate, BookingCreated, BookingExpanded, BookingUpdate, CancelRequest, CancelResult, Page, PayRequest
from ..timeutil import now_local, parse_iso, to_iso

router = APIRouter(prefix="/bookings", tags=["Записи"])
SessionDep = Annotated[Session, Depends(get_session)]
TokenHeader = Annotated[str | None, Header(alias="X-Booking-Token", description="секрет из ответа POST /bookings — для гостя")]
ERRORS = {403: {"description": "Нет доступа к записи"}, 404: {"description": "Не найдено"}, 409: {"description": "Время занято или действие недоступно"}, 422: {"description": "Неверные данные"}}

# В одном процессе запись идёт по очереди; в PostgreSQL дополнительно блокируются строки мастеров (SELECT … FOR UPDATE),
# поэтому двойной записи нет и при нескольких процессах сервера.
_lock = threading.Lock()
HIDDEN = {"manage_token_hash", "user_id", "confirmed_at", "updated_at"}


def booking_out(cat: Catalog, b: models.Booking) -> dict:
    data = {c.key: getattr(b, c.key) for c in models.Booking.__table__.columns if c.key not in HIDDEN}
    data.update(starts_at=to_iso(b.starts_at), ends_at=to_iso(b.ends_at), created_at=to_iso(b.created_at))
    data["awaiting_confirmation"] = b.status == "confirmed" and b.confirmed_at is None
    data["cancel_reason"] = b.cancel_reason or ""
    salon = cat.salons.get(b.salon_id) if b.salon_id else None
    data.update(
        service=cat.service_out(cat.services[b.service_id]),
        master=cat.master_out(cat.masters[b.master_id]),
        salon=cat.salon_out(salon) if salon else None,
    )
    return data


def _by_business(b: models.Booking, user: models.User | None) -> bool:
    ws = workspace_of(user)
    return bool(ws and ws.owns_booking(b))


def _tell(session: Session, cat: Catalog, b: models.Booking, to: str, kind: str, title: str, body: str, **extra) -> None:
    """Уведомление клиенту (to="client") или мастеру и салону (to="business")."""
    users = notify.client_of(session, b) if to == "client" else notify.business_of(session, b)
    data = notify.booking_data(b, cat.services[b.service_id].name, cat.masters[b.master_id].name, **extra)
    notify.send(session, users, kind, title, body, data)


def _when(b: models.Booking) -> str:
    return b.starts_at.strftime("%d.%m в %H:%M")


def _get(session: Session, booking_id: str, user: models.User | None, token: str | None) -> models.Booking:
    b = session.get(models.Booking, booking_id)
    if not b:
        raise fail(404, "Запись не найдена")
    if not can_manage(b, user, token):
        raise fail(403, "Нет доступа к этой записи. Войдите по номеру, на который она сделана.")
    return b


def can_manage(b: models.Booking, user: models.User | None, token: str | None) -> bool:
    if user and (user.phone == b.phone or (b.user_id and user.id == b.user_id)):
        return True
    ws = workspace_of(user)
    if ws and ws.owns_booking(b):
        return True
    return bool(token and b.manage_token_hash and same(b.manage_token_hash, sha(token)))


def _parse_time(value: str) -> datetime:
    try:
        return parse_iso(value)
    except ValueError:
        raise fail(422, "Время в формате ISO 8601, например 2026-10-21T14:30:00+05:00")


def _lock_masters(session: Session, master_ids: list[str]) -> None:
    # в SQLite FOR UPDATE игнорируется — там хватает блокировки процесса
    session.execute(select(models.Master.id).where(models.Master.id.in_(master_ids)).with_for_update())


def _find_slot(session: Session, cat: Catalog, svc: models.Service, master_id: str, starts: datetime, exclude: str | None = None) -> dict | None:
    mids = cat.service_masters[svc.id] if master_id == "any" else [master_id]
    _lock_masters(session, mids)
    day = compute_slots(cat, Busy(session, mids, starts.date(), 1), svc, master_id, starts.date(), exclude)
    return next((s for s in day["slots"] if s["starts_at"] == to_iso(starts)), None)


@router.post("", response_model=BookingCreated, status_code=status.HTTP_201_CREATED, responses=ERRORS, summary="Записаться (можно без входа)")
def create_booking(body: BookingCreate, session: SessionDep, user: OptionalUser):
    cat = Catalog(session)
    svc = cat.services.get(body.service_id)
    if not svc or not svc.is_active:
        raise fail(404, "Услуга не найдена или больше не оказывается")
    if body.master_id != "any" and body.master_id not in cat.service_masters[svc.id]:
        raise fail(422, "Этот мастер не выполняет выбранную услугу")
    if len(body.client_name.strip()) < 2:
        raise fail(422, "Укажите имя — минимум 2 буквы")
    if phone_error(body.phone):
        raise fail(422, "Укажите телефон в формате +7 7XX XXX XX XX")
    starts = _parse_time(body.starts_at)
    if starts < now_local():
        raise fail(422, "Нельзя записаться на прошедшее время")
    if svc.min_age and not body.age_confirmed:
        raise fail(422, f"Подтвердите, что вам есть {svc.min_age} лет")
    need = cat.service_prepay(svc)
    full_price = price_total(svc.price, svc.price_unit, svc.duration_min)
    promotion = None
    if body.promotion_id:
        promotion = session.get(models.Promotion, body.promotion_id)
        if not promotion:
            raise fail(404, "Акция не найдена")
        problem = promo.applicable(cat, promotion, svc, starts.date())
        if problem:
            raise fail(409, problem)
    discount = promo.discount_for(promotion, full_price) if promotion else 0
    # предоплата не может быть больше цены со скидкой
    need = min(need, full_price - discount)
    if svc.needs_reference and need > 0 and not body.prepay:
        raise fail(422, "Для этой услуги нужна предоплата")
    if len(body.reference_photos) > 3:
        raise fail(422, "Можно прикрепить до 3 фото")

    with _lock:
        slot = _find_slot(session, cat, svc, body.master_id, starts)
        if not slot:
            session.rollback()
            raise fail(409, "Это время только что заняли. Выберите другое окно.")
        if promotion and not promo.reserve(session, promotion.id):
            session.rollback()
            raise fail(409, "Места по акции только что закончились")
        prepaid = body.prepay and need > 0
        manage_token = new_token()
        master = cat.masters[slot["master_id"]]
        now = now_local()
        b = models.Booking(
            id=str(uuid.uuid4()),
            service_id=svc.id,
            master_id=slot["master_id"],
            salon_id=svc.salon_id,
            starts_at=parse_iso(slot["starts_at"]),
            ends_at=parse_iso(slot["ends_at"]),
            client_name=body.client_name.strip(),
            phone=normalize_phone(body.phone),
            comment=body.comment.strip(),
            status="confirmed",
            reference_text=body.reference_text.strip(),
            reference_photos=body.reference_photos,
            age_confirmed=body.age_confirmed,
            prepaid=prepaid,
            prepaid_amount=need if prepaid else 0,
            prepay_amount=need,
            # «оплачу позже» — запись создаётся, предоплата ждёт оплаты
            payment_status="not_required" if not need else "paid" if prepaid else "pending",
            payment_method=(body.payment_method or "kaspi_qr") if prepaid else None,
            reschedule_count=0,
            price=full_price - discount,
            price_before=full_price if promotion else None,
            discount=discount,
            promotion_id=promotion.id if promotion else None,
            source="genesis",
            created_at=now_local(),
            manage_token_hash=sha(manage_token),
            user_id=user.id if user and user.role == "client" else None,
            confirmed_at=now if master.auto_confirm else None,
        )
        session.add(b)
        session.flush()
        log(session, user.id if user else None, "booking_create", "booking", b.id)
        if master.auto_confirm:
            _tell(session, cat, b, "business", "booking_new", "Новая запись", f"{b.client_name} — {_when(b)}")
        else:
            _tell(session, cat, b, "business", "booking_pending", "Запись ждёт подтверждения", f"{b.client_name} — {_when(b)}")
        session.commit()
    return {**booking_out(cat, b), "manage_token": manage_token}


@router.get("", response_model=Page[BookingExpanded], summary="Мои записи (по номеру, с которым вошли)")
def list_bookings(session: SessionDep, user: CurrentUser):
    cat = Catalog(session)
    mine = or_(models.Booking.phone == user.phone, models.Booking.user_id == user.id)
    rows = session.scalars(select(models.Booking).where(mine).order_by(models.Booking.starts_at.desc())).all()
    return {"items": [booking_out(cat, b) for b in rows], "total": len(rows)}


@router.get("/{booking_id}", response_model=BookingExpanded, responses=ERRORS, summary="Запись")
def get_booking(booking_id: str, session: SessionDep, user: OptionalUser, token: TokenHeader = None):
    return booking_out(Catalog(session), _get(session, booking_id, user, token))


@router.patch("/{booking_id}", response_model=BookingExpanded, responses=ERRORS, summary="Перенос записи или отметка визита")
def update_booking(booking_id: str, body: BookingUpdate, session: SessionDep, user: OptionalUser, token: TokenHeader = None):
    if (body.starts_at is None) == (body.status is None):
        raise fail(422, "Передайте starts_at (перенос) или status (отметка визита)")
    cat = Catalog(session)
    b = _get(session, booking_id, user, token)
    now = now_local()

    if body.starts_at is not None:
        if b.status != "confirmed":
            raise fail(409, "Перенести можно только активную запись")
        if b.starts_at < now:
            raise fail(409, "Визит уже прошёл")
        by_business = _by_business(b, user)
        # бесплатный перенос — правило для клиента; мастер переносит, договорившись с клиентом
        if not by_business and b.reschedule_count >= FREE_RESCHEDULES:
            raise fail(409, "Бесплатный перенос уже использован. Отмените запись или свяжитесь с салоном.")
        starts = _parse_time(body.starts_at)
        if starts < now:
            raise fail(422, "Нельзя записаться на прошедшее время")
        old = to_iso(b.starts_at)
        with _lock:
            slot = _find_slot(session, cat, cat.services[b.service_id], b.master_id, starts, exclude=b.id)
            if not slot:
                session.rollback()
                raise fail(409, "Это время уже занято. Выберите другое окно.")
            b.starts_at, b.ends_at = parse_iso(slot["starts_at"]), parse_iso(slot["ends_at"])
            if not by_business:
                b.reschedule_count += 1
            b.updated_at = now
            log(session, user.id if user else None, "booking_move", "booking", b.id, by="master" if by_business else "client")
            if by_business:
                _tell(session, cat, b, "client", "booking_moved", "Мастер перенёс запись", f"Новое время: {_when(b)}" + (f". {body.reason.strip()}" if body.reason.strip() else ""), old_starts_at=old, by="master", reason=body.reason.strip())
            else:
                _tell(session, cat, b, "business", "booking_moved", "Клиент перенёс запись", f"{b.client_name} — {_when(b)}", old_starts_at=old, by="client")
            session.commit()
        return booking_out(cat, b)

    ws = workspace_of(user)
    if not (ws and ws.owns_booking(b)):
        raise fail(403, "Отметить визит может только салон или мастер")
    if body.status == "cancelled":
        raise fail(422, "Для отмены — POST /bookings/{id}/cancel: там учитываются правила предоплаты")
    if body.status == "confirmed" and b.status not in ("completed", "no_show"):
        # «вернуть» можно только ошибочную отметку визита; отменённая запись не восстанавливается — время могли занять
        raise fail(409, "Отменённую запись нельзя вернуть — создайте новую")
    if body.status in ("completed", "no_show") and b.starts_at > now:
        raise fail(409, "Отметить визит можно только после его начала")
    b.status = body.status
    # неявка — предоплата остаётся у мастера
    if body.status == "no_show" and b.payment_status == "paid":
        b.payment_status = "kept"
    b.updated_at = now
    log(session, user.id, "booking_status", "booking", b.id, status=body.status)
    session.commit()
    return booking_out(cat, b)


@router.post("/{booking_id}/pay", response_model=BookingExpanded, responses=ERRORS, summary="Внести предоплату (демо)")
def pay(booking_id: str, body: PayRequest, session: SessionDep, user: OptionalUser, token: TokenHeader = None):
    b = _get(session, booking_id, user, token)
    if b.status != "confirmed":
        raise fail(409, "Запись уже не активна")
    if b.payment_status != "pending":
        raise fail(409, "Предоплата уже внесена или не требуется")
    b.prepaid, b.prepaid_amount, b.payment_status, b.payment_method = True, b.prepay_amount, "paid", body.method
    log(session, user.id if user else None, "booking_pay", "booking", b.id)
    session.commit()
    return booking_out(Catalog(session), b)


@router.post("/{booking_id}/cancel", response_model=CancelResult, responses=ERRORS, summary="Отменить запись (клиент или мастер)")
def cancel(booking_id: str, session: SessionDep, user: OptionalUser, token: TokenHeader = None, body: Annotated[CancelRequest | None, Body()] = None):
    b = _get(session, booking_id, user, token)
    if b.status != "confirmed":
        raise fail(409, "Запись уже не активна")
    cat = Catalog(session)
    reason = (body.reason if body else "").strip()
    by_business = _by_business(b, user) and not (user and (user.phone == b.phone or user.id == b.user_id))
    hours_left = (b.starts_at - now_local()).total_seconds() / 3600
    paid = b.payment_status == "paid"
    # отменил мастер — предоплата возвращается всегда
    refunded = not paid or by_business or hours_left >= FREE_CANCEL_HOURS
    b.status = "cancelled"
    promo.release(session, b)
    b.payment_status = ("refunded" if refunded else "kept") if paid else "not_required"
    b.cancelled_by = "master" if by_business else "client"
    b.cancel_reason = reason
    b.updated_at = now_local()
    log(session, user.id if user else None, "booking_cancel", "booking", b.id, by=b.cancelled_by)
    if by_business:
        _tell(session, cat, b, "client", "booking_cancelled", "Мастер отменил запись", f"{_when(b)}" + (f". {reason}" if reason else ""), by="master", reason=reason, refunded=refunded and paid)
    else:
        _tell(session, cat, b, "business", "booking_cancelled", "Клиент отменил запись", f"{b.client_name} — {_when(b)}" + (f". {reason}" if reason else ""), by="client", reason=reason)
    session.commit()
    return {"booking": booking_out(cat, b), "deposit_refunded": refunded}


@router.post("/{booking_id}/confirm", response_model=BookingExpanded, responses=ERRORS, summary="Подтвердить запись (мастер или салон)")
def confirm(booking_id: str, session: SessionDep, user: CurrentUser):
    b = session.get(models.Booking, booking_id)
    if not b:
        raise fail(404, "Запись не найдена")
    if not _by_business(b, user):
        raise fail(403, "Подтверждает запись мастер или салон")
    if b.status != "confirmed":
        raise fail(409, "Запись уже не активна")
    cat = Catalog(session)
    if b.confirmed_at is None:
        b.confirmed_at = b.updated_at = now_local()
        log(session, user.id, "booking_confirm", "booking", b.id)
        _tell(session, cat, b, "client", "booking_confirmed", "Запись подтверждена", f"{cat.masters[b.master_id].name} ждёт вас {_when(b)}")
        session.commit()
    return booking_out(cat, b)
