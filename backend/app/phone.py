"""Телефоны Казахстана: храним как "+77771234567" (та же логика, что в src/lib/phone.ts)."""
import re


def phone_digits(raw: str) -> str:
    all_digits = re.sub(r"\D", "", raw)
    if not all_digits:
        return ""
    s = raw.strip()
    national = all_digits[1:] if s.startswith("+7") else all_digits
    if not s.startswith("+") and len(national) == 11 and national[0] in "87":
        national = national[1:]
    if ")" in raw:
        return ("7" + national)[:11]
    if len(national) > 10 and national[0] in "87":
        national = national[1:]
    return ("7" + national)[:11]


def normalize_phone(raw: str) -> str:
    return "+" + phone_digits(raw)


def phone_error(raw: str) -> str | None:
    d = phone_digits(raw)
    if len(d) <= 1:
        return "required"
    if len(d) < 11:
        return "incomplete"
    if d[1] != "7":
        return "operator"
    return None
