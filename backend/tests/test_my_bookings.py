"""«Мои записи» и кабинет мастера: подтверждение, отмена и перенос мастером, закрытое время, уведомления."""
from app.seed import DEMO_PASSWORD

from .conftest import OWNER_PHONE, login
from .test_bookings import book, free_slot, tok

STAFF = "+77010000003"
CLIENT = "+77015550101"


def pw(client, phone):
    r = client.post("/auth/login", json={"login": phone, "password": DEMO_PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def staff_master(client, h):
    return client.get("/business/me", headers=h).json()["masters"][0]


def staff_slot(client, mid, date="2026-10-23"):
    services = client.get("/services", params={"salon_id": "a0000000-0000-4000-8000-000000000002"}).json()["items"]
    for svc in services:
        if mid in svc["master_ids"]:
            slots = client.get("/slots", params={"service_id": svc["id"], "date": date, "master_id": mid}).json()["slots"]
            if slots:
                return svc, slots[0]
    raise AssertionError("нет окна")


def kinds(client, h):
    return [n["kind"] for n in client.get("/notifications", headers=h).json()["items"]]


def test_booking_from_account_is_linked_and_listed(client):
    me = pw(client, CLIENT)
    svc, slot = free_slot(client)
    b = client.post("/bookings", headers=me, json={"service_id": svc["id"], "master_id": slot["master_id"], "starts_at": slot["starts_at"], "client_name": "Аружан", "phone": "+7 707 999 88 77", "prepay": True, "payment_method": "card"}).json()
    # записалась на другой номер, но из своего аккаунта — запись всё равно в «Моих записях»
    ids = [x["id"] for x in client.get("/bookings", headers=me).json()["items"]]
    assert b["id"] in ids
    assert client.post(f"/bookings/{b['id']}/cancel", headers=me, json={"reason": "Заболела"}).json()["booking"]["cancelled_by"] == "client"


def test_master_cancels_refunds_and_notifies_client(client):
    me = pw(client, CLIENT)
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    svc, slot = staff_slot(client, mid)
    b = book(client, svc, slot, phone=CLIENT).json()
    assert b["awaiting_confirmation"] is False
    assert kinds(client, staff)[0] == "booking_new"
    r = client.post(f"/bookings/{b['id']}/cancel", headers=staff, json={"reason": "Мастер заболел"})
    assert r.status_code == 200
    out = r.json()
    assert out["deposit_refunded"] is True and out["booking"]["cancelled_by"] == "master" and out["booking"]["cancel_reason"] == "Мастер заболел"
    mine = {x["id"]: x for x in client.get("/bookings", headers=me).json()["items"]}
    assert mine[b["id"]]["status"] == "cancelled"
    n = client.get("/notifications", headers=me).json()
    assert n["unread"] >= 1 and n["items"][0]["kind"] == "booking_cancelled" and n["items"][0]["data"]["reason"] == "Мастер заболел"
    assert client.post("/notifications/read", headers=me, json={}).status_code == 204
    assert client.get("/notifications", headers=me).json()["unread"] == 0


def test_master_reschedule_does_not_use_client_free_move(client):
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    svc, slot = staff_slot(client, mid)
    b = book(client, svc, slot).json()
    other = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-24", "master_id": mid}).json()["slots"][0]
    r = client.patch(f"/bookings/{b['id']}", headers=staff, json={"starts_at": other["starts_at"], "reason": "Сдвинулся график"})
    assert r.status_code == 200 and r.json()["reschedule_count"] == 0
    # клиент всё ещё может перенести сам
    back = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-23", "master_id": mid}).json()["slots"][0]
    assert client.patch(f"/bookings/{b['id']}", headers=tok(b), json={"starts_at": back["starts_at"]}).status_code == 200


def test_other_master_cannot_touch_booking(client):
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    owner = login(client, OWNER_PHONE)
    other_mid = next(m["id"] for m in client.get("/business/me", headers=owner).json()["masters"] if m["id"] != mid)
    svc, slot = staff_slot(client, other_mid)
    b = book(client, svc, slot).json()
    assert client.post(f"/bookings/{b['id']}/cancel", headers=staff).status_code == 403
    assert client.post(f"/bookings/{b['id']}/confirm", headers=staff).status_code == 403


def test_manual_confirmation(client):
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    assert client.put(f"/business/masters/{mid}/settings", headers=staff, json={"auto_confirm": False}).status_code == 200
    svc, slot = staff_slot(client, mid)
    b = book(client, svc, slot).json()
    assert b["awaiting_confirmation"] is True
    c = client.post(f"/bookings/{b['id']}/confirm", headers=staff)
    assert c.status_code == 200 and c.json()["awaiting_confirmation"] is False
    assert "booking_pending" in kinds(client, staff)
    assert client.post(f"/bookings/{b['id']}/confirm", headers=tok(b)).status_code == 401


def test_time_off_blocks_slots_and_conflicts(client):
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    svc, slot = staff_slot(client, mid, "2026-10-27")
    day = {"master_id": mid, "starts_at": "2026-10-27T00:00:00+05:00", "ends_at": "2026-10-28T00:00:00+05:00", "reason": "Выходной"}
    b = book(client, svc, slot).json()
    clash = client.post("/business/time-off", headers=staff, json=day)
    assert clash.status_code == 409
    day_rows = client.get("/business/bookings", headers=staff, params={"from": "2026-10-27", "to": "2026-10-27", "status": "confirmed"}).json()["items"]
    assert b["id"] in [x["id"] for x in day_rows]
    for x in day_rows:
        assert client.post(f"/bookings/{x['id']}/cancel", headers=staff).status_code == 200
    t = client.post("/business/time-off", headers=staff, json=day)
    assert t.status_code == 201
    assert client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-27", "master_id": mid}).json()["slots"] == []
    assert [x["id"] for x in client.get("/business/time-off", headers=staff).json()] == [t.json()["id"]]
    assert client.delete(f"/business/time-off/{t.json()['id']}", headers=staff).status_code == 204
    assert client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-27", "master_id": mid}).json()["slots"]


def test_owner_changes_staff_schedule_and_master_is_notified(client):
    owner = login(client, OWNER_PHONE)
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    sched = {"master_id": mid, "working_days": [1, 2, 3], "working_hours": {"start": "11:00", "end": "18:00"}, "break_hours": None}
    assert client.put(f"/business/masters/{mid}/schedule", headers=owner, json=sched).status_code == 200
    assert kinds(client, staff)[0] == "schedule"
    assert client.put(f"/business/masters/{mid}/settings", headers=pw(client, "+77015551031"), json={"auto_confirm": False}).status_code == 404


def test_cancelled_booking_cannot_be_restored(client):
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    svc, slot = staff_slot(client, mid)
    b = book(client, svc, slot).json()
    client.post(f"/bookings/{b['id']}/cancel", headers=staff)
    book(client, svc, slot, phone="+77071112233")  # время заняли
    assert client.patch(f"/bookings/{b['id']}", headers=staff, json={"status": "confirmed"}).status_code == 409


def test_business_filters_and_client_history(client):
    owner = login(client, OWNER_PHONE)
    rows = client.get("/business/bookings", headers=owner, params={"from": "2026-10-01", "to": "2026-10-21"}).json()["items"]
    phone = rows[0]["phone"]
    by_phone = client.get("/business/bookings", headers=owner, params={"from": "2026-10-01", "to": "2026-10-21", "q": phone[-7:]}).json()["items"]
    assert by_phone and all(x["phone"] == phone for x in by_phone)
    svc = rows[0]["service_id"]
    assert all(x["service_id"] == svc for x in client.get("/business/bookings", headers=owner, params={"from": "2026-10-01", "to": "2026-10-21", "service_id": svc}).json()["items"])
    h = client.get(f"/business/clients/{phone}", headers=owner).json()
    assert h["phone"] == phone and h["bookings"] and h["visits"] == sum(b["status"] == "completed" for b in h["bookings"])
    assert h["total_spent"] == sum(b["price"] for b in h["bookings"] if b["status"] == "completed")
    # сотрудник не видит клиентов других мастеров
    staff = pw(client, STAFF)
    mid = staff_master(client, staff)["id"]
    other = next((b for b in rows if b["master_id"] != mid and b["phone"] not in {x["phone"] for x in client.get("/business/bookings", headers=staff, params={"from": "2026-09-01", "to": "2026-11-30"}).json()["items"]}), None)
    if other:
        assert client.get(f"/business/clients/{other['phone']}", headers=staff).status_code == 404
