"""
Инструменты помощника: читают реальные данные (каталог, окна, записи, статистику) и ничего не меняют.
Записать, перенести, отменить, выставить горящее окно или напомнить клиентам помощник не может —
только подготовить предложение (proposal); подтверждает человек кнопкой на сайте, и сайт вызывает
обычный API (POST /bookings, PATCH /bookings/{id}, POST /business/hot-slots …) с его правами.
"""
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy.orm import Session

from sqlalchemy import select

from .. import models
from ..auth import Workspace
from ..catalog import Busy, Catalog, compute_slots
from ..prepay import FREE_CANCEL_HOURS, FREE_RESCHEDULES, price_total
from ..timeutil import hhmm_to_min, minutes_of, now_local, parse_iso, to_iso, weekday


@dataclass(frozen=True)
class Ctx:
    """Кто пишет: телефон вошедшего клиента и кабинет (салон / частный мастер), если есть."""

    user_phone: str | None = None
    workspace: Workspace | None = None

CATEGORIES = ["hair", "nails", "brows", "makeup", "face", "epilation", "barber", "tattoo", "piercing"]
DISTRICTS = ["almaly", "bostandyk", "medeu", "auezov", "zhetysu", "turksib", "nauryzbay", "alatau", "astana_almaty", "baikonyr", "esil", "saryarka", "nura"]
MAX_DAYS = 14

TOOLS = [
    {
        "name": "find_slots",
        "description": (
            "Find real free booking slots. Returns up to `limit` options, each with option fields (service_id, master_id, starts_at) "
            "needed by propose_booking, plus salon or independent specialist, district, price and prepayment. "
            "Use it for any request to book or for 'what is free today/tomorrow'. Filter by category and/or a service name in any language "
            "(e.g. 'френч', 'gel', 'фейд'). Dates are YYYY-MM-DD in Almaty time; times are HH:MM."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "city": {"type": "string", "enum": ["almaty", "astana"]},
                "category": {"type": "string", "enum": CATEGORIES},
                "service_query": {"type": "string", "description": "words from the service name, any language"},
                "date_from": {"type": "string", "description": "first day to search, YYYY-MM-DD; default today"},
                "days": {"type": "integer", "minimum": 1, "maximum": MAX_DAYS, "description": "how many days to search from date_from; default 3"},
                "time_from": {"type": "string", "description": "earliest start, HH:MM"},
                "time_to": {"type": "string", "description": "latest end, HH:MM"},
                "district": {"type": "string", "enum": DISTRICTS},
                "price_max": {"type": "integer", "description": "maximum price in tenge"},
                "salon_or_master": {"type": "string", "description": "limit to one salon or specialist by name or id"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 6},
            },
            "required": ["city"],
        },
    },
    {
        "name": "salon_info",
        "description": "Address, district, phone, today's opening hours, prepayment rule and the cheapest services of a salon or independent specialist, found by name (any spelling) or id.",
        "input_schema": {
            "type": "object",
            "properties": {"name_or_id": {"type": "string"}},
            "required": ["name_or_id"],
        },
    },
    {
        "name": "propose_booking",
        "description": (
            "Check that a slot from find_slots is still free and prepare it for the user's confirmation. Does NOT create a booking: "
            "after calling it, ask the user to confirm; the site shows a Confirm button."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "service_id": {"type": "string"},
                "master_id": {"type": "string"},
                "starts_at": {"type": "string", "description": "ISO time exactly as returned by find_slots"},
            },
            "required": ["service_id", "master_id", "starts_at"],
        },
    },
]


def _loc(text: dict | str | None) -> str:
    if not text:
        return ""
    return text if isinstance(text, str) else text.get("ru") or ""


def _option(cat: Catalog, svc: models.Service, master: models.Master, starts_at: str) -> dict:
    salon = cat.salons.get(master.salon_id) if master.salon_id else None
    return {
        "service_id": svc.id,
        "master_id": master.id,
        "starts_at": starts_at,
        "service": svc.name,
        "category": svc.category,
        "duration_min": svc.duration_min,
        "price": price_total(svc.price, svc.price_unit, svc.duration_min),
        "prepay": cat.service_prepay(svc),
        "master": master.name,
        "salon": salon.name if salon else None,
        "salon_id": salon.id if salon else None,
        "district": master.district or (salon.district if salon else None),
        "rating": salon.rating if salon else master.rating,
    }


def _matches(svc: models.Service, query: str) -> bool:
    words = [w for w in query.lower().split() if len(w) > 1]
    hay = " ".join(svc.name.values()).lower()
    # грубая основа слова: маникюра → маникю
    return all(w[: max(4, len(w) - 2)] in hay for w in words)


def find_slots(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    cat = Catalog(session)
    city = args.get("city", "almaty")
    start = date.fromisoformat(args["date_from"]) if args.get("date_from") else now_local().date()
    start = max(start, now_local().date())
    days = min(int(args.get("days") or 3), MAX_DAYS)
    t_from = hhmm_to_min(args["time_from"]) if args.get("time_from") else None
    t_to = hhmm_to_min(args["time_to"]) if args.get("time_to") else None
    who = (args.get("salon_or_master") or "").strip().lower()
    limit = int(args.get("limit") or 4)

    services = [s for s in cat.services.values() if s.is_active]
    if args.get("category"):
        services = [s for s in services if s.category == args["category"]]
    if args.get("service_query"):
        services = [s for s in services if _matches(s, args["service_query"])]
    if args.get("price_max"):
        services = [s for s in services if price_total(s.price, s.price_unit, s.duration_min) <= args["price_max"]]

    pairs = []
    for s in services:
        for mid in cat.service_masters.get(s.id, []):
            m = cat.masters.get(mid)
            if not m or m.city != city:
                continue
            salon = cat.salons.get(m.salon_id) if m.salon_id else None
            district = m.district or (salon.district if salon else None)
            if args.get("district") and district != args["district"]:
                continue
            if who and who not in (m.name.lower(), m.id, (salon.name.lower() if salon else ""), (salon.id if salon else "")):
                continue
            pairs.append((s, m))

    busy = Busy(session, list({m.id for _, m in pairs}), start, days)
    found: dict[str, dict] = {}
    for s, m in pairs:
        for i in range(days):
            d = start + timedelta(days=i)
            slots = compute_slots(cat, busy, s, m.id, d)["slots"]
            ok = [x for x in slots if (t_from is None or minutes_of(parse_iso(x["starts_at"])) >= t_from)
                  and (t_to is None or minutes_of(parse_iso(x["starts_at"])) + s.duration_min <= t_to)]
            if ok:
                # одна карточка на мастера — самое раннее окно
                cur = found.get(m.id)
                if not cur or ok[0]["starts_at"] < cur["starts_at"]:
                    found[m.id] = _option(cat, s, m, ok[0]["starts_at"])
                break
    options = sorted(found.values(), key=lambda o: (o["starts_at"], -o["rating"]))[:limit]
    return {"options": options, "searched": {"from": start.isoformat(), "days": days, "services_matched": len(services)}}


def salon_info(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    cat = Catalog(session)
    q = args["name_or_id"].strip().lower()
    salon = next((s for s in cat.salons.values() if s.id == q or s.name.lower() == q or q in s.name.lower()), None)
    master = None if salon else next((m for m in cat.masters.values() if m.salon_id is None and (m.id == q or q in m.name.lower())), None)
    if not salon and not master:
        return {"error": "not_found", "hint": "use find_slots or ask the user for the exact name"}
    wd = str(weekday(now_local().date()))
    if salon:
        own = cat.active_services(salon_id=salon.id)
        hours = salon.working_hours.get(wd)
        return {
            "kind": "salon", "id": salon.id, "name": salon.name, "city": salon.city, "district": salon.district,
            "address": salon.address, "lat": salon.lat, "lng": salon.lng, "phone": salon.phone, "rating": salon.rating,
            "open_today": hours, "prepay_policy": salon.prepay_policy,
            "services": [{"name": s.name, "price": s.price, "duration_min": s.duration_min} for s in sorted(own, key=lambda s: s.price)[:8]],
        }
    own = cat.active_services(master_id=master.id)
    works_today = int(wd) in master.working_days
    return {
        "kind": "independent_specialist", "id": master.id, "name": master.name, "city": master.city, "district": master.district,
        "address": master.address, "lat": master.lat, "lng": master.lng, "phone": master.phone, "rating": master.rating,
        "home_visit": master.home_visit, "open_today": master.working_hours if works_today else None, "prepay_policy": master.prepay_policy,
        "services": [{"name": s.name, "price": s.price, "duration_min": s.duration_min} for s in sorted(own, key=lambda s: s.price)[:8]],
    }


def propose_booking(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    cat = Catalog(session)
    svc = cat.services.get(args["service_id"])
    m = cat.masters.get(args["master_id"])
    if not svc or not svc.is_active or not m or m.id not in cat.service_masters.get(svc.id, []):
        return {"error": "invalid_option", "hint": "call find_slots again and use its fields exactly"}
    try:
        starts = parse_iso(args["starts_at"])
    except ValueError:
        return {"error": "invalid_time"}
    day = compute_slots(cat, Busy(session, [m.id], starts.date(), 1), svc, m.id, starts.date())
    slot = next((s for s in day["slots"] if parse_iso(s["starts_at"]) == starts), None)
    if not slot:
        return {"error": "slot_taken", "hint": "this time is no longer free; call find_slots for the nearest alternative"}
    return {"proposal": {"kind": "booking", **_option(cat, svc, m, slot["starts_at"])}, "needs_user_confirmation": True}


# ---------------------------------------------------------------- записи вошедшего клиента

CLIENT_TOOLS = [
    {
        "name": "my_bookings",
        "description": "Upcoming active bookings of the signed-in client: booking_id, service, specialist, salon, time, prepayment status, how many free reschedules are left and hours until the visit.",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "reschedule_options",
        "description": "Free times with the same specialist and service for moving one of the client's bookings (one free reschedule per booking).",
        "input_schema": {
            "type": "object",
            "properties": {"booking_id": {"type": "string"}, "date_from": {"type": "string", "description": "YYYY-MM-DD"}, "days": {"type": "integer", "minimum": 1, "maximum": 14}},
            "required": ["booking_id"],
        },
    },
    {
        "name": "propose_reschedule",
        "description": "Check a new time from reschedule_options and prepare the move for the client's confirmation. Does NOT move anything by itself.",
        "input_schema": {"type": "object", "properties": {"booking_id": {"type": "string"}, "starts_at": {"type": "string"}}, "required": ["booking_id", "starts_at"]},
    },
    {
        "name": "propose_cancel",
        "description": f"Prepare cancelling one of the client's bookings and tell whether the prepayment is refunded (more than {FREE_CANCEL_HOURS} h before the visit) or kept. Does NOT cancel by itself.",
        "input_schema": {"type": "object", "properties": {"booking_id": {"type": "string"}}, "required": ["booking_id"]},
    },
]


def _my_booking(session: Session, ctx: Ctx | None, booking_id: str) -> models.Booking | dict:
    if not ctx or not ctx.user_phone:
        return {"error": "not_signed_in", "hint": "ask the user to sign in with their phone on the My bookings page"}
    b = session.get(models.Booking, booking_id)
    if not b or b.phone != ctx.user_phone:
        return {"error": "not_found", "hint": "call my_bookings and use its booking_id"}
    if b.status != "confirmed" or b.starts_at < now_local():
        return {"error": "not_active", "hint": "only upcoming active bookings can be changed"}
    return b


def _booking_brief(cat: Catalog, b: models.Booking) -> dict:
    svc, m = cat.services[b.service_id], cat.masters[b.master_id]
    salon = cat.salons.get(b.salon_id) if b.salon_id else None
    return {
        "booking_id": b.id, "service": svc.name, "service_id": svc.id, "master": m.name, "master_id": m.id,
        "salon": salon.name if salon else None, "starts_at": to_iso(b.starts_at), "price": b.price,
        "payment_status": b.payment_status, "prepaid_amount": b.prepaid_amount,
        "free_reschedules_left": max(0, FREE_RESCHEDULES - b.reschedule_count),
        "hours_until_visit": round((b.starts_at - now_local()).total_seconds() / 3600, 1),
    }


def my_bookings(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    if not ctx or not ctx.user_phone:
        return {"error": "not_signed_in", "hint": "ask the user to sign in with their phone on the My bookings page"}
    cat = Catalog(session)
    rows = session.scalars(
        select(models.Booking).where(models.Booking.phone == ctx.user_phone, models.Booking.status == "confirmed", models.Booking.starts_at >= now_local()).order_by(models.Booking.starts_at)
    ).all()
    return {"bookings": [_booking_brief(cat, b) for b in rows]}


def reschedule_options(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    b = _my_booking(session, ctx, args["booking_id"])
    if isinstance(b, dict):
        return b
    if b.reschedule_count >= FREE_RESCHEDULES:
        return {"error": "free_reschedule_used", "hint": "the free reschedule is used; the client can cancel or contact the salon"}
    cat = Catalog(session)
    svc = cat.services[b.service_id]
    start = max(date.fromisoformat(args["date_from"]) if args.get("date_from") else now_local().date(), now_local().date())
    days = min(int(args.get("days") or 7), MAX_DAYS)
    busy = Busy(session, [b.master_id], start, days)
    out: list[str] = []
    for i in range(days):
        for sl in compute_slots(cat, busy, svc, b.master_id, start + timedelta(days=i), exclude=b.id)["slots"]:
            # варианты через полтора часа, чтобы они отличались
            if out and (parse_iso(sl["starts_at"]) - parse_iso(out[-1])).total_seconds() < 90 * 60:
                continue
            out.append(sl["starts_at"])
            if len(out) >= 5:
                return {"booking": _booking_brief(cat, b), "free_times": out}
    return {"booking": _booking_brief(cat, b), "free_times": out}


def propose_reschedule(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    b = _my_booking(session, ctx, args["booking_id"])
    if isinstance(b, dict):
        return b
    if b.reschedule_count >= FREE_RESCHEDULES:
        return {"error": "free_reschedule_used"}
    cat = Catalog(session)
    try:
        starts = parse_iso(args["starts_at"])
    except ValueError:
        return {"error": "invalid_time"}
    day = compute_slots(cat, Busy(session, [b.master_id], starts.date(), 1), cat.services[b.service_id], b.master_id, starts.date(), exclude=b.id)
    if not any(parse_iso(x["starts_at"]) == starts for x in day["slots"]):
        return {"error": "slot_taken", "hint": "call reschedule_options again"}
    return {"proposal": {"kind": "reschedule", **_booking_brief(cat, b), "new_starts_at": to_iso(starts)}, "needs_user_confirmation": True}


def propose_cancel(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    b = _my_booking(session, ctx, args["booking_id"])
    if isinstance(b, dict):
        return b
    cat = Catalog(session)
    paid = b.payment_status == "paid"
    refunded = not paid or (b.starts_at - now_local()).total_seconds() / 3600 >= FREE_CANCEL_HOURS
    return {"proposal": {"kind": "cancel", **_booking_brief(cat, b), "deposit_refunded": refunded}, "needs_user_confirmation": True}


# ---------------------------------------------------------------- кабинет салона / частного мастера

MASTER_TOOLS = [
    {
        "name": "business_summary",
        "description": "Revenue, bookings, completed visits, no-shows, average check, deposits kept on no-shows, most popular services and the busiest / quietest day for the last N days (1 = today).",
        "input_schema": {"type": "object", "properties": {"days": {"type": "integer", "minimum": 1, "maximum": 90}}, "required": ["days"]},
    },
    {
        "name": "empty_windows",
        "description": "Free gaps in the schedule of the dashboard's specialists on a date (YYYY-MM-DD; default today), with the service used to measure them.",
        "input_schema": {"type": "object", "properties": {"date": {"type": "string"}}},
    },
    {
        "name": "propose_hot_slot",
        "description": "Prepare a discounted 'hot slot' for a free window from empty_windows. Does NOT publish it: the owner confirms with a button.",
        "input_schema": {
            "type": "object",
            "properties": {"master_id": {"type": "string"}, "service_id": {"type": "string"}, "starts_at": {"type": "string"}, "discount_pct": {"type": "integer", "minimum": 5, "maximum": 50}},
            "required": ["master_id", "service_id", "starts_at"],
        },
    },
    {
        "name": "lapsed_clients",
        "description": "Clients who have not visited for more than 45 days and have no upcoming booking — to suggest a reminder. The owner confirms sending with a button.",
        "input_schema": {"type": "object", "properties": {}},
    },
]


def _ws(ctx: Ctx | None) -> Workspace | dict:
    if not ctx or not ctx.workspace:
        return {"error": "no_dashboard", "hint": "available only in the salon or specialist dashboard"}
    return ctx.workspace


def _ws_masters(cat: Catalog, ws: Workspace) -> list[models.Master]:
    return cat.salon_masters(ws.salon_id) if ws.kind == "salon" else [cat.masters[ws.master_id]]


def business_summary(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    from ..routers import business  # здесь — чтобы не было цикла импортов

    ws = _ws(ctx)
    if isinstance(ws, dict):
        return ws
    days = max(1, min(int(args.get("days") or 7), 90))
    to = now_local().date()
    st = business.stats(ws, session, (to - timedelta(days=days - 1)).isoformat(), to.isoformat())
    by_day = [d for d in st["by_day"]]
    busiest = max(by_day, key=lambda d: d["bookings"]) if by_day else None
    quietest = min(by_day, key=lambda d: d["bookings"]) if by_day else None
    top = sorted(st["top_services"], key=lambda t: -t["count"])[:3]
    return {k: st[k] for k in ("period_from", "period_to", "bookings_total", "bookings_completed", "bookings_cancelled", "bookings_no_show", "revenue", "avg_check", "prepay_saved")} | {
        "no_show_rate_pct": round(st["no_show_rate"] * 100, 1),
        "top_services": [{"name": t["name"], "count": t["count"], "revenue": t["revenue"]} for t in top],
        "busiest_day": busiest, "quietest_day": quietest,
    }


def empty_windows(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    ws = _ws(ctx)
    if isinstance(ws, dict):
        return ws
    cat = Catalog(session)
    d = date.fromisoformat(args["date"]) if args.get("date") else now_local().date()
    masters = _ws_masters(cat, ws)
    busy = Busy(session, [m.id for m in masters], d, 1)
    out = []
    for m in masters:
        own = [cat.services[sid] for sid in cat.master_services.get(m.id, [])]
        if not own:
            continue
        svc = max(own, key=lambda s: s.price)
        starts: list[str] = []
        for sl in compute_slots(cat, busy, svc, m.id, d)["slots"]:
            # начала свободных промежутков, а не каждые 30 минут
            if not starts or (parse_iso(sl["starts_at"]) - parse_iso(starts[-1])).total_seconds() >= 120 * 60:
                starts.append(sl["starts_at"])
        if starts:
            out.append({"master_id": m.id, "master": m.name, "service_id": svc.id, "service": svc.name, "price": svc.price, "free_starts": starts[:4]})
    return {"date": d.isoformat(), "windows": out}


def propose_hot_slot(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    ws = _ws(ctx)
    if isinstance(ws, dict):
        return ws
    cat = Catalog(session)
    m, svc = cat.masters.get(args["master_id"]), cat.services.get(args["service_id"])
    if not m or m not in _ws_masters(cat, ws) or not svc or m.id not in cat.service_masters.get(svc.id, []):
        return {"error": "invalid_option", "hint": "use master_id and service_id from empty_windows"}
    try:
        starts = parse_iso(args["starts_at"])
    except ValueError:
        return {"error": "invalid_time"}
    day = compute_slots(cat, Busy(session, [m.id], starts.date(), 1), svc, m.id, starts.date())
    if not any(parse_iso(x["starts_at"]) == starts for x in day["slots"]):
        return {"error": "slot_taken", "hint": "call empty_windows again"}
    pct = int(args.get("discount_pct") or 15)
    total = price_total(svc.price, svc.price_unit, svc.duration_min)
    return {"proposal": {"kind": "hot_slot", "master_id": m.id, "master": m.name, "service_id": svc.id, "service": svc.name, "starts_at": to_iso(starts),
                         "discount_pct": pct, "price": total, "hot_price": round(total * (100 - pct) / 100 / 100) * 100}, "needs_user_confirmation": True}


def lapsed_clients(session: Session, args: dict, ctx: Ctx | None = None) -> dict:
    from ..routers import business

    ws = _ws(ctx)
    if isinstance(ws, dict):
        return ws
    items = [c for c in business.clients(ws, session)["items"] if c["is_lapsed"]]
    if not items:
        return {"lapsed": 0}
    return {"lapsed": len(items), "examples": [{"name": c["name"], "last_visit_at": c["last_visit_at"]} for c in items[:3]],
            "proposal": {"kind": "remind", "phones": [c["phone"] for c in items], "count": len(items)}, "needs_user_confirmation": True}


EXECUTORS = {
    "find_slots": find_slots, "salon_info": salon_info, "propose_booking": propose_booking,
    "my_bookings": my_bookings, "reschedule_options": reschedule_options, "propose_reschedule": propose_reschedule, "propose_cancel": propose_cancel,
    "business_summary": business_summary, "empty_windows": empty_windows, "propose_hot_slot": propose_hot_slot, "lapsed_clients": lapsed_clients,
}


def tools_for(role: str, ctx: Ctx) -> list[dict]:
    """Клиенту — каталог и его записи; кабинету — статистика и окна. Набор стабилен для одной роли (кэш)."""
    if role == "master":
        return [*MASTER_TOOLS, TOOLS[1]]
    return [*TOOLS, *CLIENT_TOOLS]
