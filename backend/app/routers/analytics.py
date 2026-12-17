"""
Аналитика: финансы, клиенты, мастера, выходные и праздники месяца, прогноз и рекомендации.
Владелец салона видит салон, частный мастер — себя, мастер салона — только свои записи,
администратор платформы (?scope=platform) — все салоны и мастеров (можно сузить городом).
"""
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import analytics as an
from .. import models
from ..auth import Workspace, current_user, workspace_of
from ..catalog import Catalog
from ..database import get_session
from ..errors import fail
from ..timeutil import today
from .business import _ws_bookings

router = APIRouter(prefix="/analytics", tags=["Аналитика"])
SessionDep = Annotated[Session, Depends(get_session)]


class Scope:
    def __init__(self, ws: Workspace, city: str | None):
        self.ws, self.city = ws, city


def scope_dep(
    user: Annotated[models.User, Depends(current_user)],
    scope: Annotated[Literal["workspace", "platform"], Query(description="platform — вся платформа (только администратор)")] = "workspace",
    city: Annotated[str | None, Query(description="для scope=platform: almaty | astana")] = None,
) -> Scope:
    if scope == "platform":
        if not user.is_admin:
            raise fail(403, "Только для администратора платформы")
        return Scope(Workspace("platform"), city)
    ws = workspace_of(user)
    if ws is None:
        raise fail(403, "Аналитика доступна в кабинете салона или мастера")
    return Scope(ws, None)


ScopeDep = Annotated[Scope, Depends(scope_dep)]


def _masters(cat: Catalog, sc: Scope) -> list[models.Master]:
    ws = sc.ws
    if ws.kind == "salon":
        return cat.salon_masters(ws.salon_id)
    if ws.kind == "platform":
        return [m for m in cat.masters.values() if not sc.city or m.city == sc.city]
    return [cat.masters[ws.master_id]] if ws.master_id in cat.masters else []


def _rows(session: Session, cat: Catalog, sc: Scope, a: date | None = None, b: date | None = None) -> list[models.Booking]:
    rows = _ws_bookings(session, sc.ws, a, b)
    if sc.ws.kind == "platform" and sc.city:
        rows = [x for x in rows if (m := cat.masters.get(x.master_id)) and m.city == sc.city]
    return rows


def _period(from_: str | None, to: str | None, default_days: int = 30) -> tuple[date, date]:
    try:
        b = date.fromisoformat(to) if to else today()
        a = date.fromisoformat(from_) if from_ else b - timedelta(days=default_days - 1)
    except ValueError:
        raise fail(422, "Даты в формате YYYY-MM-DD")
    if b < a or (b - a).days > 731:
        raise fail(422, "Период — от одного дня до двух лет")
    return a, b


def _prepay_enabled(session: Session, sc: Scope) -> bool | None:
    ws = sc.ws
    holder = session.get(models.Salon, ws.salon_id) if ws.kind == "salon" else session.get(models.Master, ws.master_id) if ws.kind == "private" else None
    policy = getattr(holder, "prepay_policy", None) if holder else None
    return bool(policy and policy.get("enabled")) if holder else None


From = Annotated[str | None, Query(alias="from", description="YYYY-MM-DD, по умолчанию — 30 дней назад")]
To = Annotated[str | None, Query(description="YYYY-MM-DD, по умолчанию — сегодня")]


@router.get("/finance", summary="Финансы: выручка по дням/неделям/месяцам/годам, сравнение с прошлым периодом, топ услуг, средний чек")
def finance(sc: ScopeDep, session: SessionDep, from_: From = None, to: To = None,
            group: Literal["day", "week", "month", "year"] = "day"):
    a, b = _period(from_, to)
    cat = Catalog(session)
    pa, pb = a - (b - a) - timedelta(days=1), a - timedelta(days=1)
    out = an.finance(_rows(session, cat, sc, a, b), _rows(session, cat, sc, pa, pb), cat, a, b, group)
    # прошлый период начинается раньше первой записи — сравнение неполное, об этом говорим прямо
    first = min((x.starts_at.date() for x in _rows(session, cat, sc, pa, b)), default=None)
    out["previous_partial"] = first is None or first > pa
    return out


@router.get("/clients", summary="Клиенты: новые и постоянные, частота визитов, отмены и неявки")
def clients(sc: ScopeDep, session: SessionDep, from_: From = None, to: To = None):
    a, b = _period(from_, to)
    cat = Catalog(session)
    return an.clients(_rows(session, cat, sc), a, b)


@router.get("/masters", summary="Мастера: загрузка, выручка, загруженные дни, свободные часы, эффективность")
def masters(sc: ScopeDep, session: SessionDep, from_: From = None, to: To = None):
    a, b = _period(from_, to)
    cat = Catalog(session)
    ms = _masters(cat, sc)
    return an.masters(_rows(session, cat, sc, a, b), an.Capacity.load(session, cat, ms, a, b), a, b)


def _history(session: Session, cat: Catalog, sc: Scope) -> list[models.Booking]:
    return _rows(session, cat, sc, today() - timedelta(days=an.HISTORY_WINDOW + 1), today() + timedelta(days=62))


@router.get("/month", summary="Месяц: будни, выходные, предпраздничные и праздничные дни (праздники РК) и выводы")
def month(sc: ScopeDep, session: SessionDep, month: Annotated[str | None, Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")] = None):
    ym = month or today().strftime("%Y-%m")
    a, b = an.month_bounds(ym)
    if (b - today()).days > 400 or (today() - a).days > 800:
        raise fail(422, "Месяц — в пределах двух лет назад и года вперёд")
    cat = Catalog(session)
    ms = _masters(cat, sc)
    history = _history(session, cat, sc)
    cap = an.Capacity.load(session, cat, ms, min(a, today() - timedelta(days=an.HISTORY_WINDOW)), max(b, today() + timedelta(days=62)))
    fc = an.forecast(history, cap, cat)
    daily: dict[date, float] = {}
    if fc["sufficient"]:
        model = an.fit(history)
        for d in an.days(max(a, today() + timedelta(days=1)), b):
            daily[d] = 0.0 if cap.day(d) == 0 else an.predict_day(model, d)
    mo = an.month(_rows(session, cat, sc, a, b), history, cap, ym, daily)
    mo["insights"] = an.month_insights(mo)
    # итог месяца с прогнозом: прошедшие дни — факт, будущие — max(уже записано, прогноз)
    mo["forecast_bookings"] = round(sum(
        d["bookings"] if d["past"] else max(d["bookings"], d["forecast"] or 0) for d in mo["days"]
    )) if fc["sufficient"] else None
    return mo


@router.get("/forecast", summary="Прогноз: записи на неделю, загрузка мастеров на месяц, выручка следующего месяца, слабые дни, популярные услуги")
def forecast(sc: ScopeDep, session: SessionDep):
    cat = Catalog(session)
    ms = _masters(cat, sc)
    history = _history(session, cat, sc)
    cap = an.Capacity.load(session, cat, ms, today() - timedelta(days=an.HISTORY_WINDOW + 1), today() + timedelta(days=62))
    fc = an.forecast(history, cap, cat)
    fc.pop("daily", None)
    return fc


@router.get("/recommendations", summary="Рекомендации с цифрами, на которых они основаны")
def recommendations(sc: ScopeDep, session: SessionDep):
    cat = Catalog(session)
    ms_list = _masters(cat, sc)
    a, b = today() - timedelta(days=29), today()
    history = _history(session, cat, sc)
    cap = an.Capacity.load(session, cat, ms_list, today() - timedelta(days=an.HISTORY_WINDOW + 1), today() + timedelta(days=62))
    fc = an.forecast(history, cap, cat)
    ms = an.masters(_rows(session, cat, sc, a, b), cap, a, b)
    cl = an.clients(_rows(session, cat, sc), a, b)
    pa, pb = a - timedelta(days=30), a - timedelta(days=1)
    fin = an.finance(_rows(session, cat, sc, a, b), _rows(session, cat, sc, pa, pb), cat, a, b, "day")
    return {"items": an.recommendations(fc, ms, cl, fin, _prepay_enabled(session, sc), sc.ws.kind),
            "generated_for": {"from": a.isoformat(), "to": b.isoformat()}}
