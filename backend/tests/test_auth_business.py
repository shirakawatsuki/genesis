from tests.conftest import OWNER_PHONE, login

SAYA = "a0000000-0000-4000-8000-000000000002"
OTHER = "a0000000-0000-4000-8000-000000000001"


def test_login_flow(client):
    r = client.post("/auth/code", json={"phone": "8 777 123 45 67"})
    assert r.status_code == 200 and r.json()["phone"] == "+77771234567"
    code = r.json()["demo_code"]
    assert len(code) == 4
    # повторно сразу — нельзя
    assert client.post("/auth/code", json={"phone": "+77771234567"}).status_code == 429
    bad = "0000" if code != "0000" else "1111"
    assert client.post("/auth/verify", json={"phone": "+77771234567", "code": bad}).status_code == 400
    ok = client.post("/auth/verify", json={"phone": "+77771234567", "code": code, "name": "Алия"}).json()
    h = {"Authorization": f"Bearer {ok['token']}"}
    me = client.get("/auth/me", headers=h).json()
    assert me["phone"] == "+77771234567" and me["role"] == "client" and me["name"] == "Алия"
    # код одноразовый
    assert client.post("/auth/verify", json={"phone": "+77771234567", "code": code}).status_code == 400
    assert client.post("/auth/logout", headers=h).status_code == 204
    assert client.get("/auth/me", headers=h).status_code == 401


def test_code_attempts_limited(client):
    code = client.post("/auth/code", json={"phone": "+77779990000"}).json()["demo_code"]
    bad = "0000" if code != "0000" else "1111"
    for _ in range(5):
        client.post("/auth/verify", json={"phone": "+77779990000", "code": bad})
    assert client.post("/auth/verify", json={"phone": "+77779990000", "code": code}).status_code == 429


def test_business_requires_owner(client):
    assert client.get("/business/me").status_code == 401
    assert client.get("/business/me", headers=login(client, "+77051234567")).status_code == 403
    me = client.get("/business/me", headers=login(client, OWNER_PHONE)).json()
    assert me["salon"]["id"] == SAYA and me["masters"]


def test_stats_and_bookings(client):
    h = login(client, OWNER_PHONE)
    st = client.get("/business/stats", params={"from": "2026-10-14", "to": "2026-10-20"}, headers=h).json()
    assert len(st["by_day"]) == 7 and st["bookings_total"] > 0 and st["revenue"] > 0
    assert st["avg_check"] == round(st["revenue"] / st["bookings_completed"])
    counts = [t["count"] for t in st["top_services"]]
    assert counts and all(c > 0 for c in counts)
    bk = client.get("/business/bookings", params={"from": "2026-10-21", "to": "2026-10-21"}, headers=h).json()
    assert all(b["salon_id"] == SAYA and b["starts_at"].startswith("2026-10-21") for b in bk["items"])
    assert client.get("/business/stats", params={"from": "2026-10-20", "to": "2026-10-01"}, headers=h).status_code == 422


def test_clients(client):
    h = login(client, OWNER_PHONE)
    items = client.get("/business/clients", headers=h).json()["items"]
    assert items and all(c["visits"] > 0 or c["next_visit_at"] for c in items)
    # «давно не был» — только без будущей записи и с последним визитом раньше 45 дней назад
    for c in items:
        if c["is_lapsed"]:
            assert c["next_visit_at"] is None and c["last_visit_at"] < "2026-09-06"


def test_service_crud(client):
    h = login(client, OWNER_PHONE)
    masters = client.get("/business/me", headers=h).json()["masters"]
    body = {"name": {"ru": "Экспресс-маникюр", "kk": "Экспресс-маникюр", "en": "Express manicure"}, "category": "nails",
            "description": {"ru": "", "kk": "", "en": ""}, "price": 4000, "duration_min": 45, "master_ids": [masters[0]["id"]]}
    assert client.post("/business/services", json={**body, "duration_min": 40}, headers=h).status_code == 422
    assert client.post("/business/services", json={**body, "master_ids": ["b0000000-0000-4000-8000-000000000001"]}, headers=h).status_code == 422
    svc = client.post("/business/services", json=body, headers=h).json()
    assert svc["salon_id"] == SAYA and svc["prepay_amount"] == 2000  # правило салона: фиксированно 2 000 ₸
    # новая услуга сразу видна на сайте и в окнах
    assert any(s["id"] == svc["id"] for s in client.get("/services", params={"salon_id": SAYA}).json()["items"])
    off = client.patch(f"/business/services/{svc['id']}", json={"is_active": False, "price": 4500}, headers=h).json()
    assert off["is_active"] is False and off["price"] == 4500
    assert not any(s["id"] == svc["id"] for s in client.get("/services", params={"salon_id": SAYA}).json()["items"])
    other = client.get("/services", params={"salon_id": OTHER}).json()["items"][0]
    assert client.patch(f"/business/services/{other['id']}", json={"price": 1}, headers=h).status_code == 404


def test_schedule_changes_slots(client):
    h = login(client, OWNER_PHONE)
    svc = client.get("/services", params={"salon_id": SAYA}).json()["items"][0]
    mid = svc["master_ids"][0]
    before = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-23", "master_id": mid}).json()
    body = {"master_id": mid, "working_days": [1, 2, 3, 4], "working_hours": {"start": "10:00", "end": "18:00"}, "break_hours": None}
    assert client.put(f"/business/masters/{mid}/schedule", json=body, headers=h).status_code == 200
    after = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-23", "master_id": mid}).json()  # пятница — теперь выходной
    assert before["is_working"] and not after["is_working"]
    bad = {**body, "working_hours": {"start": "18:00", "end": "10:00"}}
    assert client.put(f"/business/masters/{mid}/schedule", json=bad, headers=h).status_code == 422


def test_prepay_policy_changes_service_prepay(client):
    h = login(client, OWNER_PHONE)
    assert client.put("/business/prepay-policy", json={"enabled": True, "mode": "percent", "amount": 2000, "percent": 5}, headers=h).status_code == 422
    client.put("/business/prepay-policy", json={"enabled": True, "mode": "percent", "amount": 2000, "percent": 30}, headers=h)
    svc = next(s for s in client.get("/services", params={"salon_id": SAYA}).json()["items"] if s["prepay_override"] is None)
    assert svc["prepay_amount"] == round(svc["price"] * 0.3 / 100) * 100


def test_photos_replace_illustrations(client):
    h = login(client, OWNER_PHONE)
    photo = "data:image/jpeg;base64," + "A" * 100
    assert client.put("/business/photos", json=[photo] * 5, headers=h).status_code == 422
    assert client.put("/business/photos", json=["javascript:alert(1)"], headers=h).status_code == 422
    assert client.put("/business/photos", json=[photo], headers=h).json() == [photo]
    salon = client.get(f"/salons/{SAYA}").json()["salon"]
    assert salon["photos"][0]["url"] == photo and "uploaded_photos" not in salon


def test_hot_slot_and_reminders(client):
    h = login(client, OWNER_PHONE)
    svc = client.get("/services", params={"salon_id": SAYA}).json()["items"][0]
    r = client.post("/business/hot-slots", json={"master_id": svc["master_ids"][0], "service_id": svc["id"], "starts_at": "2026-10-22T12:00:00+05:00", "discount_pct": 15, "price": 7650}, headers=h)
    assert r.status_code == 201
    lapsed = [c["phone"] for c in client.get("/business/clients", headers=h).json()["items"]][:3]
    q = client.post("/business/reminders", json={"phones": lapsed + ["+77000000000"]}, headers=h).json()
    assert q["queued"] == len(lapsed)  # чужие номера не попадают в рассылку


def test_favorites(client):
    h = login(client, "+77051112233")
    assert client.get("/me/favorites").status_code == 401
    assert client.put(f"/me/favorites/salon/{SAYA}", headers=h).status_code == 204
    assert client.put(f"/me/favorites/salon/{SAYA}", headers=h).status_code == 204  # повторно — без дублей
    assert client.put("/me/favorites/master/missing", headers=h).status_code == 404
    fav = client.get("/me/favorites", headers=h).json()
    assert [s["id"] for s in fav["salons"]] == [SAYA] and fav["masters"] == []
    client.delete(f"/me/favorites/salon/{SAYA}", headers=h)
    assert client.get("/me/favorites", headers=h).json()["salons"] == []


def test_leads(client):
    r = client.post("/leads", json={"name": "Студия Лотос", "phone": "+7 701 555 44 33", "kind": "salon", "masters_count": 4, "district": "medeu"})
    assert r.status_code == 201 and r.json()["id"]
    assert client.post("/leads", json={"name": "Л", "phone": "+77015554433", "kind": "salon"}).status_code == 422


# ---------- кабинет частного мастера ----------
AIZHAN = "b0000000-0000-4000-8000-000000000032"  # Айжан Сейтказы, частный мастер маникюра
AIZHAN_PHONE = "+77015551031"


def test_private_master_login_opens_own_workspace(client):
    h = login(client, AIZHAN_PHONE)
    me = client.get("/auth/me", headers=h).json()
    assert me["role"] == "master" and me["master_id"] == AIZHAN and me["name"] == "Айжан Сейтказы"
    ws = client.get("/business/me", headers=h).json()
    assert ws["kind"] == "private" and ws["salon"] is None and [m["id"] for m in ws["masters"]] == [AIZHAN]
    # салон «Сая» — в другом кабинете
    assert client.get("/business/me", headers=login(client, OWNER_PHONE)).json()["kind"] == "salon"


def test_private_master_sees_only_own_bookings_and_services(client):
    h = login(client, AIZHAN_PHONE)
    bk = client.get("/business/bookings", params={"from": "2026-10-01", "to": "2026-10-31"}, headers=h).json()["items"]
    assert bk and all(b["master_id"] == AIZHAN and b["salon_id"] is None for b in bk)
    svcs = client.get("/business/services", headers=h).json()["items"]
    assert svcs and all(s["salon_id"] is None and AIZHAN in s["master_ids"] for s in svcs)
    st = client.get("/business/stats", params={"from": "2026-10-01", "to": "2026-10-20"}, headers=h).json()
    assert st["bookings_total"] > 0
    assert client.get("/business/clients", headers=h).json()["total"] > 0


def test_private_master_edits_service_schedule_and_prepay(client):
    h = login(client, AIZHAN_PHONE)
    svc = client.get("/business/services", headers=h).json()["items"][0]
    r = client.patch(f"/business/services/{svc['id']}", json={"price": svc["price"] + 1000}, headers=h)
    assert r.status_code == 200 and r.json()["price"] == svc["price"] + 1000
    # чужую услугу (салона) — нельзя
    saya_svc = client.get("/services", params={"salon_id": SAYA}).json()["items"][0]
    assert client.patch(f"/business/services/{saya_svc['id']}", json={"price": 1}, headers=h).status_code == 404
    new = client.post("/business/services", json={"name": {"ru": "Снятие покрытия", "kk": "Жабынды алу", "en": "Gel removal"}, "category": "nails",
                                                   "description": {"ru": "", "kk": "", "en": ""}, "price": 2000, "duration_min": 30, "master_ids": [AIZHAN]}, headers=h)
    assert new.status_code == 201 and new.json()["salon_id"] is None
    assert any(s["id"] == new.json()["id"] for s in client.get("/services", params={"master_id": AIZHAN}).json()["items"])
    sch = {"master_id": AIZHAN, "working_days": [1, 2, 3], "working_hours": {"start": "10:00", "end": "19:00"}, "break_hours": None}
    assert client.put(f"/business/masters/{AIZHAN}/schedule", json=sch, headers=h).status_code == 200
    other = client.get(f"/salons/{SAYA}").json()["masters"][0]["id"]
    assert client.put(f"/business/masters/{other}/schedule", json={**sch, "master_id": other}, headers=h).status_code == 404
    pol = {"enabled": True, "mode": "fixed", "amount": 3000, "percent": 20}
    assert client.put("/business/prepay-policy", json=pol, headers=h).json() == pol
    assert client.get("/masters/" + AIZHAN).json()["master"]["prepay_policy"] == pol
    assert client.put("/business/photos", json=[], headers=h).status_code == 422


def test_private_master_marks_visits(client):
    from app import timeutil
    from tests.conftest import NOW
    svc = client.get("/services", params={"master_id": AIZHAN}).json()["items"][0]
    slot = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-21"}).json()["slots"][0]
    b = client.post("/bookings", json={"service_id": svc["id"], "master_id": AIZHAN, "starts_at": slot["starts_at"], "client_name": "Клиент", "phone": "+77050000001", "prepay": True}).json()
    timeutil.freeze(NOW.replace(hour=23))
    assert client.patch(f"/bookings/{b['id']}", json={"status": "completed"}, headers=login(client, OWNER_PHONE)).status_code == 403  # не её салон
    r = client.patch(f"/bookings/{b['id']}", json={"status": "completed"}, headers=login(client, AIZHAN_PHONE))
    timeutil.freeze(NOW)
    assert r.status_code == 200 and r.json()["status"] == "completed"
