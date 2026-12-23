"""Фото профиля: загрузка, проверка формата и размера, удаление, фото частного мастера в каталоге."""
import base64

from .test_my_bookings import CLIENT, pw

PRIVATE = "+77015551031"
PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 64).decode()


def test_client_uploads_and_removes_avatar(client):
    h = pw(client, CLIENT)
    assert client.get("/auth/me", headers=h).json()["avatar"] is None
    r = client.put("/auth/me/avatar", headers=h, json={"avatar": PNG})
    assert r.status_code == 200, r.text
    assert r.json()["avatar"] == PNG
    assert client.get("/auth/me", headers=h).json()["avatar"] == PNG
    actions = [a["action"] for a in client.get("/auth/me/activity", headers=h).json()]
    assert "avatar_update" in actions
    r = client.put("/auth/me/avatar", headers=h, json={"avatar": None})
    assert r.status_code == 200 and r.json()["avatar"] is None


def test_avatar_validation(client):
    h = pw(client, CLIENT)
    for bad in ("https://example.com/a.png", "data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64,@@@", "data:image/jpeg;base64," + "A" * 400_000):
        assert client.put("/auth/me/avatar", headers=h, json={"avatar": bad}).status_code == 422
    assert client.put("/auth/me/avatar", json={"avatar": PNG}).status_code == 401


def test_private_master_avatar_shown_in_catalog(client):
    h = pw(client, PRIVATE)
    mid = client.get("/auth/me", headers=h).json()["master_id"]
    assert client.put("/auth/me/avatar", headers=h, json={"avatar": PNG}).status_code == 200
    assert client.get(f"/masters/{mid}").json()["master"]["avatar"]["url"] == PNG
    client.put("/auth/me/avatar", headers=h, json={"avatar": None})
    assert client.get(f"/masters/{mid}").json()["master"]["avatar"]["url"] is None


def test_new_private_master_does_not_break_search(client):
    """Регресс: мастер сразу после регистрации (без района и услуг) ронял каталог с ошибкой 500."""
    phone = "+77017778899"
    code = client.post("/auth/code", json={"phone": phone, "purpose": "register"}).json()["demo_code"]
    r = client.post("/auth/register", json={"phone": phone, "code": code, "password": "Qwerty123!", "name": "Новый Мастер", "role": "master", "city": "almaty", "categories": ["nails"]})
    assert r.status_code == 201, r.text
    mid = r.json()["user"]["master_id"]
    for params in ({"city": "almaty"}, {"city": "almaty", "kind": "private"}, {"city": "almaty", "q": "маникюр"}):
        res = client.get("/search", params=params)
        assert res.status_code == 200, res.text
        assert mid not in [i["id"] for i in res.json()["items"]]  # без услуг в каталоге не показывается
    assert client.get(f"/masters/{mid}").status_code == 200
