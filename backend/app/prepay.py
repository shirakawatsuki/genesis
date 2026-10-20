"""Предоплата: сумма по правилу салона / частного мастера (как в src/lib/prepay.ts)."""

# тату и пирсинг: депозит обязателен, даже если салон выключил предоплату
REFERENCE_DEPOSIT = {"enabled": True, "mode": "percent", "amount": 0, "percent": 20}
MIN_REFERENCE_DEPOSIT = 2000

# отмена раньше чем за 24 ч — предоплата возвращается, позже или неявка — остаётся у мастера
FREE_CANCEL_HOURS = 24
# бесплатных переносов на одну запись
FREE_RESCHEDULES = 1


def price_total(price: int, price_unit: str, duration_min: int) -> int:
    """Итоговая цена: для услуг «за час» — цена × часы."""
    return price * round(duration_min / 60) if price_unit == "hour" else price


def prepay_amount(policy: dict | None, total: int, needs_reference: bool = False) -> int:
    p = policy if policy and policy.get("enabled") else (REFERENCE_DEPOSIT if needs_reference else None)
    if not p or total <= 0:
        return 0
    if p["mode"] == "fixed":
        v = p["amount"]
    else:
        # округление до 100 ₸ — как Math.round в JS (половина вверх)
        v = int(total * p["percent"] / 100 / 100 + 0.5) * 100
    if needs_reference:
        v = max(v, MIN_REFERENCE_DEPOSIT)
    return max(0, min(v, total))
