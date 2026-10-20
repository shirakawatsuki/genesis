"""
Время Алматы: UTC+5 круглый год. Внутри — «настенные» datetime без часового пояса,
дата — "YYYY-MM-DD", время дня — минуты от полуночи. В API — ISO с "+05:00".
"""
from datetime import date, datetime, timedelta, timezone

ALMATY = timezone(timedelta(hours=5))
TZ_SUFFIX = "+05:00"

# для тестов: фиксированное «сейчас»
_frozen: datetime | None = None


def freeze(dt: datetime | None) -> None:
    global _frozen
    _frozen = dt


def now_local() -> datetime:
    if _frozen is not None:
        return _frozen
    return datetime.now(ALMATY).replace(tzinfo=None, microsecond=0)


def today() -> date:
    return now_local().date()


def to_iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S") + TZ_SUFFIX


def parse_iso(value: str) -> datetime:
    """ISO с любым смещением → настенное время Алматы; без смещения считается временем Алматы."""
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is not None:
        dt = dt.astimezone(ALMATY).replace(tzinfo=None)
    return dt.replace(microsecond=0)


def hhmm_to_min(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def at_minutes(d: date, minutes: int) -> datetime:
    return datetime(d.year, d.month, d.day) + timedelta(minutes=minutes)


def minutes_of(dt: datetime) -> int:
    return dt.hour * 60 + dt.minute


def weekday(d: date) -> int:
    """1 = понедельник … 7 = воскресенье"""
    return d.isoweekday()
