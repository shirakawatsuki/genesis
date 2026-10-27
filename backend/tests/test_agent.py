"""Помощник: инструменты на реальных данных и цикл с подменённым Claude (ключ API в тестах не нужен)."""
from types import SimpleNamespace as NS

from app import config
from app.agent import runner, tools
from app.database import get_session
from app.main import app

SAYA = "a0000000-0000-4000-8000-000000000002"


def session_of(client):
    return next(app.dependency_overrides[get_session]())


def test_find_slots_returns_real_free_options(client):
    s = session_of(client)
    r = tools.find_slots(s, {"city": "almaty", "category": "nails", "date_from": "2026-10-22", "time_from": "18:00", "limit": 4})
    assert r["options"], r
    for o in r["options"]:
        assert o["category"] == "nails" and o["starts_at"] >= "2026-10-22T18:00"
        # окно действительно свободно — те же правила, что у GET /slots
        day = client.get("/slots", params={"service_id": o["service_id"], "master_id": o["master_id"], "date": o["starts_at"][:10]}).json()
        assert o["starts_at"] in [x["starts_at"] for x in day["slots"]]


def test_find_slots_by_service_name_in_any_language(client):
    s = session_of(client)
    ru = tools.find_slots(s, {"city": "almaty", "service_query": "маникюр", "days": 3})["options"]
    en = tools.find_slots(s, {"city": "almaty", "service_query": "manicure", "days": 3})["options"]
    assert ru and en and all(o["category"] == "nails" for o in ru + en)


def test_find_slots_respects_price_and_district(client):
    s = session_of(client)
    r = tools.find_slots(s, {"city": "almaty", "category": "hair", "price_max": 8000, "district": "almaly", "days": 5})["options"]
    assert all(o["price"] <= 8000 and o["district"] == "almaly" for o in r)


def test_salon_info(client):
    s = session_of(client)
    info = tools.salon_info(s, {"name_or_id": "сая"})
    assert info["id"] == SAYA and info["address"] and info["services"] and info["phone"]
    assert tools.salon_info(s, {"name_or_id": "Айжан"})["kind"] == "independent_specialist"
    assert tools.salon_info(s, {"name_or_id": "нет такого"})["error"] == "not_found"


def test_propose_booking_checks_slot_and_books_nothing(client):
    s = session_of(client)
    o = tools.find_slots(s, {"city": "almaty", "category": "nails", "date_from": "2026-10-23"})["options"][0]
    p = tools.propose_booking(s, {"service_id": o["service_id"], "master_id": o["master_id"], "starts_at": o["starts_at"]})
    assert p["needs_user_confirmation"] and p["proposal"]["starts_at"] == o["starts_at"]
    # ничего не записано: окно по-прежнему свободно
    day = client.get("/slots", params={"service_id": o["service_id"], "master_id": o["master_id"], "date": o["starts_at"][:10]}).json()
    assert o["starts_at"] in [x["starts_at"] for x in day["slots"]]
    # если окно заняли — помощник узнаёт об этом
    client.post("/bookings", json={"service_id": o["service_id"], "master_id": o["master_id"], "starts_at": o["starts_at"], "client_name": "Тест", "phone": "+77011112233", "prepay": True})
    taken = tools.propose_booking(s, {"service_id": o["service_id"], "master_id": o["master_id"], "starts_at": o["starts_at"]})
    assert taken["error"] == "slot_taken"


class FakeClaude:
    """Отвечает заранее заданными шагами, как messages.create, и запоминает запросы."""

    def __init__(self, steps):
        self.steps, self.calls = list(steps), []
        self.beta = NS(messages=NS(create=self.create))

    def create(self, **kw):
        self.calls.append(kw)
        return self.steps.pop(0)(kw)


def tool_step(name, args):
    return lambda kw: NS(stop_reason="tool_use", content=[NS(type="text", text=""), NS(type="tool_use", id="tu_1", name=name, input=args)])


def text_step(text):
    return lambda kw: NS(stop_reason="end_turn", content=[NS(type="text", text=text)])


def test_runner_tool_loop(client):
    s = session_of(client)
    fake = FakeClaude([tool_step("find_slots", {"city": "almaty", "category": "nails", "date_from": "2026-10-22"}), text_step("Здравствуйте! Нашла варианты на завтра.")])
    r = runner.run(s, history=[{"role": "user", "content": "маникюр завтра"}], role="client", city="almaty", lang="ru", user_phone=None, llm=fake)
    assert r.text.startswith("Здравствуйте") and r.options and r.tools_used == ["find_slots"]
    first, second = fake.calls
    assert first["model"] == config.AGENT_MODEL and first["fallbacks"] == "default"
    assert first["system"][0]["cache_control"] == {"type": "ephemeral"} and "2026-10-21" in first["system"][1]["text"]
    # второй запрос: ответ модели и результат инструмента — одним сообщением
    tr = second["messages"][-1]["content"][0]
    assert tr["type"] == "tool_result" and tr["tool_use_id"] == "tu_1" and '"options"' in tr["content"]


def test_runner_refusal(client):
    s = session_of(client)
    fake = FakeClaude([lambda kw: NS(stop_reason="refusal", content=[])])
    r = runner.run(s, history=[{"role": "user", "content": "..."}], role="client", city="almaty", lang="ru", user_phone=None, llm=fake)
    assert r.refused and r.text == ""


def test_chat_endpoint_without_key_is_503(client, monkeypatch):
    monkeypatch.setattr(config, "AGENT_ENABLED", False)
    r = client.post("/agent/chat", json={"messages": [{"role": "user", "content": "Привет"}]})
    assert r.status_code == 503 and "недоступен" in r.json()["detail"]


def test_chat_endpoint_with_fake_claude(client, monkeypatch):
    monkeypatch.setattr(config, "AGENT_ENABLED", True)
    fake = FakeClaude([tool_step("salon_info", {"name_or_id": "Сая"}), text_step("Сая Beauty Room работает сегодня с 09:00 до 21:00.")])
    monkeypatch.setattr(runner, "client", lambda: fake)
    r = client.post("/agent/chat", json={"messages": [{"role": "user", "content": "Когда работает Сая?"}], "lang": "ru"}).json()
    assert r["text"].startswith("Сая Beauty Room") and r["tools_used"] == ["salon_info"] and r["proposal"] is None


def test_master_chat_requires_login(client):
    r = client.post("/agent/chat", json={"messages": [{"role": "user", "content": "Мой доход"}], "role": "master"})
    assert r.status_code == 403


# ---------- записи вошедшего клиента и кабинет ----------
from app.agent.tools import Ctx  # noqa: E402
from app.auth import Workspace  # noqa: E402

DEMO_PHONE = "+77015550101"  # демо-клиент с записями


def test_my_bookings_and_cancel_proposal(client):
    s = session_of(client)
    assert tools.my_bookings(s, {}, Ctx())["error"] == "not_signed_in"
    mine = tools.my_bookings(s, {}, Ctx(user_phone=DEMO_PHONE))["bookings"]
    assert mine and all(b["starts_at"] >= "2026-10-21" for b in mine)
    p = tools.propose_cancel(s, {"booking_id": mine[0]["booking_id"]}, Ctx(user_phone=DEMO_PHONE))["proposal"]
    assert p["kind"] == "cancel" and p["booking_id"] == mine[0]["booking_id"] and isinstance(p["deposit_refunded"], bool)
    # чужую запись — нельзя
    assert tools.propose_cancel(s, {"booking_id": mine[0]["booking_id"]}, Ctx(user_phone="+77000000000"))["error"] == "not_found"
    # ничего не отменено
    assert tools.my_bookings(s, {}, Ctx(user_phone=DEMO_PHONE))["bookings"] == mine


def test_reschedule_options_and_proposal(client):
    s = session_of(client)
    ctx = Ctx(user_phone=DEMO_PHONE)
    b = tools.my_bookings(s, {}, ctx)["bookings"][0]
    opts = tools.reschedule_options(s, {"booking_id": b["booking_id"]}, ctx)
    assert opts["free_times"]
    p = tools.propose_reschedule(s, {"booking_id": b["booking_id"], "starts_at": opts["free_times"][0]}, ctx)["proposal"]
    assert p["kind"] == "reschedule" and p["new_starts_at"] == opts["free_times"][0]


def test_master_tools(client):
    s = session_of(client)
    ws = Workspace("salon", salon_id=SAYA)
    assert tools.business_summary(s, {"days": 7}, Ctx())["error"] == "no_dashboard"
    st = tools.business_summary(s, {"days": 7}, Ctx(workspace=ws))
    assert st["bookings_total"] > 0 and st["revenue"] > 0 and len(st["top_services"]) <= 3
    counts = [t["count"] for t in st["top_services"]]
    assert counts == sorted(counts, reverse=True)
    win = tools.empty_windows(s, {"date": "2026-10-23"}, Ctx(workspace=ws))["windows"]
    assert win
    w = win[0]
    hot = tools.propose_hot_slot(s, {"master_id": w["master_id"], "service_id": w["service_id"], "starts_at": w["free_starts"][0]}, Ctx(workspace=ws))["proposal"]
    assert hot["kind"] == "hot_slot" and hot["hot_price"] < hot["price"]
    # мастер чужого кабинета — нельзя
    other = Workspace("private", master_id="b0000000-0000-4000-8000-000000000032")
    assert tools.propose_hot_slot(s, {"master_id": w["master_id"], "service_id": w["service_id"], "starts_at": w["free_starts"][0]}, Ctx(workspace=other))["error"] == "invalid_option"
    lap = tools.lapsed_clients(s, {}, Ctx(workspace=ws))
    assert lap["lapsed"] == 0 or lap["proposal"]["kind"] == "remind"


def test_role_tool_sets(client):
    client_names = {t["name"] for t in tools.tools_for("client", Ctx())}
    master_names = {t["name"] for t in tools.tools_for("master", Ctx())}
    assert {"find_slots", "propose_booking", "my_bookings", "propose_cancel"} <= client_names
    assert "business_summary" in master_names and "propose_booking" not in master_names
    assert client_names | master_names <= set(tools.EXECUTORS)
