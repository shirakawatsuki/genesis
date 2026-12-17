"""
Аналитика кабинета и платформы — только по реальным записям из базы, без выдуманных чисел.

Определения:
  выручка          — сумма цен выполненных записей (status=completed);
  ожидаемая выручка — сумма цен подтверждённых будущих записей;
  спрос            — записи, кроме отменённых (выполненные, неявки, подтверждённые);
  загрузка мастера  — минуты записей / рабочие минуты (рабочие часы мастера и салона − перерыв − закрытое время).

Прогноз — профиль по дням недели × ограниченный линейный тренд, уже сделанные записи — нижняя граница,
интервал 80 % — по разбросу прошлых дней вокруг профиля. Годовую сезонность по короткой истории
не оценить — это возвращается в ограничениях прогноза.
Тексты (рекомендации, ограничения, типы дней) — коды; переводы на трёх языках делает сайт/приложение.
"""
from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from statistics import mean, pstdev

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import holidays, models
from .catalog import Catalog, working_window
from .timeutil import hhmm_to_min, today

MIN_HISTORY_DAYS = 21
MIN_HISTORY_BOOKINGS = 30
HISTORY_WINDOW = 84  # не больше 12 недель — свежий профиль спроса
LAPSED_DAYS = 45
Z80 = 1.2816


def pct(a: float, b: float) -> float | None:
    """Изменение a к b в долях; None, если сравнивать не с чем."""
    return None if not b else round((a - b) / b, 4)


def share(a: float, b: float) -> float:
    return round(a / b, 4) if b else 0.0


def owner_of(cat: Catalog, svc: models.Service | None) -> str:
    """Чья услуга: название салона или имя частного мастера (одинаковые названия услуг на платформе различимы)."""
    if not svc:
        return ""
    if svc.salon_id and svc.salon_id in cat.salons:
        return cat.salons[svc.salon_id].name
    mids = cat.service_masters.get(svc.id) or []
    return cat.masters[mids[0]].name if mids and mids[0] in cat.masters else ""


def demand(b: models.Booking) -> bool:
    return b.status != "cancelled"


def minutes(b: models.Booking) -> int:
    return max(0, int((b.ends_at - b.starts_at).total_seconds() // 60))


def days(a: date, b: date):
    for i in range((b - a).days + 1):
        yield a + timedelta(days=i)


def bucket(d: date, group: str) -> str:
    if group == "week":
        return (d - timedelta(days=d.weekday())).isoformat()
    if group == "month":
        return d.strftime("%Y-%m")
    if group == "year":
        return str(d.year)
    return d.isoformat()


def month_bounds(ym: str) -> tuple[date, date]:
    y, m = (int(x) for x in ym.split("-"))
    first = date(y, m, 1)
    nxt = date(y + (m == 12), m % 12 + 1, 1)
    return first, nxt - timedelta(days=1)


# ---------------------------------------------------------------- рабочее время мастеров


@dataclass
class Capacity:
    """Рабочие минуты мастеров по дням (с учётом перерыва и закрытого времени)."""

    cat: Catalog
    masters: list[models.Master]
    off: dict[str, list[tuple[datetime, datetime]]] = field(default_factory=dict)

    @classmethod
    def load(cls, session: Session, cat: Catalog, masters: list[models.Master], a: date, b: date) -> "Capacity":
        ids = [m.id for m in masters]
        off: dict[str, list] = defaultdict(list)
        if ids:
            q = select(models.TimeOff).where(
                models.TimeOff.master_id.in_(ids),
                models.TimeOff.ends_at > datetime(a.year, a.month, a.day),
                models.TimeOff.starts_at < datetime(b.year, b.month, b.day) + timedelta(days=1),
            )
            for t in session.scalars(q):
                off[t.master_id].append((t.starts_at, t.ends_at))
        return cls(cat, masters, dict(off))

    def master_day(self, m: models.Master, d: date) -> int:
        salon = self.cat.salons.get(m.salon_id) if m.salon_id else None
        win = working_window(m, salon, d)
        if not win:
            return 0
        start, end = win
        total = end - start
        if m.break_hours:
            bs, be = hhmm_to_min(m.break_hours["start"]), hhmm_to_min(m.break_hours["end"])
            total -= max(0, min(end, be) - max(start, bs))
        day0 = datetime(d.year, d.month, d.day)
        for s, e in self.off.get(m.id, []):
            s_min = max(start, int((s - day0).total_seconds() // 60))
            e_min = min(end, int((e - day0).total_seconds() // 60))
            total -= max(0, e_min - s_min)
        return max(0, total)

    def day(self, d: date) -> int:
        return sum(self.master_day(m, d) for m in self.masters)


# ---------------------------------------------------------------- финансы


def finance(rows: list[models.Booking], prev: list[models.Booking], cat: Catalog, a: date, b: date, group: str) -> dict:
    now_day = today()

    def totals(lst: list[models.Booking]) -> dict:
        done = [x for x in lst if x.status == "completed"]
        no_show = [x for x in lst if x.status == "no_show"]
        revenue = sum(x.price for x in done)
        return {
            "revenue": revenue,
            "expected": sum(x.price for x in lst if x.status == "confirmed" and x.starts_at.date() >= now_day),
            "bookings": sum(1 for x in lst if demand(x)),
            "completed": len(done),
            "cancelled": sum(1 for x in lst if x.status == "cancelled"),
            "no_show": len(no_show),
            "avg_check": round(revenue / len(done)) if done else 0,
            "discounts": sum(x.discount or 0 for x in done),
            "prepay_kept": sum(x.prepaid_amount for x in no_show),
        }

    cur, before = totals(rows), totals(prev)
    series: dict[str, dict] = {}
    for d in days(a, b):
        k = bucket(d, group)
        series.setdefault(k, {"key": k, "revenue": 0, "expected": 0, "bookings": 0, "completed": 0, "avg_check": 0})
    for x in rows:
        s = series[bucket(x.starts_at.date(), group)]
        if demand(x):
            s["bookings"] += 1
        if x.status == "completed":
            s["completed"] += 1
            s["revenue"] += x.price
        elif x.status == "confirmed" and x.starts_at.date() >= now_day:
            s["expected"] += x.price
    for s in series.values():
        s["avg_check"] = round(s["revenue"] / s["completed"]) if s["completed"] else 0

    svc: dict[str, dict] = {}
    by_cat: dict[str, dict] = {}
    for x in rows:
        if x.status != "completed":
            continue
        service = cat.services.get(x.service_id)
        t = svc.setdefault(x.service_id, {"service_id": x.service_id, "name": service.name if service else {}, "owner": owner_of(cat, service), "category": service.category if service else "", "count": 0, "revenue": 0})
        t["count"] += 1
        t["revenue"] += x.price
        c = by_cat.setdefault(t["category"], {"category": t["category"], "count": 0, "revenue": 0})
        c["count"] += 1
        c["revenue"] += x.price
    for t in list(svc.values()) + list(by_cat.values()):
        t["share"] = share(t["revenue"], cur["revenue"])
        if "service_id" in t:
            t["avg_check"] = round(t["revenue"] / t["count"])

    return {
        "period": {"from": a.isoformat(), "to": b.isoformat(), "group": group},
        "previous": {"from": (a - (b - a) - timedelta(days=1)).isoformat(), "to": (a - timedelta(days=1)).isoformat()},
        "totals": cur,
        "previous_totals": before,
        "change": {k: pct(cur[k], before[k]) for k in ("revenue", "bookings", "completed", "avg_check", "no_show", "cancelled")},
        "series": list(series.values()),
        "top_services": sorted(svc.values(), key=lambda t: -t["revenue"])[:10],
        "categories": sorted(by_cat.values(), key=lambda t: -t["revenue"]),
    }


# ---------------------------------------------------------------- клиенты


def clients(all_rows: list[models.Booking], a: date, b: date) -> dict:
    now_day = today()
    first_visit: dict[str, date] = {}
    visits: dict[str, list[date]] = defaultdict(list)
    future: set[str] = set()
    names: dict[str, str] = {}
    for x in all_rows:
        names[x.phone] = x.client_name
        d = x.starts_at.date()
        if x.status == "completed":
            visits[x.phone].append(d)
            first_visit[x.phone] = min(first_visit.get(x.phone, d), d)
        elif x.status == "confirmed" and d >= now_day:
            future.add(x.phone)

    in_period = [x for x in all_rows if a <= x.starts_at.date() <= b]
    came: dict[str, dict] = {}
    for x in in_period:
        if x.status != "completed":
            continue
        c = came.setdefault(x.phone, {"phone": x.phone, "name": names[x.phone], "visits": 0, "spent": 0})
        c["visits"] += 1
        c["spent"] += x.price
    new = [p for p in came if a <= first_visit[p] <= b]
    returning = [p for p in came if first_visit[p] < a]

    gaps = []
    for lst in visits.values():
        lst.sort()
        gaps += [(y - x).days for x, y in zip(lst, lst[1:]) if (y - x).days > 0]
    lapsed = [p for p, lst in visits.items() if p not in future and (now_day - max(lst)).days > LAPSED_DAYS]

    total = len(in_period)
    cancelled = [x for x in in_period if x.status == "cancelled"]
    no_show = sum(1 for x in in_period if x.status == "no_show")
    finished = no_show + sum(1 for x in in_period if x.status == "completed")
    frequency = defaultdict(int)
    for c in came.values():
        frequency["1" if c["visits"] == 1 else "2" if c["visits"] == 2 else "3+"] += 1
    return {
        "period": {"from": a.isoformat(), "to": b.isoformat()},
        "clients": len(came),
        "new": len(new),
        "returning": len(returning),
        "returning_share": share(len(returning), len(came)),
        "visits_per_client": round(sum(c["visits"] for c in came.values()) / len(came), 2) if came else 0,
        "avg_days_between_visits": round(mean(gaps), 1) if len(gaps) >= 3 else None,
        "frequency": [{"visits": k, "clients": frequency.get(k, 0)} for k in ("1", "2", "3+")],
        "bookings": total,
        "cancelled": len(cancelled),
        "cancel_rate": share(len(cancelled), total),
        "cancelled_by": {k: sum(1 for x in cancelled if (x.cancelled_by or "client") == k) for k in ("client", "master", "system")},
        "no_show": no_show,
        "no_show_rate": share(no_show, finished),
        "lapsed": len(lapsed),
        "lapsed_spent": sum(x.price for x in all_rows if x.phone in set(lapsed) and x.status == "completed"),
        "top_clients": sorted(came.values(), key=lambda c: (-c["spent"], -c["visits"]))[:10],
    }


# ---------------------------------------------------------------- мастера


def masters(rows: list[models.Booking], cap: Capacity, a: date, b: date) -> dict:
    by_master: dict[str, list[models.Booking]] = defaultdict(list)
    for x in rows:
        by_master[x.master_id].append(x)
    out = []
    for m in cap.masters:
        lst = by_master.get(m.id, [])
        done = [x for x in lst if x.status == "completed"]
        no_show = sum(1 for x in lst if x.status == "no_show")
        work = {d: cap.master_day(m, d) for d in days(a, b)}
        booked: dict[date, int] = defaultdict(int)
        per_wd: dict[int, int] = defaultdict(int)
        for x in lst:
            if demand(x):
                booked[x.starts_at.date()] += minutes(x)
                per_wd[x.starts_at.isoweekday()] += 1
        work_min = sum(work.values())
        booked_min = sum(min(booked[d], work[d]) if work[d] else 0 for d in work)
        revenue = sum(x.price for x in done)
        out.append({
            "master_id": m.id,
            "name": m.name,
            "rating": m.rating,
            "bookings": sum(1 for x in lst if demand(x)),
            "completed": len(done),
            "cancelled": sum(1 for x in lst if x.status == "cancelled"),
            "no_show": no_show,
            "no_show_rate": share(no_show, no_show + len(done)),
            "revenue": revenue,
            "avg_check": round(revenue / len(done)) if done else 0,
            "work_hours": round(work_min / 60, 1),
            "booked_hours": round(booked_min / 60, 1),
            "free_hours": round(max(0, work_min - booked_min) / 60, 1),
            "load": share(booked_min, work_min),
            "revenue_per_hour": round(revenue / (work_min / 60)) if work_min else 0,
            "busiest_weekday": max(per_wd, key=per_wd.get) if per_wd else None,
            "by_weekday": [{"weekday": wd, "bookings": per_wd.get(wd, 0)} for wd in range(1, 8)],
        })
    out.sort(key=lambda r: -r["revenue"])
    work_all = sum(r["work_hours"] for r in out)
    return {
        "period": {"from": a.isoformat(), "to": b.isoformat()},
        "masters": out,
        "load": share(sum(r["booked_hours"] for r in out), work_all),
        "free_hours": round(sum(r["free_hours"] for r in out), 1),
    }


# ---------------------------------------------------------------- месяц: выходные и праздники


def month(rows: list[models.Booking], history: list[models.Booking], cap: Capacity, ym: str, forecast_daily: dict[date, float]) -> dict:
    a, b = month_bounds(ym)
    now_day = today()
    per_day: dict[date, list[models.Booking]] = defaultdict(list)
    for x in rows:
        per_day[x.starts_at.date()].append(x)
    out_days = []
    for d in days(a, b):
        lst = per_day.get(d, [])
        work = cap.day(d)
        booked = sum(minutes(x) for x in lst if demand(x))
        out_days.append({
            "date": d.isoformat(),
            "weekday": d.isoweekday(),
            "kind": holidays.day_kind(d),
            "holiday": holidays.holiday(d) or holidays.pre_holiday(d),
            "past": d < now_day,
            "bookings": sum(1 for x in lst if demand(x)),
            "revenue": sum(x.price for x in lst if x.status == "completed"),
            "expected": sum(x.price for x in lst if x.status == "confirmed" and d >= now_day),
            "load": share(min(booked, work), work) if work else None,
            "forecast": round(forecast_daily[d], 1) if d in forecast_daily else None,
        })

    past = [x for x in out_days if x["past"]]
    basis = "actual" if len(past) == len(out_days) else "partial" if past else "none"

    def group_stats(lst: list[dict]) -> dict:
        loads = [x["load"] for x in lst if x["load"] is not None]
        return {
            "days": len(lst),
            "bookings_avg": round(mean(x["bookings"] for x in lst), 1) if lst else None,
            "revenue_avg": round(mean(x["revenue"] for x in lst)) if lst else None,
            "load_avg": round(mean(loads), 4) if loads else None,
        }

    groups = {k: group_stats([x for x in past if x["kind"] == k]) for k in ("weekday", "weekend", "pre_holiday", "holiday")}

    # профиль по истории (не только этот месяц) — сравнение выходных и будней там, где в месяце мало прошедших дней
    hist_days: dict[date, int] = defaultdict(int)
    for x in history:
        if demand(x):
            hist_days[x.starts_at.date()] += 1
    profile = {}
    if hist_days:
        start = min(hist_days)
        span = [d for d in days(start, now_day - timedelta(days=1))]
        for k in ("weekday", "weekend", "pre_holiday", "holiday"):
            vals = [hist_days.get(d, 0) for d in span if holidays.day_kind(d) == k]
            profile[k] = {"days": len(vals), "bookings_avg": round(mean(vals), 1) if vals else None}

    top = sorted(past, key=lambda x: -x["revenue"])[:5]
    return {
        "month": ym,
        "basis": basis,
        "days": out_days,
        "groups": groups,
        "history_profile": profile,
        "holidays": [{"date": d.isoformat(), "code": c} for d, c in holidays.upcoming(a, (b - a).days + 1)],
        "top_days": [{"date": x["date"], "revenue": x["revenue"], "bookings": x["bookings"], "kind": x["kind"]} for x in top if x["revenue"]],
        "totals": {
            "revenue": sum(x["revenue"] for x in out_days),
            "expected": sum(x["expected"] for x in out_days),
            "bookings": sum(x["bookings"] for x in out_days),
        },
    }


# ---------------------------------------------------------------- прогноз


@dataclass
class Model:
    sufficient: bool
    history_days: int
    history_bookings: int
    profile: dict[int, float]
    rel_trend_per_day: float
    sigma: float
    center: date
    avg_check: int
    completion: float
    holiday_factor: float | None


def fit(history: list[models.Booking]) -> Model:
    """history — все записи (любые даты); берутся прошедшие дни за последние HISTORY_WINDOW дней."""
    now_day = today()
    past = [x for x in history if x.starts_at.date() < now_day]
    if not past:
        return Model(False, 0, 0, {}, 0.0, 0.0, now_day, 0, 0.0, None)
    start = max(min(x.starts_at.date() for x in past), now_day - timedelta(days=HISTORY_WINDOW))
    end = now_day - timedelta(days=1)
    window = [x for x in past if x.starts_at.date() >= start]
    counts = {d: 0 for d in days(start, end)}
    for x in window:
        if demand(x):
            counts[x.starts_at.date()] += 1
    n_days = len(counts)
    n_book = sum(counts.values())
    ordinary = {d: c for d, c in counts.items() if not holidays.holiday(d)}

    profile = {}
    for wd in range(1, 8):
        vals = [c for d, c in ordinary.items() if d.isoweekday() == wd]
        profile[wd] = mean(vals) if vals else 0.0

    # тренд по полным неделям, считая назад от вчерашнего дня
    weeks = []
    for k in range(n_days // 7):
        w_end = end - timedelta(days=7 * k)
        weeks.append(sum(counts.get(w_end - timedelta(days=i), 0) for i in range(7)))
    weeks.reverse()
    rel = 0.0
    if len(weeks) >= 3 and mean(weeks) > 0:
        xs = list(range(len(weeks)))
        mx, my = mean(xs), mean(weeks)
        slope = sum((x - mx) * (y - my) for x, y in zip(xs, weeks)) / sum((x - mx) ** 2 for x in xs)
        rel = max(-0.10, min(0.10, slope / my)) / 7  # не больше ±10 % в неделю

    resid = [c - profile[d.isoweekday()] for d, c in ordinary.items()]
    sigma = pstdev(resid) if len(resid) > 1 else 0.0

    done = [x for x in window if x.status == "completed"]
    no_show = sum(1 for x in window if x.status == "no_show")
    avg_check = round(sum(x.price for x in done) / len(done)) if done else 0
    completion = len(done) / (len(done) + no_show) if done or no_show else 0.0

    hol = [c / profile[d.isoweekday()] for d, c in counts.items() if holidays.holiday(d) and profile[d.isoweekday()] > 0]
    return Model(
        sufficient=n_days >= MIN_HISTORY_DAYS and n_book >= MIN_HISTORY_BOOKINGS,
        history_days=n_days,
        history_bookings=n_book,
        profile=profile,
        rel_trend_per_day=rel,
        sigma=sigma,
        center=start + (end - start) / 2,
        avg_check=avg_check,
        completion=completion,
        holiday_factor=round(mean(hol), 3) if len(hol) >= 2 else None,
    )


def predict_day(m: Model, d: date) -> float:
    base = m.profile.get(d.isoweekday(), 0.0)
    factor = max(0.75, min(1.25, 1 + m.rel_trend_per_day * (d - m.center).days))
    if holidays.holiday(d) and m.holiday_factor is not None:
        factor *= m.holiday_factor
    return base * factor


def forecast(history: list[models.Booking], cap: Capacity, cat: Catalog) -> dict:
    now_day = today()
    m = fit(history)
    booked: dict[date, int] = defaultdict(int)
    booked_rev: dict[date, int] = defaultdict(int)
    booked_min: dict[tuple[str, date], int] = defaultdict(int)
    for x in history:
        d = x.starts_at.date()
        if d > now_day and x.status == "confirmed":
            booked[d] += 1
            booked_rev[d] += x.price
            booked_min[(x.master_id, d)] += minutes(x)

    base = {
        "sufficient": m.sufficient,
        "history_days": m.history_days,
        "history_bookings": m.history_bookings,
        "required": {"days": MIN_HISTORY_DAYS, "bookings": MIN_HISTORY_BOOKINGS},
        "limitations": ["no_yearly_seasonality"],
    }
    next7 = [now_day + timedelta(days=i) for i in range(1, 8)]
    if not m.sufficient:
        base["limitations"].insert(0, "short_history")
        base["next_week"] = {
            "days": [{"date": d.isoformat(), "booked": booked.get(d, 0)} for d in next7],
            "booked": sum(booked.get(d, 0) for d in next7),
        }
        return base

    def day_row(d: date) -> dict:
        p = predict_day(m, d)
        if cap.day(d) == 0:
            p = 0.0
        p = max(p, booked.get(d, 0))
        lo = max(booked.get(d, 0), p - Z80 * m.sigma)
        return {"date": d.isoformat(), "weekday": d.isoweekday(), "kind": holidays.day_kind(d), "booked": booked.get(d, 0),
                "expected": round(p, 1), "low": round(lo, 1), "high": round(p + Z80 * m.sigma, 1)}

    week = [day_row(d) for d in next7]
    week_sigma = m.sigma * math.sqrt(7)
    per_booking = m.avg_check * m.completion

    # следующий календарный месяц
    first_next = (now_day.replace(day=1) + timedelta(days=32)).replace(day=1)
    a, b = month_bounds(first_next.strftime("%Y-%m"))
    month_rows = [day_row(d) for d in days(a, b)]
    m_count = sum(r["expected"] for r in month_rows)
    m_sigma = m.sigma * math.sqrt(len(month_rows))
    already = sum(booked_rev.get(d, 0) for d in days(a, b))
    revenue = max(already, round(m_count * per_booking))

    # загрузка мастеров на 30 дней: профиль минут по дням недели у каждого мастера
    horizon = [now_day + timedelta(days=i) for i in range(1, 31)]
    hist_start = now_day - timedelta(days=m.history_days)
    per_master_wd: dict[tuple[str, int], list[int]] = defaultdict(list)
    day_min: dict[tuple[str, date], int] = defaultdict(int)
    for x in history:
        d = x.starts_at.date()
        if hist_start <= d < now_day and demand(x):
            day_min[(x.master_id, d)] += minutes(x)
    loads = []
    for mst in cap.masters:
        for d in days(hist_start, now_day - timedelta(days=1)):
            if cap.master_day(mst, d) > 0 and not holidays.holiday(d):
                per_master_wd[(mst.id, d.isoweekday())].append(day_min.get((mst.id, d), 0))
        work = pred = have = 0
        for d in horizon:
            w = cap.master_day(mst, d)
            if not w:
                continue
            vals = per_master_wd.get((mst.id, d.isoweekday()), [])
            factor = max(0.75, min(1.25, 1 + m.rel_trend_per_day * (d - m.center).days))
            got = booked_min.get((mst.id, d), 0)
            work += w
            have += min(got, w)
            pred += min(w, max(got, (mean(vals) if vals else 0) * factor))
        loads.append({"master_id": mst.id, "name": mst.name, "work_hours": round(work / 60, 1),
                      "booked": share(have, work), "expected": share(pred, work)})
    loads.sort(key=lambda r: -r["expected"])

    # слабые дни: по профилю дней недели и конкретные даты на 14 дней вперёд
    working_profile = {wd: v for wd, v in m.profile.items() if v > 0}
    avg_day = mean(working_profile.values()) if working_profile else 0
    weak_weekdays = [{"weekday": wd, "expected": round(v, 1), "vs_avg": pct(v, avg_day)}
                     for wd, v in sorted(working_profile.items(), key=lambda kv: kv[1])[:2] if avg_day and v < 0.85 * avg_day]
    weak_dates = [r for r in (day_row(now_day + timedelta(days=i)) for i in range(1, 15))
                  if avg_day and 0 < r["expected"] < 0.7 * avg_day]

    # популярные услуги: доля за последнее окно и рост к такому же окну перед ним
    # (окно — до 28 дней, но не больше половины истории, чтобы оба окна были полностью покрыты данными)
    win = min(28, m.history_days // 2)
    last_w = defaultdict(int)
    prev_w = defaultdict(int)
    for x in history:
        if not demand(x):
            continue
        age = (now_day - x.starts_at.date()).days
        if 1 <= age <= win:
            last_w[x.service_id] += 1
        elif win < age <= 2 * win:
            prev_w[x.service_id] += 1
    total_w = sum(last_w.values())
    next30 = sum(day_row(d)["expected"] for d in horizon)
    top = []
    for sid, cnt in sorted(last_w.items(), key=lambda kv: -kv[1])[:8]:
        svc = cat.services.get(sid)
        top.append({"service_id": sid, "name": svc.name if svc else {}, "owner": owner_of(cat, svc), "category": svc.category if svc else "",
                    "window_days": win, "last": cnt, "prev": prev_w.get(sid, 0),
                    "growth": pct(cnt, prev_w[sid]) if prev_w.get(sid, 0) >= 3 else None,
                    "expected_30": round(share(cnt, total_w) * next30)})

    limitations = list(base["limitations"])
    if any(holidays.holiday(d) for d in days(now_day, b)) and m.holiday_factor is None:
        limitations.append("holiday_effect_unknown")
    if m.history_days < 56:
        limitations.append("trend_short")
    return {
        **base,
        "limitations": limitations,
        "method": {"trend_per_week": round(m.rel_trend_per_day * 7, 4), "sigma_day": round(m.sigma, 2),
                   "avg_check": m.avg_check, "completion": round(m.completion, 4), "holiday_factor": m.holiday_factor},
        "next_week": {
            "days": week,
            "expected": round(sum(r["expected"] for r in week)),
            "low": round(max(sum(r["booked"] for r in week), sum(r["expected"] for r in week) - Z80 * week_sigma)),
            "high": round(sum(r["expected"] for r in week) + Z80 * week_sigma),
            "booked": sum(r["booked"] for r in week),
        },
        "next_month": {
            "month": a.strftime("%Y-%m"),
            "bookings": round(m_count),
            "revenue": revenue,
            "revenue_low": max(already, round((m_count - Z80 * m_sigma) * per_booking)),
            "revenue_high": round((m_count + Z80 * m_sigma) * per_booking),
            "already_booked": already,
        },
        "master_load": loads,
        "low_demand": {"weekdays": weak_weekdays, "dates": weak_dates},
        "top_services": top,
        "daily": {r["date"]: r["expected"] for r in month_rows},
    }


# ---------------------------------------------------------------- рекомендации


def ev(key: str, value, fmt: str = "int") -> dict:
    return {"key": key, "value": value, "fmt": fmt}


def recommendations(fc: dict, ms: dict, cl: dict, fin: dict, prepay_enabled: bool | None, kind: str) -> list[dict]:
    """Правила на реальных показателях; у каждой рекомендации — цифры, на которых она основана."""
    out: list[dict] = []
    now_day = today()

    if not fc["sufficient"]:
        out.append({"kind": "insufficient_data", "priority": 1, "action": None, "params": {},
                    "evidence": [ev("history_days", fc["history_days"]), ev("history_bookings", fc["history_bookings"]),
                                 ev("required_days", fc["required"]["days"]), ev("required_bookings", fc["required"]["bookings"])]})
    else:
        weak = fc["low_demand"]["weekdays"]
        if weak and kind != "staff":
            w = weak[0]
            out.append({"kind": "low_day_promo", "priority": 1, "action": "promotion",
                        "params": {"weekday": w["weekday"], "discount": 15 if (w["vs_avg"] or 0) < -0.35 else 10},
                        "evidence": [ev("weekday", w["weekday"], "weekday"), ev("expected_per_day", w["expected"], "num"),
                                     ev("vs_avg", w["vs_avg"], "pct")]})
        dates = fc["low_demand"]["dates"]
        if dates and kind != "staff":
            out.append({"kind": "promo_dates", "priority": 2, "action": "promotion",
                        "params": {"from": dates[0]["date"], "to": dates[-1]["date"], "count": len(dates)},
                        "evidence": [ev("date", r["date"], "date") | {"note": r["expected"]} for r in dates[:4]]})
        nw = fc["next_week"]
        out.append({"kind": "next_week", "priority": 3, "action": None,
                    "params": {"expected": nw["expected"], "low": nw["low"], "high": nw["high"]},
                    "evidence": [ev("booked", nw["booked"]), ev("expected", nw["expected"]), ev("range", f'{nw["low"]}–{nw["high"]}', "text")]})
        for t in fc["top_services"]:
            g = t["growth"]
            if g is not None and g >= 0.3 and t["last"] >= 5:
                out.append({"kind": "service_growth", "priority": 2, "action": "services", "params": {"service": t["name"]},
                            "evidence": [ev("window_days", t["window_days"]), ev("last", t["last"]), ev("prev", t["prev"]), ev("growth", g, "pct")]})
                break
        for t in fc["top_services"]:
            g = t["growth"]
            if g is not None and g <= -0.3 and t["prev"] >= 5 and kind != "staff":
                out.append({"kind": "service_decline", "priority": 2, "action": "promotion", "params": {"service": t["name"]},
                            "evidence": [ev("window_days", t["window_days"]), ev("last", t["last"]), ev("prev", t["prev"]), ev("growth", g, "pct")]})
                break

    rows = [r for r in ms["masters"] if r["work_hours"] > 0]
    busy = [r for r in rows if r["load"] >= 0.85]
    idle = [r for r in rows if r["load"] < 0.4]
    if busy:
        r = max(busy, key=lambda r: r["load"])
        out.append({"kind": "peak_load", "priority": 1, "action": "schedule", "params": {"master": r["name"], "weekday": r["busiest_weekday"]},
                    "evidence": [ev("load", r["load"], "pct"), ev("free_hours", r["free_hours"], "num"), ev("weekday", r["busiest_weekday"], "weekday")]})
    if idle and kind == "salon":
        r = min(idle, key=lambda r: r["load"])
        out.append({"kind": "master_idle", "priority": 2, "action": "promotion", "params": {"master": r["name"]},
                    "evidence": [ev("load", r["load"], "pct"), ev("free_hours", r["free_hours"], "num"), ev("team_load", ms["load"], "pct")]})

    if cl["no_show_rate"] >= 0.08 and cl["no_show"] >= 3 and prepay_enabled is False:
        out.append({"kind": "no_show_prepay", "priority": 1, "action": "prepay", "params": {},
                    "evidence": [ev("no_show_rate", cl["no_show_rate"], "pct"), ev("no_show", cl["no_show"]),
                                 ev("lost", round(cl["no_show"] * (fin["totals"]["avg_check"] or 0)), "money")]})
    if cl["cancel_rate"] >= 0.15 and cl["cancelled"] >= 5:
        out.append({"kind": "cancellations", "priority": 2, "action": None, "params": {},
                    "evidence": [ev("cancel_rate", cl["cancel_rate"], "pct"), ev("cancelled", cl["cancelled"]),
                                 ev("by_client", cl["cancelled_by"]["client"]), ev("by_master", cl["cancelled_by"]["master"])]})
    if cl["lapsed"] >= 3:
        out.append({"kind": "lapsed_clients", "priority": 2, "action": "clients", "params": {"count": cl["lapsed"]},
                    "evidence": [ev("lapsed", cl["lapsed"]), ev("lapsed_spent", cl["lapsed_spent"], "money"), ev("days", LAPSED_DAYS)]})
    if fin["change"]["revenue"] is not None and fin["change"]["revenue"] <= -0.15 and fin["previous_totals"]["revenue"] > 0:
        out.append({"kind": "revenue_drop", "priority": 1, "action": None, "params": {},
                    "evidence": [ev("revenue", fin["totals"]["revenue"], "money"), ev("previous", fin["previous_totals"]["revenue"], "money"),
                                 ev("change", fin["change"]["revenue"], "pct")]})

    for d, code in holidays.upcoming(now_day + timedelta(days=1), 21):
        evidence = [ev("date", d.isoformat(), "date"), ev("days_left", (d - now_day).days)]
        fac = fc.get("method", {}).get("holiday_factor")
        if fac is not None:
            evidence.append(ev("holiday_vs_usual", round(fac - 1, 4), "pct"))
        out.append({"kind": "holiday_ahead", "priority": 2, "action": "schedule" if kind == "staff" else "promotion",
                    "params": {"holiday": code, "date": d.isoformat()}, "evidence": evidence})
        break

    out.sort(key=lambda r: r["priority"])
    return out


def month_insights(mo: dict) -> list[dict]:
    """Выводы по выходным и праздникам выбранного месяца: по прошедшим дням месяца, иначе — по общему профилю истории."""
    out: list[dict] = []
    g, prof = mo["groups"], mo["history_profile"]

    def pick(k: str) -> tuple[float | None, str]:
        if g[k]["days"] >= 3 and g[k]["bookings_avg"] is not None:
            return g[k]["bookings_avg"], "month"
        p = prof.get(k) or {}
        return (p.get("bookings_avg"), "history") if p.get("days", 0) >= 3 else (None, "none")

    wd, src_wd = pick("weekday")
    we, src_we = pick("weekend")
    if wd and we is not None:
        ratio = pct(we, wd)
        evidence = [ev("weekend_avg", we, "num"), ev("weekday_avg", wd, "num"), ev("difference", ratio, "pct"), ev("source", src_we, "text")]
        if src_we == "month" and g["weekend"]["load_avg"] is not None and g["weekday"]["load_avg"] is not None:
            evidence += [ev("weekend_load", g["weekend"]["load_avg"], "pct"), ev("weekday_load", g["weekday"]["load_avg"], "pct")]
        # в месяце с прошедшими днями решает и загрузка: в выходные часто работает меньше мастеров
        load_ratio = None
        if src_we == "month" and g["weekend"]["load_avg"] and g["weekday"]["load_avg"]:
            load_ratio = pct(g["weekend"]["load_avg"], g["weekday"]["load_avg"])
        if load_ratio is not None and abs(load_ratio) > abs(ratio or 0):
            ratio = load_ratio
        if ratio is not None and ratio >= 0.2:
            out.append({"kind": "weekend_peak", "priority": 1, "action": "schedule", "params": {}, "evidence": evidence})
        elif ratio is not None and ratio <= -0.2:
            out.append({"kind": "weekend_low", "priority": 1, "action": "promotion", "params": {}, "evidence": evidence})
        else:
            out.append({"kind": "weekend_even", "priority": 3, "action": None, "params": {}, "evidence": evidence})
    pre, _ = pick("pre_holiday")
    if pre is not None and wd and pre >= wd * 1.15:
        out.append({"kind": "pre_holiday_peak", "priority": 1, "action": "schedule", "params": {},
                    "evidence": [ev("pre_holiday_avg", pre, "num"), ev("weekday_avg", wd, "num"), ev("difference", pct(pre, wd), "pct")]})
    hol, _ = pick("holiday")
    by_date = {d["date"]: d for d in mo["days"]}
    for h in mo["holidays"]:
        evidence = [ev("date", h["date"], "date")]
        day = by_date.get(h["date"])
        value, src = (day["bookings"], "day") if day and day["past"] else (hol, "history")
        if value is not None and wd:
            evidence += [ev("holiday_bookings", value, "num"), ev("weekday_avg", wd, "num"), ev("difference", pct(value, wd), "pct"), ev("source", src, "text")]
            k = "holiday_low" if value < wd * 0.8 else "holiday_busy" if value > wd * 1.2 else "holiday_normal"
        else:
            k = "holiday_no_history"
        out.append({"kind": k, "priority": 2, "action": "promotion" if k == "holiday_low" else "schedule",
                    "params": {"holiday": h["code"], "date": h["date"]}, "evidence": evidence})
    return out
