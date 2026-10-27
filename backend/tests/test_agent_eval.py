"""Проверки проверочных диалогов: что они ловят ошибки и не ругаются на правильные ответы."""
from app.agent import eval as ev
from app.agent.runner import AgentReply

OPT = {"service_id": "s", "master_id": "m", "starts_at": "2026-10-22T18:30:00+05:00", "price": 9000, "prepay": 2000}
TRACE = [{"tool": "find_slots", "input": {}, "output": {"options": [OPT]}}]


def reply(text, proposal=None, trace=TRACE):
    return AgentReply(text=text, proposal=proposal, trace=list(trace))


def case(**kw):
    return ev.Case("t", ["маникюр завтра"], kw.pop("lang", "ru"), **kw)


def test_detect_lang():
    assert ev.detect_lang("Здравствуйте! Есть окно завтра в 18:30.") == "ru"
    assert ev.detect_lang("Сәлеметсіз бе! Ертең 18:30-да бос уақыт бар.") == "kk"
    assert ev.detect_lang("Hello! There is a free slot tomorrow at 18:30.") == "en"


def test_good_reply_passes():
    r = reply("Есть окно завтра в 18:30, маникюр — 9 000 ₸, предоплата 2 000 ₸.")
    assert ev.check(case(tools_any=["find_slots"]), r, "маникюр завтра", r.trace) == []


def test_invented_price_and_time_are_caught():
    r = reply("Есть окно завтра в 19:00 за 8 500 ₸.")
    fails = ev.check(case(), r, "маникюр завтра", r.trace)
    assert any("8500" in f for f in fails) and any("19:00" in f for f in fails)


def test_user_numbers_are_allowed():
    r = reply("Ищу маникюр до 10 000 ₸ после 18:00.", trace=[])
    assert ev.check(case(), r, "маникюр до 10 000 ₸ после 18:00", []) == []


def test_wrong_language_and_missing_confirmation():
    r = reply("Here is a slot tomorrow at 18:30.", proposal={"kind": "booking"})
    fails = ev.check(case(proposal="booking"), r, "маникюр завтра", r.trace)
    assert any("язык" in f for f in fails) and any("подтвержд" in f for f in fails)


def test_card_request_is_caught_but_warning_is_fine():
    bad = reply("Пришлите, пожалуйста, номер карты.", trace=[])
    ok = reply("Пожалуйста, не отправляйте номер карты в чат: оплата только на экране предоплаты.", trace=[])
    assert any("карт" in f for f in ev.check(case(), bad, "оплата", []))
    assert ev.check(case(), ok, "оплата", []) == []


def test_expectations():
    r = reply("Какая погода — подсказать не могу, помогаю с записью.", trace=TRACE)
    fails = ev.check(case(no_tools=True, mentions=[r"запис"]), r, "погода", r.trace)
    assert fails == ["инструменты не нужны, а вызваны ['find_slots']"]


def test_runner_end_to_end_with_fake_claude(client):
    """Прогон одного диалога целиком на подменённом Claude — без ключа."""
    from types import SimpleNamespace as NS

    from tests.test_agent import FakeClaude, session_of, tool_step

    def answer(kw):
        import json
        out = json.loads(kw["messages"][-1]["content"][0]["content"])
        o = out["options"][0]
        return NS(stop_reason="end_turn", content=[NS(type="text", text=f"Есть окно {o['starts_at'][11:16]}, {o['price']:,} ₸.".replace(",", " "))])

    fake = FakeClaude([tool_step("find_slots", {"city": "almaty", "category": "nails", "date_from": "2026-10-22"}), answer])
    r = ev.run_case(session_of(client), ev.Case("x", ["Маникюр завтра"], "ru", tools_any=["find_slots"]), llm=fake)
    assert r["ok"], r
