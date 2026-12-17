"""Постоянные аккаунты: регистрация, вход по паролю, блокировка, восстановление, профиль, журнал, роли."""
from datetime import timedelta

from app import timeutil
from app.seed import DEMO_PASSWORD

from .conftest import NOW, OWNER_PHONE, login

PHONE = "+77051112233"


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def code_for(client, phone: str, purpose: str) -> str:
    r = client.post("/auth/code", json={"phone": phone, "purpose": purpose})
    assert r.status_code == 200, r.text
    return r.json()["demo_code"]


def register(client, phone=PHONE, password="secret123", **extra) -> dict:
    code = code_for(client, phone, "register")
    r = client.post("/auth/register", json={"phone": phone, "code": code, "password": password, "name": "Дана", **extra})
    assert r.status_code == 201, r.text
    return r.json()


def later(minutes: int = 1):
    timeutil.freeze(NOW + timedelta(minutes=minutes))


def test_register_then_login_by_phone_and_email(client):
    out = register(client, email="Dana@Example.kz")
    assert out["user"]["has_password"] and out["user"]["email"] == "dana@example.kz" and out["user"]["role"] == "client"
    # выход и повторный вход — данные на месте
    assert client.post("/auth/logout", headers=bearer(out["token"])).status_code == 204
    assert client.get("/auth/me", headers=bearer(out["token"])).status_code == 401
    r = client.post("/auth/login", json={"login": "+7 705 111 22 33", "password": "secret123", "client": "ios"})
    assert r.status_code == 200 and r.json()["user"]["id"] == out["user"]["id"]
    r = client.post("/auth/login", json={"login": "DANA@example.kz", "password": "secret123"})
    assert r.status_code == 200
    actions = [a["action"] for a in client.get("/auth/me/activity", headers=bearer(r.json()["token"])).json()]
    assert actions[:2] == ["login_password", "login_password"] and "register" in actions and "logout" in actions


def test_register_validation(client):
    code = code_for(client, PHONE, "register")
    weak = client.post("/auth/register", json={"phone": PHONE, "code": code, "password": "12345678", "name": "Дана"})
    assert weak.status_code == 422
    wrong = client.post("/auth/register", json={"phone": PHONE, "code": "0000" if code != "0000" else "1111", "password": "secret123", "name": "Дана"})
    assert wrong.status_code == 400
    register_again = client.post("/auth/register", json={"phone": PHONE, "code": code, "password": "secret123", "name": "Дана"})
    assert register_again.status_code == 201
    later()
    assert client.post("/auth/code", json={"phone": PHONE, "purpose": "register"}).status_code == 409


def test_login_code_account_can_set_password_later(client):
    me = login(client, "+77051112244")
    assert client.get("/auth/me", headers=me).json()["has_password"] is False
    assert client.post("/auth/me/password", headers=me, json={"new_password": "newpass12"}).status_code == 204
    assert client.post("/auth/login", json={"login": "+77051112244", "password": "newpass12"}).status_code == 200


def test_lockout_after_failed_attempts(client):
    register(client)
    for _ in range(5):
        assert client.post("/auth/login", json={"login": PHONE, "password": "wrong-pass1"}).status_code == 401
    locked = client.post("/auth/login", json={"login": PHONE, "password": "secret123"})
    assert locked.status_code == 429
    later(16)
    assert client.post("/auth/login", json={"login": PHONE, "password": "secret123"}).status_code == 200


def test_password_reset_revokes_sessions(client):
    old = register(client)["token"]
    later()
    code = client.post("/auth/password/forgot", json={"phone": PHONE}).json()["demo_code"]
    r = client.post("/auth/password/reset", json={"phone": PHONE, "code": code, "password": "brandnew9"})
    assert r.status_code == 200
    assert client.get("/auth/me", headers=bearer(old)).status_code == 401
    assert client.get("/auth/me", headers=bearer(r.json()["token"])).status_code == 200
    assert client.post("/auth/login", json={"login": PHONE, "password": "secret123"}).status_code == 401
    assert client.post("/auth/login", json={"login": PHONE, "password": "brandnew9"}).status_code == 200
    # код восстановления не подходит для входа
    assert client.post("/auth/code", json={"phone": "+77051119999", "purpose": "reset"}).status_code == 404


def test_profile_update_and_email_uniqueness(client):
    a = bearer(register(client, email="a@example.kz")["token"])
    b = bearer(register(client, phone="+77051112255")["token"])
    r = client.patch("/auth/me", headers=b, json={"name": "Бота", "city": "astana", "notify": {"promotions": False, "junk": True}})
    assert r.status_code == 200
    body = r.json()
    assert body["name"] == "Бота" and body["city"] == "astana" and body["notify"]["promotions"] is False and "junk" not in body["notify"]
    assert client.patch("/auth/me", headers=b, json={"email": "A@example.kz"}).status_code == 409
    assert client.patch("/auth/me", headers=b, json={"email": "not-an-email"}).status_code == 422
    assert client.patch("/auth/me", headers=a, json={"email": ""}).json()["email"] is None


def test_change_password_keeps_current_device(client):
    first = register(client)["token"]
    second = client.post("/auth/login", json={"login": PHONE, "password": "secret123"}).json()["token"]
    assert client.post("/auth/me/password", headers=bearer(first), json={"current_password": "nope12345", "new_password": "other1234"}).status_code == 400
    assert client.post("/auth/me/password", headers=bearer(first), json={"current_password": "secret123", "new_password": "other1234"}).status_code == 204
    assert client.get("/auth/me", headers=bearer(first)).status_code == 200
    assert client.get("/auth/me", headers=bearer(second)).status_code == 401


def test_register_as_master_gets_own_cabinet(client):
    out = register(client, role="master", city="astana", categories=["brows"])
    assert out["user"]["role"] == "master" and out["user"]["master_id"]
    h = bearer(out["token"])
    me = client.get("/business/me", headers=h).json()
    assert me["kind"] == "private" and me["masters"][0]["city"] == "astana" and me["masters"][0]["categories"] == ["brows"]
    # новый мастер виден в каталоге
    assert client.get(f"/masters/{out['user']['master_id']}").status_code == 200


def test_demo_accounts_have_passwords_and_roles(client):
    def pw(phone):
        r = client.post("/auth/login", json={"login": phone, "password": DEMO_PASSWORD})
        assert r.status_code == 200, (phone, r.text)
        return r.json()["user"]

    assert pw("+77010000001")["is_admin"] is True
    assert pw(OWNER_PHONE)["role"] == "owner"
    staff = pw("+77010000003")
    assert staff["role"] == "master" and staff["salon_id"]
    assert pw("+77015551031")["salon_id"] is None
    assert pw("+77015550101")["role"] == "client"


def test_staff_sees_only_own_bookings_and_cannot_edit_catalog(client):
    h = bearer(client.post("/auth/login", json={"login": "+77010000003", "password": DEMO_PASSWORD}).json()["token"])
    me = client.get("/business/me", headers=h).json()
    assert me["kind"] == "staff" and len(me["masters"]) == 1 and me["salon"]
    mid = me["masters"][0]["id"]
    rows = client.get("/business/bookings", headers=h, params={"from": "2026-10-14", "to": "2026-10-28"}).json()["items"]
    assert rows and all(b["master_id"] == mid for b in rows)
    assert client.post("/business/services", headers=h, json={
        "name": {"ru": "x", "kk": "x", "en": "x"}, "category": "hair", "description": {"ru": "", "kk": "", "en": ""},
        "price": 5000, "duration_min": 60, "master_ids": [mid]}).status_code == 403
    assert client.put("/business/prepay-policy", headers=h, json={"enabled": True, "mode": "fixed", "amount": 1000, "percent": 20}).status_code == 403
    # своё расписание мастер-сотрудник меняет сам
    sched = {"master_id": mid, "working_days": [1, 2, 3, 4, 5], "working_hours": {"start": "10:00", "end": "18:00"}, "break_hours": None}
    assert client.put(f"/business/masters/{mid}/schedule", headers=h, json=sched).status_code == 200


def test_owner_gives_master_access_by_phone(client):
    owner = login(client, OWNER_PHONE)
    masters = client.get("/business/me", headers=owner).json()["masters"]
    target = next(m for m in masters if m["name"] != "Жанна Сейтова")
    assert client.put(f"/business/masters/{target['id']}/phone", headers=owner, json={"phone": "+77010000003"}).status_code == 409
    r = client.put(f"/business/masters/{target['id']}/phone", headers=owner, json={"phone": "+7 705 444 55 66"})
    assert r.status_code == 200 and r.json()["has_account"] is False
    later()
    staff = login(client, "+77054445566")
    me = client.get("/business/me", headers=staff).json()
    assert me["kind"] == "staff" and me["masters"][0]["id"] == target["id"]
    # сотрудник не раздаёт доступы
    assert client.put(f"/business/masters/{target['id']}/phone", headers=staff, json={"phone": None}).status_code == 403
    # отвязали номер — аккаунт снова клиентский, сессии закрыты
    assert client.put(f"/business/masters/{target['id']}/phone", headers=owner, json={"phone": None}).status_code == 200
    assert client.get("/auth/me", headers=staff).status_code == 401
