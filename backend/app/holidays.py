"""
Праздники Казахстана (выходные дни по Трудовому кодексу РК) — для анализа спроса по праздникам и выходным.
Курбан айт плавающий: дата на каждый год задаётся отдельно (решение правительства).
"""
from datetime import date, timedelta

# (месяц, день) → код праздника; названия на трёх языках — на сайте (holiday.<code>)
FIXED: dict[tuple[int, int], str] = {
    (1, 1): "new_year",
    (1, 2): "new_year",
    (1, 7): "christmas",
    (3, 8): "womens_day",
    (3, 21): "nauryz",
    (3, 22): "nauryz",
    (3, 23): "nauryz",
    (5, 1): "unity_day",
    (5, 7): "defender_day",
    (5, 9): "victory_day",
    (7, 6): "capital_day",
    (8, 30): "constitution_day",
    (10, 25): "republic_day",
    (12, 16): "independence_day",
}
KURBAN_AIT = {2025: date(2025, 6, 6), 2026: date(2026, 5, 27), 2027: date(2027, 5, 16), 2028: date(2028, 5, 5)}

# перед этими праздниками салоны обычно загружены: подарки, корпоративы, «к празднику»
PRE_HOLIDAY_DAYS = {"new_year": 7, "womens_day": 3, "nauryz": 2, "independence_day": 1}


def holiday(d: date) -> str | None:
    if KURBAN_AIT.get(d.year) == d:
        return "kurban_ait"
    return FIXED.get((d.month, d.day))


def pre_holiday(d: date) -> str | None:
    """Канун праздника (несколько дней до него, сам праздник не входит)."""
    if holiday(d):
        return None
    for code, days in PRE_HOLIDAY_DAYS.items():
        for i in range(1, days + 1):
            nxt = d + timedelta(days=i)
            if holiday(nxt) == code and not holiday(nxt - timedelta(days=1)) == code:
                return code
    return None


def day_kind(d: date) -> str:
    """holiday | pre_holiday | weekend | weekday"""
    if holiday(d):
        return "holiday"
    if pre_holiday(d):
        return "pre_holiday"
    return "weekend" if d.isoweekday() >= 6 else "weekday"


def upcoming(start: date, days: int) -> list[tuple[date, str]]:
    out, seen = [], set()
    for i in range(days):
        d = start + timedelta(days=i)
        code = holiday(d)
        if code and code not in seen:
            seen.add(code)
            out.append((d, code))
    return out
