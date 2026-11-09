from datetime import timedelta

from sqlalchemy import func, select

from app import models, timeutil
from tests.conftest import NOW, OWNER_PHONE, login
from tests.test_bookings import book, free_slot, tok

PHONE = "+77051112233"


def test_delete_account_requires_no_upcoming_bookings(client):
    svc, slot = free_slot(client)
    b = book(client, svc, slot, phone=PHONE, comment="аллергия на лак").json()
    me = login(client, PHONE)
    client.put("/me/favorites/salon/" + b["salon"]["id"], headers=me)
    # предстоящая запись — сначала отменить
    assert client.delete("/auth/me", headers=me).status_code == 409
    assert client.post(f"/bookings/{b['id']}/cancel", headers=me).status_code == 200

    assert client.delete("/auth/me", headers=me).status_code == 204
    assert client.get("/auth/me", headers=me).status_code == 401
    # гостевой секрет больше не открывает запись, а салон видит обезличенный визит
    assert client.get(f"/bookings/{b['id']}", headers=tok(b)).status_code in (403, 404)
    owner = login(client, OWNER_PHONE)
    day = b["starts_at"][:10]
    items = client.get("/business/bookings", params={"from": day, "to": day}, headers=owner).json()["items"]
    row = next(x for x in items if x["id"] == b["id"])
    assert row["client_name"] == "Удалённый клиент" and row["phone"] != PHONE and row["comment"] == ""
    # тот же номер снова входит как новый пользователь, без старого избранного и записей
    again = login(client, PHONE)
    assert client.get("/bookings", headers=again).json()["total"] == 0
    fav = client.get("/me/favorites", headers=again).json()
    assert fav["salons"] == [] and fav["masters"] == []


def test_salon_account_is_not_self_deleted(client):
    assert client.delete("/auth/me", headers=login(client, OWNER_PHONE)).status_code == 403
    assert client.delete("/auth/me").status_code == 401


def test_expired_codes_and_sessions_are_purged(client):
    login(client, "+77051234500")
    timeutil.freeze(NOW + timedelta(days=31))
    try:
        client.post("/auth/code", json={"phone": "+77051234501"})
        from app.database import get_session
        from app.main import app

        gen = app.dependency_overrides[get_session]()
        s = next(gen)
        assert s.scalar(select(func.count()).select_from(models.AuthSession)) == 0
        # остался только что выданный код
        assert s.scalar(select(func.count()).select_from(models.AuthCode)) == 1
        gen.close()
    finally:
        timeutil.freeze(NOW)


def test_agent_does_not_send_phones_to_model():
    from app.agent.prompt import context_block
    from app.agent.runner import _for_model

    out = {"lapsed": 2, "proposal": {"kind": "remind", "phones": ["+77010000001"], "count": 2}}
    assert "phones" not in _for_model(out)["proposal"] and out["proposal"]["phones"]
    block = context_block(today="2026-10-21", now_time="08:00", city="almaty", role="client", lang="ru", user_phone="+77051112233")
    assert "+7705" not in block and "signed in" in block
