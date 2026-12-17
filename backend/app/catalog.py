"""
Каталог и свободные окна.

Catalog — снимок салонов, мастеров и услуг на один запрос (их немного, это три SELECT'а),
с производными полями: предоплата услуги, «от … ₸» салона, список услуг мастера.
Busy — занятые интервалы мастеров за период одним запросом, чтобы ближайшие окна для всей
выдачи каталога считались без запроса на каждого мастера.

Правила окон те же, что во фронтенде (src/lib/slots.ts):
 1) день рабочий у мастера и салон открыт;
 2) услуга целиком помещается в пересечение часов мастера и салона;
 3) не пересекается с перерывом и с записями (кроме отменённых);
 4) сегодня — не раньше чем через MIN_LEAD_MIN минут; шаг сетки — SLOT_STEP_MIN.
"""
from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from . import models
from .prepay import prepay_amount, price_total
from .timeutil import at_minutes, hhmm_to_min, minutes_of, now_local, to_iso, weekday

SLOT_STEP_MIN = 30
MIN_LEAD_MIN = 30


class Catalog:
    def __init__(self, session: Session):
        self.salons: dict[str, models.Salon] = {s.id: s for s in session.scalars(select(models.Salon))}
        self.masters: dict[str, models.Master] = {m.id: m for m in session.scalars(select(models.Master))}
        services = session.scalars(select(models.Service).options(selectinload(models.Service.masters))).all()
        self.services: dict[str, models.Service] = {s.id: s for s in services}
        self.service_masters: dict[str, list[str]] = {s.id: [m.id for m in s.masters] for s in services}
        self.master_services: dict[str, list[str]] = defaultdict(list)
        for s in services:
            if s.is_active:
                for mid in self.service_masters[s.id]:
                    self.master_services[mid].append(s.id)

    # ---------- производные поля ----------
    def policy_for(self, svc: models.Service) -> dict | None:
        if svc.salon_id:
            salon = self.salons.get(svc.salon_id)
            return salon.prepay_policy if salon else None
        mids = self.service_masters.get(svc.id) or []
        master = self.masters.get(mids[0]) if mids else None
        return master.prepay_policy if master else None

    def service_prepay(self, svc: models.Service) -> int:
        total = price_total(svc.price, svc.price_unit, svc.duration_min)
        if svc.prepay_override is not None:
            return min(svc.prepay_override, total)
        return prepay_amount(self.policy_for(svc), total, svc.needs_reference)

    def active_services(self, *, salon_id: str | None = None, master_id: str | None = None) -> list[models.Service]:
        out = [s for s in self.services.values() if s.is_active]
        if salon_id:
            out = [s for s in out if s.salon_id == salon_id]
        if master_id:
            out = [s for s in out if master_id in self.service_masters[s.id]]
        return out

    def salon_masters(self, salon_id: str) -> list[models.Master]:
        return [m for m in self.masters.values() if m.salon_id == salon_id]

    # ---------- сериализация (поля как в src/types) ----------
    def salon_out(self, s: models.Salon) -> dict:
        own = self.active_services(salon_id=s.id)
        data = {c.key: getattr(s, c.key) for c in models.Salon.__table__.columns if c.key != "uploaded_photos"}
        # фото, загруженные владельцем, заменяют иллюстрации (подписи и градиенты остаются для подложки)
        if s.uploaded_photos:
            base = s.photos or [{"id": s.id, "url": None, "gradient": ["#3E7BFA", "#7C5CFF"], "caption": {"ru": "", "kk": "", "en": ""}}]
            data["photos"] = [{**(base[i] if i < len(base) else base[0]), "id": f"{s.id}-up-{i}", "url": url} for i, url in enumerate(s.uploaded_photos)]
        return {
            **data,
            "min_price": min((x.price for x in own), default=0),
            "masters_count": len(self.salon_masters(s.id)),
        }

    def master_out(self, m: models.Master) -> dict:
        data = {c.key: getattr(m, c.key) for c in models.Master.__table__.columns if c.key != "price_level"}
        data["service_ids"] = list(self.master_services.get(m.id, []))
        if m.salon_id:
            data["prepay_policy"] = None
        return data

    def service_out(self, s: models.Service) -> dict:
        return {
            **{c.key: getattr(s, c.key) for c in models.Service.__table__.columns},
            "prepay_amount": self.service_prepay(s),
            "master_ids": list(self.service_masters.get(s.id, [])),
        }


class Busy:
    """Занятые интервалы (минуты от полуночи) по мастеру и дню."""

    def __init__(self, session: Session, master_ids: list[str], start: date, days: int):
        self.idx: dict[tuple[str, date], list[tuple[int, int, str]]] = defaultdict(list)
        if not master_ids:
            return
        lo = at_minutes(start, 0)
        hi = at_minutes(start + timedelta(days=days), 0)
        rows = session.execute(
            select(models.Booking.id, models.Booking.master_id, models.Booking.starts_at, models.Booking.ends_at).where(
                models.Booking.master_id.in_(master_ids),
                models.Booking.status != "cancelled",
                models.Booking.starts_at >= lo,
                models.Booking.starts_at < hi,
            )
        )
        for bid, mid, s, e in rows:
            end = minutes_of(e) if e.date() == s.date() else 24 * 60
            self.idx[(mid, s.date())].append((minutes_of(s), end, bid))
        # перерывы и выходные, которые мастер закрыл сам (могут длиться несколько дней)
        offs = session.execute(
            select(models.TimeOff.id, models.TimeOff.master_id, models.TimeOff.starts_at, models.TimeOff.ends_at).where(
                models.TimeOff.master_id.in_(master_ids), models.TimeOff.ends_at > lo, models.TimeOff.starts_at < hi
            )
        )
        for tid, mid, s, e in offs:
            d = max(s.date(), start)
            while d <= e.date() and d < start + timedelta(days=days):
                a = minutes_of(s) if d == s.date() else 0
                b = minutes_of(e) if d == e.date() else 24 * 60
                if b > a:
                    self.idx[(mid, d)].append((a, b, f"off:{tid}"))
                d += timedelta(days=1)

    def for_day(self, master_id: str, d: date, exclude: str | None = None) -> list[tuple[int, int]]:
        return [(a, b) for a, b, bid in self.idx.get((master_id, d), []) if bid != exclude]

    def load(self, master_id: str, d: date) -> int:
        return sum(b - a for a, b, _ in self.idx.get((master_id, d), []))


def working_window(master: models.Master, salon: models.Salon | None, d: date) -> tuple[int, int] | None:
    wd = weekday(d)
    if wd not in master.working_days:
        return None
    start = hhmm_to_min(master.working_hours["start"])
    end = hhmm_to_min(master.working_hours["end"])
    if salon:
        sh = salon.working_hours.get(str(wd))
        if not sh:
            return None
        start = max(start, hhmm_to_min(sh["start"]))
        end = min(end, hhmm_to_min(sh["end"]))
    return (start, end) if end > start else None


def day_slots(master: models.Master, salon: models.Salon | None, d: date, duration: int, busy: list[tuple[int, int]]) -> tuple[bool, list[dict]]:
    win = working_window(master, salon, d)
    if not win:
        return False, []
    now = now_local()
    if d < now.date():
        return True, []
    blocked = list(busy)
    if master.break_hours:
        blocked.append((hhmm_to_min(master.break_hours["start"]), hhmm_to_min(master.break_hours["end"])))
    earliest = minutes_of(now) + MIN_LEAD_MIN if d == now.date() else 0
    slots = []
    for t in range(win[0], win[1] - duration + 1, SLOT_STEP_MIN):
        if t < earliest:
            continue
        if any(t < b_end and b_start < t + duration for b_start, b_end in blocked):
            continue
        slots.append({"master_id": master.id, "starts_at": to_iso(at_minutes(d, t)), "ends_at": to_iso(at_minutes(d, t + duration))})
    return True, slots


def compute_slots(cat: Catalog, busy: Busy, svc: models.Service, master_id: str, d: date, exclude: str | None = None) -> dict:
    """Окна на день. master_id="any" — объединение мастеров услуги: на каждое время — наименее загруженный."""
    mids = cat.service_masters.get(svc.id, [])
    ids = mids if master_id == "any" else [master_id] if master_id in mids else []
    by_time: dict[str, tuple[dict, int]] = {}
    working = False
    for mid in ids:
        m = cat.masters[mid]
        salon = cat.salons.get(m.salon_id) if m.salon_id else None
        is_working, slots = day_slots(m, salon, d, svc.duration_min, busy.for_day(mid, d, exclude))
        working = working or is_working
        load = busy.load(mid, d)
        for s in slots:
            cur = by_time.get(s["starts_at"])
            if cur is None or load < cur[1]:
                by_time[s["starts_at"]] = (s, load)
    slots = sorted((v[0] for v in by_time.values()), key=lambda s: s["starts_at"])
    return {"date": d.isoformat(), "is_working": working, "slots": slots}


def nearest_slot(cat: Catalog, busy: Busy, masters: list[models.Master], category: str | None = None, days: int = 7, start: date | None = None) -> dict | None:
    """Ближайшее окно у набора мастеров (на их самую короткую услугу) в пределах days дней."""
    start = start or now_local().date()
    for i in range(days):
        d = start + timedelta(days=i)
        best = None
        for m in masters:
            if category and category not in m.categories:
                continue
            own = [cat.services[sid] for sid in cat.master_services.get(m.id, [])]
            own = [s for s in own if not category or s.category == category]
            if not own:
                continue
            salon = cat.salons.get(m.salon_id) if m.salon_id else None
            _, slots = day_slots(m, salon, d, min(s.duration_min for s in own), busy.for_day(m.id, d))
            if slots and (best is None or slots[0]["starts_at"] < best["starts_at"]):
                best = {"master_id": m.id, "starts_at": slots[0]["starts_at"]}
        if best:
            return best
    return None
