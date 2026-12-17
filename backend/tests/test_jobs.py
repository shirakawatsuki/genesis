"""Напоминания за 24 ч и 2 ч (один раз), SMS гостю, push через Expo с удалением недействительных токенов."""
from datetime import datetime, timedelta

from app import jobs, timeutil
from app.database import get_session
from app.main import app

from sqlalchemy import select

from app import models

from .test_my_bookings import CLIENT, STAFF, pw, staff_master, staff_slot


def session():
    return next(app.dependency_overrides[get_session]())


def book_tomorrow(client, headers=None, phone="+7 701 555 01 01"):
    mid = staff_master(client, pw(client, STAFF))["id"]
    svc, slot = staff_slot(client, mid, "2026-10-22")
    r = client.post("/bookings", headers=headers or {}, json={"service_id": svc["id"], "master_id": slot["master_id"], "starts_at": slot["starts_at"],
                                                              "client_name": "Аружан", "phone": phone, "prepay": False})
    assert r.status_code == 201, r.text
    return r.json()


def marks(booking_id):
    return {m.kind for m in session().scalars(select(models.ReminderMark).where(models.ReminderMark.booking_id == booking_id))}


def reminders(client, h):
    return [n for n in client.get("/notifications", headers=h).json()["items"] if n["kind"] == "reminder"]


def test_reminders_24h_then_2h_once(client):
    me = pw(client, CLIENT)
    b = book_tomorrow(client, me)
    starts = datetime.fromisoformat(b["starts_at"]).replace(tzinfo=None)
    s = session()
    # ещё больше суток — для этой записи ничего
    jobs.send_reminders(s, timeutil.now_local())
    s.commit()
    assert marks(b["id"]) == set()
    # за 23 часа — напоминание «завтра», повторно не отправляется
    at = starts - timedelta(hours=23)
    jobs.send_reminders(s, at)
    s.commit()
    assert marks(b["id"]) == {"24h"}
    assert jobs.send_reminders(s, at)["24h"] == 0
    r = reminders(client, me)
    assert len(r) == 1 and r[0]["data"]["hours"] == 24 and r[0]["data"]["booking_id"] == b["id"]
    # за 1,5 часа — напоминание «через 2 часа»
    jobs.send_reminders(s, starts - timedelta(minutes=90))
    s.commit()
    assert marks(b["id"]) == {"24h", "2h"}
    assert sorted(n["data"]["hours"] for n in reminders(client, me)) == [2, 24]


def test_guest_gets_sms_and_late_booking_skips_24h(client, caplog):
    b = book_tomorrow(client, phone="+7 705 123 45 67")
    starts = datetime.fromisoformat(b["starts_at"]).replace(tzinfo=None)
    s = session()
    at = starts - timedelta(hours=20)
    with caplog.at_level("INFO", logger="genesis.sms"):
        res = jobs.send_reminders(s, at)
    s.commit()
    assert res["sms"] >= 1 and "+77051234567" in caplog.text and marks(b["id"]) == {"24h"}


def test_push_sends_localized_and_drops_dead_tokens(client):
    me = pw(client, CLIENT)
    assert client.post("/notifications/devices", headers=me, json={"token": "ExponentPushToken[aaaaaaaaaa]", "platform": "ios", "lang": "kk"}).status_code == 204
    assert client.post("/notifications/devices", headers=me, json={"token": "ExponentPushToken[deaddeadde]", "platform": "android"}).status_code == 204
    b = book_tomorrow(client, me)
    # мастер отменяет запись — клиенту уходит уведомление, оно и отправляется push-ем
    staff = pw(client, STAFF)
    assert client.post(f"/bookings/{b['id']}/cancel", headers=staff, json={"reason": "Мастер заболел"}).status_code == 200
    sent: list[dict] = []

    def fake(messages):
        sent.extend(messages)
        return [{"status": "ok"} if "aaaa" in m["to"] else {"status": "error", "details": {"error": "DeviceNotRegistered"}} for m in messages]

    s = session()
    res = jobs.send_push(s, fake, timeutil.now_local())
    s.commit()
    assert res["messages"] >= 1 and res["removed_tokens"] >= 1
    kk = next(m for m in sent if "aaaa" in m["to"] and m["data"]["kind"] == "booking_cancelled")
    assert kk["title"] == "Жазба тоқтатылды" and "Мастер заболел" in kk["body"]
    # повторно не отправляется, мёртвый токен удалён
    assert jobs.send_push(s, fake, timeutil.now_local())["messages"] == 0
    assert session().get(models.DeviceToken, "ExponentPushToken[deaddeadde]") is None


def test_push_off_in_profile_and_network_error_retries(client):
    me = pw(client, CLIENT)
    client.post("/notifications/devices", headers=me, json={"token": "ExponentPushToken[bbbbbbbbbb]", "platform": "ios"})
    b = book_tomorrow(client, me)
    staff = pw(client, STAFF)
    assert client.post(f"/bookings/{b['id']}/cancel", headers=staff, json={"reason": ""}).status_code == 200

    def broken(_):
        raise OSError("network")

    s = session()
    assert jobs.send_push(s, broken, timeutil.now_local())["errors"] >= 1
    s.commit()
    # уведомление осталось неотправленным — повтор пройдёт
    assert jobs.send_push(s, lambda m: [{"status": "ok"}] * len(m), timeutil.now_local())["messages"] >= 1
    s.commit()
    # push выключен в профиле — сообщений нет
    assert client.patch("/auth/me", headers=me, json={"notify": {"push": False}}).json()["notify"]["push"] is False
    assert client.post(f"/bookings/{book_tomorrow(client, me)['id']}/cancel", headers=staff, json={"reason": ""}).status_code == 200
    s = session()  # каждый запуск задач — новая сессия
    assert jobs.send_push(s, lambda m: [{"status": "ok"}] * len(m), timeutil.now_local())["messages"] == 0


def test_admin_can_run_jobs(client):
    assert client.post("/notifications/jobs/run", headers=pw(client, CLIENT)).status_code == 403
    r = client.post("/notifications/jobs/run", headers=pw(client, "+77010000001"))
    assert r.status_code == 200 and "reminders" in r.json()
