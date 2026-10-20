from concurrent.futures import ThreadPoolExecutor

from app import timeutil
from tests.conftest import NOW, OWNER_PHONE, login

SAYA = "a0000000-0000-4000-8000-000000000002"


def free_slot(client, salon=SAYA, date="2026-10-23", category=None, pick=0):
    """Первая услуга салона (или услуга категории) и свободное окно на дату."""
    services = client.get("/services", params={"salon_id": salon}).json()["items"]
    svc = next(s for s in services if not category or s["category"] == category)
    slots = client.get("/slots", params={"service_id": svc["id"], "date": date}).json()["slots"]
    assert slots, "в тестовых данных должно быть свободное окно"
    return svc, slots[pick]


def tok(b):
    """Гость управляет записью по секрету из ответа POST /bookings."""
    return {"X-Booking-Token": b["manage_token"]}


def book(client, svc, slot, **extra):
    body = {"service_id": svc["id"], "master_id": slot["master_id"], "starts_at": slot["starts_at"], "client_name": "Тест Клиент", "phone": "+7 777 123 45 67", "prepay": True, "payment_method": "kaspi_qr"}
    return client.post("/bookings", json={**body, **extra})


def test_create_booking_with_prepay(client):
    svc, slot = free_slot(client)
    r = book(client, svc, slot)
    assert r.status_code == 201, r.text
    b = r.json()
    assert b["status"] == "confirmed" and b["phone"] == "+77771234567"
    assert b["payment_status"] == "paid" and b["prepaid_amount"] == svc["prepay_amount"] > 0
    assert b["service"]["id"] == svc["id"] and b["salon"]["id"] == SAYA
    # окно больше не свободно
    left = client.get("/slots", params={"service_id": svc["id"], "date": slot["starts_at"][:10]}).json()["slots"]
    assert slot["starts_at"] not in [s["starts_at"] for s in left if s["master_id"] == slot["master_id"]]


def test_pay_later_then_pay(client):
    svc, slot = free_slot(client)
    b = book(client, svc, slot, prepay=False).json()
    assert b["payment_status"] == "pending" and b["prepaid_amount"] == 0
    assert client.post(f"/bookings/{b['id']}/pay", json={"method": "card"}).status_code == 403  # без секрета
    paid = client.post(f"/bookings/{b['id']}/pay", json={"method": "card"}, headers=tok(b)).json()
    assert paid["payment_status"] == "paid" and paid["payment_method"] == "card"
    assert client.post(f"/bookings/{b['id']}/pay", json={"method": "card"}, headers=tok(b)).status_code == 409


def test_same_slot_twice_is_conflict(client):
    svc, slot = free_slot(client)
    assert book(client, svc, slot).status_code == 201
    r = book(client, svc, slot, phone="+7 701 000 00 01")
    assert r.status_code == 409 and "заняли" in r.json()["detail"]


def test_parallel_requests_book_slot_once(client):
    svc, slot = free_slot(client)
    phones = [f"+7 701 000 00 {i:02d}" for i in range(8)]
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda p: book(client, svc, slot, phone=p).status_code, phones))
    assert sorted(codes) == [201] + [409] * 7


def test_any_master(client):
    svc, slot = free_slot(client)
    r = book(client, svc, slot, master_id="any")
    assert r.status_code == 201 and r.json()["master_id"] in svc["master_ids"]


def test_time_not_on_the_grid_is_rejected(client):
    svc, slot = free_slot(client)
    odd = slot["starts_at"][:14] + "17" + slot["starts_at"][16:]
    assert book(client, svc, {**slot, "starts_at": odd}).status_code == 409


def test_validation(client):
    svc, slot = free_slot(client)
    assert book(client, svc, slot, client_name="Я").status_code == 422
    assert book(client, svc, slot, phone="+7 123").status_code == 422
    assert book(client, svc, slot, starts_at="2026-10-20T10:00:00+05:00").status_code == 422
    assert book(client, svc, slot, master_id="b0000000-0000-4000-8000-000000000999").status_code == 422
    assert book(client, svc, slot, reference_photos=["a", "b", "c", "d"]).status_code == 422


def test_other_timezone_offset_is_accepted(client):
    svc, slot = free_slot(client)
    # то же время в UTC: 14:30+05:00 == 09:30Z
    h = int(slot["starts_at"][11:13]) - 5
    utc = f"{slot['starts_at'][:11]}{h:02d}{slot['starts_at'][13:19]}Z"
    r = book(client, svc, slot, starts_at=utc)
    assert r.status_code == 201 and r.json()["starts_at"] == slot["starts_at"]


def test_tattoo_requires_age_and_deposit(client):
    tattoo = client.get("/search", params={"city": "almaty", "category": "tattoo", "kind": "salon"}).json()["items"][0]
    svc = next(s for s in client.get("/services", params={"salon_id": tattoo["id"]}).json()["items"] if s["min_age"] and s["needs_reference"] and s["prepay_amount"] > 0)
    slot = next(s for d in ("2026-10-23", "2026-10-24", "2026-10-26") for s in client.get("/slots", params={"service_id": svc["id"], "date": d}).json()["slots"])
    assert book(client, svc, slot).status_code == 422  # возраст не подтверждён
    assert book(client, svc, slot, age_confirmed=True, prepay=False).status_code == 422  # без депозита нельзя
    assert book(client, svc, slot, age_confirmed=True, reference_text="Ветка сакуры на предплечье").status_code == 201


def test_cancel_early_refunds_deposit(client):
    svc, slot = free_slot(client, date="2026-10-24")
    b = book(client, svc, slot).json()
    r = client.post(f"/bookings/{b['id']}/cancel", headers=tok(b)).json()
    assert r["deposit_refunded"] is True and r["booking"]["payment_status"] == "refunded"
    assert client.post(f"/bookings/{b['id']}/cancel", headers=tok(b)).status_code == 409
    # окно снова свободно
    assert book(client, svc, slot, phone="+7 701 000 00 02").status_code == 201


def test_cancel_late_keeps_deposit(client):
    svc, slot = free_slot(client, date="2026-10-21", pick=-1)
    b = book(client, svc, slot).json()
    r = client.post(f"/bookings/{b['id']}/cancel", headers=tok(b)).json()
    assert r["deposit_refunded"] is False and r["booking"]["payment_status"] == "kept"


def test_reschedule_once(client):
    svc, slot = free_slot(client)
    b = book(client, svc, slot).json()
    other = next(s for s in client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-24", "master_id": b["master_id"]}).json()["slots"])
    r = client.patch(f"/bookings/{b['id']}", json={"starts_at": other["starts_at"]}, headers=tok(b))
    assert r.status_code == 200 and r.json()["starts_at"] == other["starts_at"] and r.json()["reschedule_count"] == 1
    again = client.patch(f"/bookings/{b['id']}", json={"starts_at": slot["starts_at"]}, headers=tok(b))
    assert again.status_code == 409 and "перенос" in again.json()["detail"]


def test_reschedule_to_taken_time(client):
    svc, slot = free_slot(client)
    first = book(client, svc, slot).json()
    nxt = next(s for s in client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-23", "master_id": first["master_id"]}).json()["slots"])
    second = book(client, svc, nxt, phone="+7 701 000 00 03").json()
    r = client.patch(f"/bookings/{second['id']}", json={"starts_at": first["starts_at"]}, headers=tok(second))
    assert r.status_code == 409


def test_visit_marks_only_by_salon(client):
    svc, slot = free_slot(client, date="2026-10-21")
    b = book(client, svc, slot).json()
    # клиент сам себе визит не отмечает
    assert client.patch(f"/bookings/{b['id']}", json={"status": "completed"}, headers=tok(b)).status_code == 403
    owner = login(client, OWNER_PHONE)
    assert client.patch(f"/bookings/{b['id']}", json={"status": "no_show"}, headers=owner).status_code == 409  # ещё не началось
    timeutil.freeze(NOW.replace(hour=22))
    r = client.patch(f"/bookings/{b['id']}", json={"status": "no_show"}, headers=owner).json()
    assert r["status"] == "no_show" and r["payment_status"] == "kept"
    timeutil.freeze(NOW)


def test_my_bookings_after_login(client):
    svc, slot = free_slot(client)
    b = book(client, svc, slot, phone="8 (705) 111-22-33").json()
    assert client.get("/bookings").status_code == 401
    me = login(client, "+7 705 111 22 33")
    mine = client.get("/bookings", headers=me).json()
    assert mine["total"] == 1 and mine["items"][0]["id"] == b["id"]
    # вошедший клиент управляет своей записью и без секрета
    assert client.get(f"/bookings/{b['id']}", headers=me).status_code == 200
    stranger = login(client, "+7 705 999 99 99")
    assert client.get(f"/bookings/{b['id']}", headers=stranger).status_code == 403
    assert client.post(f"/bookings/{b['id']}/cancel", headers=stranger).status_code == 403
    assert client.get("/bookings/missing", headers=me).status_code == 404


def test_manage_token_is_not_stored_in_plain_text(client):
    svc, slot = free_slot(client)
    b = book(client, svc, slot).json()
    assert "manage_token_hash" not in b
    again = client.get(f"/bookings/{b['id']}", headers=tok(b)).json()
    assert "manage_token" not in again
