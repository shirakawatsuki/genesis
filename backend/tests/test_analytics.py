"""Аналитика: числа сходятся с записями в базе, прогноз честно говорит о нехватке данных, доступ по ролям."""
from datetime import timedelta

from app import holidays
from tests.conftest import OWNER_PHONE, SEED_DAY, login

ADMIN = "+77010000001"
STAFF = "+77010000003"
CLIENT = "+77015550101"


def test_finance_matches_bookings(client):
    h = login(client, OWNER_PHONE)
    a, b = SEED_DAY - timedelta(days=13), SEED_DAY
    fin = client.get("/analytics/finance", params={"from": a.isoformat(), "to": b.isoformat()}, headers=h).json()
    rows = client.get("/business/bookings", params={"from": a.isoformat(), "to": b.isoformat()}, headers=h).json()["items"]
    done = [x for x in rows if x["status"] == "completed"]
    assert fin["totals"]["revenue"] == sum(x["price"] for x in done)
    assert fin["totals"]["completed"] == len(done)
    assert fin["totals"]["bookings"] == sum(1 for x in rows if x["status"] != "cancelled")
    assert len(fin["series"]) == 14
    assert sum(s["revenue"] for s in fin["series"]) == fin["totals"]["revenue"]
    assert fin["previous"] == {"from": (a - timedelta(days=14)).isoformat(), "to": (a - timedelta(days=1)).isoformat()}
    assert sum(t["share"] for t in fin["categories"]) > 0.99
    weekly = client.get("/analytics/finance", params={"from": a.isoformat(), "to": b.isoformat(), "group": "week"}, headers=h).json()
    assert sum(s["revenue"] for s in weekly["series"]) == fin["totals"]["revenue"]
    assert all(s["key"] <= b.isoformat() for s in weekly["series"])


def test_clients_and_masters(client):
    h = login(client, OWNER_PHONE)
    cl = client.get("/analytics/clients", headers=h).json()
    assert cl["clients"] == cl["new"] + cl["returning"]
    assert sum(f["clients"] for f in cl["frequency"]) == cl["clients"]
    assert 0 <= cl["no_show_rate"] <= 1 and 0 <= cl["cancel_rate"] <= 1
    ms = client.get("/analytics/masters", headers=h).json()
    me = client.get("/business/me", headers=h).json()
    assert {m["master_id"] for m in ms["masters"]} == {m["id"] for m in me["masters"]}
    for m in ms["masters"]:
        assert 0 <= m["load"] <= 1
        assert abs(m["work_hours"] - m["booked_hours"] - m["free_hours"]) < 0.2


def test_forecast_sufficient_and_bounded(client):
    h = login(client, OWNER_PHONE)
    fc = client.get("/analytics/forecast", headers=h).json()
    assert fc["sufficient"] is True
    assert "no_yearly_seasonality" in fc["limitations"]
    days = fc["next_week"]["days"]
    assert len(days) == 7 and days[0]["date"] == (SEED_DAY + timedelta(days=1)).isoformat()
    for d in days:
        assert d["low"] <= d["expected"] <= d["high"]
        assert d["expected"] >= d["booked"]
    assert fc["next_month"]["revenue_low"] <= fc["next_month"]["revenue"] <= fc["next_month"]["revenue_high"]
    assert all(0 <= m["expected"] <= 1 for m in fc["master_load"])


def test_forecast_insufficient_for_new_master(client):
    """Новый частный мастер без истории: прогноз не выдумывается."""
    phone = "+77017770011"
    code = client.post("/auth/code", json={"phone": phone, "purpose": "register"}).json()["demo_code"]
    r = client.post("/auth/register", json={"phone": phone, "code": code, "password": "Secret123", "name": "Новый Мастер", "role": "master"})
    assert r.status_code == 201, r.text
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    fc = client.get("/analytics/forecast", headers=h).json()
    assert fc["sufficient"] is False and fc["limitations"][0] == "short_history"
    assert "next_month" not in fc
    recs = client.get("/analytics/recommendations", headers=h).json()["items"]
    assert recs[0]["kind"] == "insufficient_data"


def test_month_holidays_and_insights(client):
    h = login(client, OWNER_PHONE)
    mo = client.get("/analytics/month", params={"month": "2026-12"}, headers=h).json()
    assert len(mo["days"]) == 31
    dec16 = next(d for d in mo["days"] if d["date"] == "2026-12-16")
    assert dec16["kind"] == "holiday" and dec16["holiday"] == "independence_day"
    assert {"date": "2026-12-16", "code": "independence_day"} in mo["holidays"]
    assert mo["basis"] == "none"  # «сейчас» в тестах — октябрь
    assert any(i["kind"].startswith("holiday") for i in mo["insights"])
    cur = client.get("/analytics/month", headers=h).json()
    assert cur["month"] == SEED_DAY.strftime("%Y-%m") and cur["basis"] == "partial"
    assert client.get("/analytics/month", params={"month": "2026-13"}, headers=h).status_code == 422


def test_recommendations_have_evidence(client):
    h = login(client, OWNER_PHONE)
    items = client.get("/analytics/recommendations", headers=h).json()["items"]
    assert items
    for r in items:
        assert r["kind"] and r["evidence"], r


def test_access(client):
    assert client.get("/analytics/finance").status_code == 401
    assert client.get("/analytics/finance", headers=login(client, CLIENT)).status_code == 403
    owner = login(client, OWNER_PHONE)
    assert client.get("/analytics/finance", params={"scope": "platform"}, headers=owner).status_code == 403
    admin = login(client, ADMIN)
    plat = client.get("/analytics/finance", params={"scope": "platform"}, headers=admin).json()
    own = client.get("/analytics/finance", headers=owner).json()
    assert plat["totals"]["revenue"] > own["totals"]["revenue"]
    almaty = client.get("/analytics/finance", params={"scope": "platform", "city": "almaty"}, headers=admin).json()
    assert 0 < almaty["totals"]["revenue"] < plat["totals"]["revenue"]
    staff = client.get("/analytics/masters", headers=login(client, STAFF)).json()
    assert len(staff["masters"]) == 1


def test_holiday_calendar():
    from datetime import date
    assert holidays.holiday(date(2026, 3, 22)) == "nauryz"
    assert holidays.holiday(date(2026, 5, 27)) == "kurban_ait"
    assert holidays.day_kind(date(2026, 12, 31)) == "pre_holiday"
    assert holidays.day_kind(date(2026, 12, 15)) == "pre_holiday"
    assert holidays.day_kind(date(2026, 12, 19)) == "weekend"


def test_previous_partial_flag(client):
    h = login(client, OWNER_PHONE)
    short = client.get("/analytics/finance", params={"from": (SEED_DAY - timedelta(days=6)).isoformat(), "to": SEED_DAY.isoformat()}, headers=h).json()
    assert short["previous_partial"] is False
    long = client.get("/analytics/finance", params={"from": (SEED_DAY - timedelta(days=364)).isoformat(), "to": SEED_DAY.isoformat()}, headers=h).json()
    assert long["previous_partial"] is True
