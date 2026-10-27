"""
Инструменты помощника: читают реальные данные (каталог, свободные окна) и ничего не меняют.
Записать, перенести или отменить помощник не может — только предложить (propose_booking),
подтверждает клиент кнопкой на сайте через обычный POST /bookings.
"""
from datetime import date, timedelta

from sqlalchemy.orm import Session

from .. import models
from ..catalog import Busy, Catalog, compute_slots
from ..prepay import price_total
from ..timeutil import hhmm_to_min, minutes_of, now_local, parse_iso, weekday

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


def find_slots(session: Session, args: dict) -> dict:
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


def salon_info(session: Session, args: dict) -> dict:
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


def propose_booking(session: Session, args: dict) -> dict:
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
    return {"proposal": _option(cat, svc, m, slot["starts_at"]), "needs_user_confirmation": True}


EXECUTORS = {"find_slots": find_slots, "salon_info": salon_info, "propose_booking": propose_booking}
