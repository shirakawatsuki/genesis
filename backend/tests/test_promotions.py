"""Акции: создание владельцем, применение при записи, атомарный лимит, возврат при отмене, статистика, админ."""
from .conftest import OWNER_PHONE, login
from .test_my_bookings import CLIENT, pw, staff_slot

SALON = "a0000000-0000-4000-8000-000000000002"
ADMIN = "+77010000001"


def make(client, h, **kw):
    body = {"title": "Неделя бровей", "discount_pct": 20, "starts_on": "2026-10-21", "ends_on": "2026-10-31", **kw}
    return client.post("/business/promotions", headers=h, json=body)


def book(client, svc, slot, promotion_id=None, phone="+7 707 111 22 33"):
    return client.post("/bookings", json={"service_id": svc["id"], "master_id": slot["master_id"], "starts_at": slot["starts_at"],
                                          "client_name": "Тест", "phone": phone, "prepay": False, "promotion_id": promotion_id})


def test_create_apply_limit_release_and_stats(client):
    owner = login(client, OWNER_PHONE)
    mid = client.get("/business/me", headers=owner).json()["masters"][0]["id"]
    svc, slot = staff_slot(client, mid)
    r = make(client, owner, service_ids=[svc["id"]], max_uses=1)
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["state"] == "running" and p["owner"]["kind"] == "salon" and p["notified"] >= 1
    # клиент салона получил уведомление об акции
    assert "promotion" in [n["kind"] for n in client.get("/notifications", headers=pw(client, CLIENT)).json()["items"]]
    # видна публично для услуги
    pub = client.get("/promotions", params={"service_id": svc["id"], "visit_date": slot["starts_at"][:10]}).json()["items"]
    assert [x["id"] for x in pub] == [p["id"]]

    b = book(client, svc, slot, p["id"])
    assert b.status_code == 201, b.text
    b = b.json()
    assert b["price_before"] == svc["price"] and b["discount"] == svc["price"] * 20 // 100 and b["price"] == svc["price"] - b["discount"]
    # лимит 1 исчерпан
    svc2, slot2 = staff_slot(client, mid, "2026-10-24")
    r = book(client, svc, slot2, p["id"], phone="+7 707 111 22 44")
    assert r.status_code == 409
    assert client.get("/promotions", params={"service_id": svc["id"]}).json()["items"] == []
    # отмена возвращает место
    assert client.post(f"/bookings/{b['id']}/cancel", headers={"X-Booking-Token": b["manage_token"]}).status_code == 200
    assert book(client, svc, slot2, p["id"], phone="+7 707 111 22 44").status_code == 201
    st = client.get("/business/promotions", headers=owner).json()["items"][0]["stats"]
    assert st["bookings"] == 1 and st["cancelled"] == 1 and st["discount_total"] > 0
    # удалить нельзя (есть записи) — только выключить
    assert client.delete(f"/business/promotions/{p['id']}", headers=owner).status_code == 409
    off = client.patch(f"/business/promotions/{p['id']}", headers=owner, json={"is_active": False}).json()
    assert off["state"] == "inactive"


def test_promotion_rules(client):
    owner = login(client, OWNER_PHONE)
    mid = client.get("/business/me", headers=owner).json()["masters"][0]["id"]
    svc, slot = staff_slot(client, mid)
    assert make(client, owner, discount_fixed=1000).status_code == 422  # и процент, и сумма
    assert make(client, owner, ends_on="2026-10-01", starts_on="2026-09-01").status_code == 422  # в прошлом
    assert make(client, owner, service_ids=["c0000000-0000-4000-8000-000000000999"]).status_code == 422
    # акция на другие даты не подходит к визиту
    p = make(client, owner, starts_on="2026-11-01", ends_on="2026-11-10").json()
    assert book(client, svc, slot, p["id"]).status_code == 409
    # клиент и мастер-сотрудник не создают акции
    assert make(client, pw(client, CLIENT)).status_code == 403
    assert make(client, pw(client, "+77010000003")).status_code == 403


def test_platform_promotion_by_admin(client):
    admin = login(client, ADMIN)
    r = client.post("/admin/promotions", headers=admin, json={"title": "Genesis дарит", "discount_fixed": 1000, "starts_on": "2026-10-21", "ends_on": "2026-10-25", "notify_clients": False})
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["owner"]["kind"] == "platform"
    owner = login(client, OWNER_PHONE)
    assert client.post("/admin/promotions", headers=owner, json={"title": "x" * 5, "discount_pct": 5, "starts_on": "2026-10-21", "ends_on": "2026-10-25"}).status_code == 403
    mid = client.get("/business/me", headers=owner).json()["masters"][0]["id"]
    svc, slot = staff_slot(client, mid)
    b = book(client, svc, slot, p["id"]).json()
    assert b["discount"] == min(1000, svc["price"])
    assert client.get("/admin/promotions", headers=admin).json()["items"][0]["stats"]["bookings"] == 1


def test_weekday_promotion(client):
    owner = login(client, OWNER_PHONE)
    mid = client.get("/business/me", headers=owner).json()["masters"][0]["id"]
    svc, slot = staff_slot(client, mid)  # 2026-10-23 — пятница
    p = make(client, owner, weekdays=[2]).json()
    assert p["weekdays"] == [2]
    assert client.get("/promotions", params={"service_id": svc["id"], "visit_date": "2026-10-23"}).json()["items"] == []
    assert len(client.get("/promotions", params={"service_id": svc["id"], "visit_date": "2026-10-27"}).json()["items"]) == 1
    assert book(client, svc, slot, p["id"]).status_code == 409
    assert make(client, owner, weekdays=[8]).status_code == 422
