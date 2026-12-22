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
