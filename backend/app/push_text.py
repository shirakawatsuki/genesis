"""
Тексты push-уведомлений на языке устройства (ru / kk / en). На сайте и в приложении текст строится
из kind и data на клиенте; push показывает система телефона, поэтому текст собирается здесь.
"""
from datetime import datetime

from .timeutil import parse_iso

T = {
    "booking_new": {"ru": ("Новая запись", "{client} — {service}, {when}"), "kk": ("Жаңа жазба", "{client} — {service}, {when}"), "en": ("New booking", "{client} — {service}, {when}")},
    "booking_pending": {"ru": ("Запись ждёт подтверждения", "{client} — {service}, {when}"), "kk": ("Жазба растауды күтуде", "{client} — {service}, {when}"), "en": ("Booking awaits confirmation", "{client} — {service}, {when}")},
    "booking_confirmed": {"ru": ("Запись подтверждена", "{service}, {when} — ждём вас"), "kk": ("Жазба расталды", "{service}, {when} — сізді күтеміз"), "en": ("Booking confirmed", "{service}, {when} — see you"), },
    "booking_cancelled": {"ru": ("Запись отменена", "{service}, {when}{reason}"), "kk": ("Жазба тоқтатылды", "{service}, {when}{reason}"), "en": ("Booking cancelled", "{service}, {when}{reason}")},
    "booking_moved": {"ru": ("Запись перенесена", "{service}: новое время {when}{reason}"), "kk": ("Жазба ауыстырылды", "{service}: жаңа уақыт {when}{reason}"), "en": ("Booking moved", "{service}: new time {when}{reason}")},
    "reminder_24h": {"ru": ("Завтра визит", "{service} у {master}, {when}"), "kk": ("Ертең келу", "{service}, шебер {master}, {when}"), "en": ("Visit tomorrow", "{service} with {master}, {when}")},
    "reminder_2h": {"ru": ("Через 2 часа визит", "{service} у {master}, {when}"), "kk": ("2 сағаттан кейін келу", "{service}, шебер {master}, {when}"), "en": ("Visit in 2 hours", "{service} with {master}, {when}")},
    "promotion": {"ru": ("Акция: {title}", "{owner}: {discount} до {ends}"), "kk": ("Акция: {title}", "{owner}: {discount}, {ends} дейін"), "en": ("Promotion: {title}", "{owner}: {discount} until {ends}")},
    "schedule": {"ru": ("Изменено расписание", "Владелец салона изменил ваш график"), "kk": ("Кесте өзгерді", "Салон иесі кестеңізді өзгертті"), "en": ("Schedule changed", "The salon owner changed your schedule")},
}


def _when(iso: str | None) -> str:
    if not iso:
        return ""
    dt: datetime = parse_iso(iso)
    return dt.strftime("%d.%m %H:%M")


def render(kind: str, data: dict, lang: str, fallback: tuple[str, str]) -> tuple[str, str]:
    lang = lang if lang in ("ru", "kk", "en") else "ru"
    key = f"reminder_{data.get('hours', 24)}h" if kind == "reminder" else kind
    tpl = T.get(key, {}).get(lang)
    if not tpl:
        return fallback
    service = data.get("service") or {}
    name = service.get(lang) or service.get("ru") or "" if isinstance(service, dict) else str(service)
    reason = data.get("reason") or ""
    disc = f"−{data['discount_pct']}%" if data.get("discount_pct") else f"−{data.get('discount_fixed') or 0} ₸"
    ends = data.get("ends_on") or ""
    vars_ = {
        "client": data.get("client", ""), "service": name, "master": data.get("master", ""), "when": _when(data.get("starts_at")),
        "reason": f". {reason}" if reason else "", "title": data.get("title", ""), "owner": data.get("owner", ""),
        "discount": disc, "ends": f"{ends[8:10]}.{ends[5:7]}" if len(ends) == 10 else ends,
    }
    try:
        return tpl[0].format(**vars_), tpl[1].format(**vars_)
    except (KeyError, IndexError):
        return fallback
