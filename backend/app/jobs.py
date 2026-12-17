"""
Фоновые задачи (раз в JOBS_INTERVAL секунд, см. main.lifespan):

1. Напоминания о визите за 24 часа и за 2 часа. Клиенту с аккаунтом — уведомление (на сайте, в приложении и push),
   гостю без аккаунта — SMS через app/sms.py. Каждое напоминание отправляется один раз (таблица reminder_marks).
   Если запись сделана меньше чем за сутки (или за 2 часа) до визита, соответствующее напоминание не нужно —
   клиент только что получил подтверждение.
2. Push: новые уведомления уходят на устройства пользователя через Expo Push Service. Токены, которые Expo
   считает недействительными (приложение удалено), удаляются. Пользователь может выключить push в профиле.
"""
from __future__ import annotations

import json
import logging
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import config, models, notify, sms
from .catalog import Catalog
from .push_text import render
from .timeutil import now_local, to_iso

log = logging.getLogger("genesis.jobs")

REMINDERS = (("24h", 24), ("2h", 2))
PUSH_WINDOW = timedelta(hours=24)  # старые непрочитанные не досылаем
BATCH = 100

Sender = Callable[[list[dict]], list[dict]]


def expo_send(messages: list[dict]) -> list[dict]:
    """POST в Expo Push Service; возвращает тикеты в том же порядке, что сообщения."""
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if config.EXPO_ACCESS_TOKEN:
        headers["Authorization"] = f"Bearer {config.EXPO_ACCESS_TOKEN}"
    req = urllib.request.Request(config.EXPO_PUSH_URL, data=json.dumps(messages).encode(), headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=15) as r:  # noqa: S310 — адрес из настроек
        return json.loads(r.read()).get("data", [])


# ---------------------------------------------------------------- напоминания


def send_reminders(session: Session, now: datetime | None = None) -> dict:
    now = now or now_local()
    cat = Catalog(session)
    sent = {"24h": 0, "2h": 0, "sms": 0}
    horizon = now + timedelta(hours=24)
    rows = session.scalars(
        select(models.Booking).where(models.Booking.status == "confirmed", models.Booking.starts_at > now, models.Booking.starts_at <= horizon)
    ).all()
    if not rows:
        return sent
    marks = {(m.booking_id, m.kind) for m in session.scalars(select(models.ReminderMark).where(models.ReminderMark.booking_id.in_([b.id for b in rows])))}
    for b in rows:
        left = b.starts_at - now
        for kind, hours in REMINDERS:
            if (b.id, kind) in marks:
                continue
            if left > timedelta(hours=hours):
                continue
            if kind == "24h" and left <= timedelta(hours=2):
                continue  # поздно для «завтра» — сработает напоминание за 2 часа
            if b.starts_at - b.created_at < timedelta(hours=hours):
                continue  # записались недавно — напоминание лишнее
            users = notify.client_of(session, b)
            svc = cat.services.get(b.service_id)
            master = cat.masters.get(b.master_id)
            data = notify.booking_data(b, svc.name if svc else {}, master.name if master else "", hours=hours)
            when = b.starts_at.strftime("%d.%m в %H:%M")
            title = "Завтра визит" if hours == 24 else "Через 2 часа визит"
            body = f"{(svc.name or {}).get('ru', '') if svc else ''} — {when}"
            if users:
                notify.send(session, users, "reminder", title, body, data)
            else:
                place = cat.salons[b.salon_id].name if b.salon_id and b.salon_id in cat.salons else master.name if master else "Genesis"
                sms.send(b.phone, f"Genesis: {title.lower()} — {body}, {place}. Отменить или перенести: в SMS-ссылке записи.")
                sent["sms"] += 1
            session.add(models.ReminderMark(booking_id=b.id, kind=kind, sent_at=now))
            sent[kind] += 1
    return sent


# ---------------------------------------------------------------- push


def send_push(session: Session, sender: Sender = expo_send, now: datetime | None = None) -> dict:
    now = now or now_local()
    pending = session.scalars(
        select(models.Notification).where(models.Notification.pushed.is_(False), models.Notification.created_at >= now - PUSH_WINDOW)
    ).all()
    out = {"notifications": len(pending), "messages": 0, "errors": 0, "removed_tokens": 0}
    if not pending:
        return out
    user_ids = {n.user_id for n in pending}
    users = {u.id: u for u in session.scalars(select(models.User).where(models.User.id.in_(user_ids)))}
    tokens: dict[str, list[models.DeviceToken]] = defaultdict(list)
    for t in session.scalars(select(models.DeviceToken).where(models.DeviceToken.user_id.in_(user_ids))):
        tokens[t.user_id].append(t)

    messages: list[tuple[dict, models.DeviceToken]] = []
    for n in pending:
        u = users.get(n.user_id)
        n.pushed = True  # без устройств или с выключенным push — отмечаем, чтобы не перебирать снова
        if not u or (u.notify or {}).get("push", True) is False:
            continue
        for t in tokens.get(n.user_id, []):
            title, body = render(n.kind, n.data or {}, t.lang, (n.title, n.body))
            messages.append(({"to": t.token, "title": title, "body": body, "sound": "default",
                              "data": {**(n.data or {}), "kind": n.kind, "notification_id": n.id}}, t))

    failed_ids: set[str] = set()
    for i in range(0, len(messages), BATCH):
        chunk = messages[i : i + BATCH]
        try:
            tickets = sender([m for m, _ in chunk])
        except Exception as e:  # сеть или Expo недоступны — повторим в следующий раз
            log.warning("push failed: %s", e)
            out["errors"] += len(chunk)
            failed_ids.update(m["data"]["notification_id"] for m, _ in chunk)
            continue
        for (m, t), ticket in zip(chunk, tickets):
            if ticket.get("status") == "ok":
                out["messages"] += 1
                continue
            out["errors"] += 1
            if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                session.delete(t)
                out["removed_tokens"] += 1
    if failed_ids:
        for n in pending:
            if n.id in failed_ids:
                n.pushed = False
    return out


def run_once(session: Session, sender: Sender = expo_send) -> dict:
    result = {"reminders": send_reminders(session)}
    if config.PUSH_ENABLED:
        result["push"] = send_push(session, sender)
    session.commit()
    result["at"] = to_iso(now_local())
    return result


def run_in_new_session() -> dict:
    from .database import SessionLocal

    with SessionLocal() as s:
        try:
            return run_once(s)
        except Exception:
            log.exception("jobs failed")
            s.rollback()
            return {}
