from app.catalog import MIN_LEAD_MIN

SAYA = "a0000000-0000-4000-8000-000000000002"


def a_service(client, salon=SAYA):
    return client.get("/services", params={"salon_id": salon}).json()["items"][0]


def test_slots_respect_working_hours_and_step(client):
    svc = a_service(client)
    r = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-22"}).json()
    assert r["is_working"]
    for s in r["slots"]:
        assert s["starts_at"].endswith("+05:00")
        assert s["starts_at"][14:16] in ("00", "30")
        assert s["master_id"] in svc["master_ids"]


def test_today_slots_start_after_lead_time(client):
    svc = a_service(client)
    r = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-21"}).json()
    # «сейчас» в тестах — 08:00, значит не раньше 08:30
    earliest = 8 * 60 + MIN_LEAD_MIN
    for s in r["slots"]:
        h, m = int(s["starts_at"][11:13]), int(s["starts_at"][14:16])
        assert h * 60 + m >= earliest


def test_past_day_has_no_slots(client):
    svc = a_service(client)
    assert client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-19"}).json()["slots"] == []


def test_wrong_master_for_service(client):
    svc = a_service(client)
    r = client.get("/slots", params={"service_id": svc["id"], "date": "2026-10-22", "master_id": "b0000000-0000-4000-8000-000000000999"})
    assert r.status_code == 422


def test_days_strip(client):
    svc = a_service(client)
    days = client.get("/slots/days", params={"service_id": svc["id"], "days": 7}).json()
    assert [d["date"] for d in days][:2] == ["2026-10-21", "2026-10-22"]
    assert len(days) == 7 and any(d["count"] > 0 for d in days)


def test_nearest(client):
    r = client.get("/slots/nearest", params={"salon_id": SAYA}).json()
    assert r and r["starts_at"] >= "2026-10-21T08:30"
    assert client.get("/slots/nearest").status_code == 422
