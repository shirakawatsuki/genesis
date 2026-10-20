SAYA = "a0000000-0000-4000-8000-000000000002"


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_salons_by_city(client):
    almaty = client.get("/salons", params={"city": "almaty"}).json()
    astana = client.get("/salons", params={"city": "astana"}).json()
    assert almaty["total"] > 0 and astana["total"] > 0
    assert all(s["city"] == "almaty" for s in almaty["items"])
    s = almaty["items"][0]
    # производные поля, как в src/types/salon.ts
    assert s["min_price"] > 0 and s["masters_count"] > 0
    assert set(s["description"]) == {"ru", "kk", "en"}


def test_salon_details(client):
    r = client.get(f"/salons/{SAYA}").json()
    assert r["salon"]["name"] == "Сая Beauty Room"
    assert r["masters"] and all(m["salon_id"] == SAYA for m in r["masters"])
    assert r["services"] and all(s["is_active"] for s in r["services"])
    # мастера салона работают по правилу предоплаты салона
    assert all(m["prepay_policy"] is None for m in r["masters"])


def test_not_found_format(client):
    r = client.get("/salons/missing")
    assert r.status_code == 404
    assert r.json() == {"detail": "Салон не найден"}


def test_validation_error_is_a_string(client):
    r = client.get("/search", params={"price_level": 9})
    assert r.status_code == 422
    assert isinstance(r.json()["detail"], str)


def test_private_masters(client):
    r = client.get("/masters", params={"kind": "private", "city": "almaty"}).json()
    assert r["total"] > 0
    assert all(m["salon_id"] is None and m["lat"] is not None for m in r["items"])
    assert all(m["prepay_policy"] is not None for m in r["items"])


def test_service_prepay_follows_policy(client):
    services = client.get("/services", params={"salon_id": SAYA}).json()["items"]
    salon = client.get(f"/salons/{SAYA}").json()["salon"]
    policy = salon["prepay_policy"]
    assert policy["enabled"] and policy["mode"] == "fixed"
    assert all(s["prepay_amount"] == min(policy["amount"], s["price"]) for s in services if s["prepay_override"] is None)


def test_reviews_paging(client):
    first = client.get("/reviews", params={"target_type": "salon", "target_id": SAYA, "limit": 3}).json()
    second = client.get("/reviews", params={"target_type": "salon", "target_id": SAYA, "limit": 3, "offset": 3}).json()
    assert len(first["items"]) == 3
    assert {r["id"] for r in first["items"]}.isdisjoint({r["id"] for r in second["items"]})
    assert first["total"] >= 3


def test_search_filters_and_sort(client):
    nails = client.get("/search", params={"city": "almaty", "category": "nails", "sort": "price_asc"}).json()["items"]
    assert nails and all("nails" in i["categories"] for i in nails)
    prices = [i["min_price"] for i in nails]
    assert prices == sorted(prices)
    private = client.get("/search", params={"city": "almaty", "kind": "private"}).json()["items"]
    assert private and all(i["kind"] == "private" and i["master"] for i in private)


def test_search_query_matches_service_names(client):
    items = client.get("/search", params={"city": "almaty", "q": "маникюр"}).json()["items"]
    assert items and all("nails" in i["categories"] for i in items)
    en = client.get("/search", params={"city": "almaty", "q": "manicure"}).json()["items"]
    assert {i["id"] for i in en} == {i["id"] for i in items}


def test_search_near_me_sorts_by_distance(client):
    items = client.get("/search", params={"city": "almaty", "near_lat": 43.238, "near_lng": 76.945}).json()["items"]
    d = [i["distance_km"] for i in items]
    assert all(x is not None for x in d) and d == sorted(d)


def test_search_available_today(client):
    items = client.get("/search", params={"city": "almaty", "available_today": True}).json()["items"]
    assert items and all(i["nearest_slot"]["starts_at"].startswith("2026-10-21") for i in items)


def test_search_subtitle_language(client):
    ru = client.get("/search", params={"city": "almaty", "kind": "salon"}).json()["items"][0]
    en = client.get("/search", params={"city": "almaty", "kind": "salon", "lang": "en"}).json()["items"][0]
    assert ru["id"] == en["id"] and ru["subtitle"] != en["subtitle"]
