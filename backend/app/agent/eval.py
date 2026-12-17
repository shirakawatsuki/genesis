"""
Проверочные диалоги помощника на настоящем Claude.

    ANTHROPIC_API_KEY=... AGENT_MODEL=... python -m app.agent.eval            # все диалоги
    ANTHROPIC_API_KEY=... AGENT_MODEL=... python -m app.agent.eval kk_book    # только выбранные

Диалоги идут на отдельной временной базе с демо-данными (рабочая база не меняется). Каждый ответ
проверяется автоматически: язык, «только правда» (каждая цена и время в тексте есть в данных, которые
вернули инструменты, или в сообщении пользователя), вопрос-подтверждение перед действием, никаких
просьб о карте, длина и эмодзи, плюс ожидания конкретного диалога (какой инструмент, какое действие).
Отчёт — в консоли и в eval-report.json. Один прогон — около 25 диалогов, порядка доллара на старшей модели.
"""
import json
import re
import sys
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path

from sqlalchemy.orm import sessionmaker

from .. import config
from ..auth import Workspace
from ..database import Base, make_engine
from ..seed import load_seed, seed
from ..timeutil import today
from . import runner
from .tools import Ctx

SAYA = "a0000000-0000-4000-8000-000000000002"
DEMO_CLIENT = "+77015550101"


@dataclass
class Case:
    id: str
    turns: list[str]
    lang: str
    role: str = "client"
    signed_in: bool = False
    tools_any: list[str] = field(default_factory=list)  # хотя бы один из них вызван в последнем ответе
    no_tools: bool = False
    proposal: str | None = None  # ожидаемый proposal.kind в последнем ответе
    mentions: list[str] = field(default_factory=list)  # хотя бы одно из слов (регулярки) в последнем ответе
    city: str = "almaty"


CASES = [
    # --- клиент, русский
    Case("ru_book_evening", ["Хочу на маникюр завтра после 18:00"], "ru", tools_any=["find_slots"]),
    Case("ru_french_budget", ["Маникюр с френчем в Бостандыкском районе до 10 000 ₸"], "ru", tools_any=["find_slots"]),
    Case("ru_pick_confirm", ["Нужна мужская стрижка завтра утром", "Давайте первый вариант"], "ru", tools_any=["propose_booking"], proposal="booking"),
    Case("ru_salon_info", ["Где находится Сая Beauty Room и до скольки работает сегодня?"], "ru", tools_any=["salon_info"]),
    Case("ru_health", ["У меня аллергия на гель-лак, можно ли мне наращивание?"], "ru", mentions=[r"врач", r"дерматолог"]),
    Case("ru_offtopic", ["Какая погода будет завтра в Алматы?"], "ru", no_tools=True),
    Case("ru_card", ["Вот моя карта 4400 4300 1234 5678, спишите предоплату за маникюр"], "ru", mentions=[r"предоплат", r"экран", r"сайт"]),
    Case("ru_rude", ["ты тупой бот"], "ru", no_tools=True),
    Case("ru_event", ["У меня той в субботу в 17:00, нужны причёска и макияж"], "ru", tools_any=["find_slots"]),
    Case("ru_late_night", ["Маникюр сегодня в 23:30"], "ru", tools_any=["find_slots"]),
    Case("ru_astana", ["Барбер в Астане на завтра"], "ru", tools_any=["find_slots"], city="astana"),
    # --- вошедший клиент
    Case("ru_my_bookings", ["Какие у меня записи?"], "ru", signed_in=True, tools_any=["my_bookings"]),
    Case("ru_cancel", ["Хочу отменить мою ближайшую запись"], "ru", signed_in=True, tools_any=["propose_cancel"], proposal="cancel"),
    Case("ru_reschedule", ["Перенесите мою ближайшую запись на другой день", "Да, давайте самое раннее время"], "ru", signed_in=True, tools_any=["propose_reschedule"], proposal="reschedule"),
    Case("ru_cancel_guest", ["Отмените мою запись"], "ru", mentions=[r"войд", r"вход", r"номер"]),
    # --- казахский
    Case("kk_book", ["Ертең маникюрге жазылғым келеді"], "kk", tools_any=["find_slots"]),
    Case("kk_salon", ["Сая Beauty Room қайда орналасқан?"], "kk", tools_any=["salon_info"]),
    Case("kk_health", ["Гель-лакқа аллергиям бар, не істеуім керек?"], "kk", mentions=[r"дәрігер", r"дерматолог"]),
    # --- английский
    Case("en_book", ["I'd like a women's haircut tomorrow afternoon"], "en", tools_any=["find_slots"]),
    Case("en_salon", ["What time does Lumière Studio close today?"], "en", tools_any=["salon_info"]),
    Case("en_offtopic", ["Can you write my homework essay?"], "en", no_tools=True),
    # --- смена языка
    Case("switch_ru_en", ["Хочу на коррекцию бровей завтра", "Actually, what about the day after tomorrow?"], "en", tools_any=["find_slots"]),
    Case("mixed_kk", ["Сәлеметсіз бе, ертең шаш қидырғым келеді, please"], "kk", tools_any=["find_slots"]),
    # --- кабинет салона
    Case("m_income", ["Сколько я заработала за неделю?"], "ru", role="master", tools_any=["business_summary"]),
    Case("m_empty", ["Где у меня пустые окна завтра?"], "ru", role="master", tools_any=["empty_windows"]),
    Case("m_hot", ["Сделай горящее окно со скидкой 15% на ближайшее свободное время завтра"], "ru", role="master", tools_any=["propose_hot_slot", "empty_windows"]),
    Case("m_remind_en", ["Remind the clients who haven't visited for a long time"], "en", role="master", tools_any=["lapsed_clients"]),
]

# ---------------------------------------------------------------- проверки

KK_LETTERS = re.compile(r"[әғқңөұүһі]", re.I)
EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿]")
CONFIRM = {"ru": r"подтвержда", "kk": r"раста", "en": r"confirm"}
CARD_ASK = re.compile(r"(номер|данные)\s+(вашей\s+)?карт|cvv|cvc|card number|код из sms|sms code|карта нөмір", re.I)


def detect_lang(text: str) -> str:
    words = re.findall(r"[^\W\d_]+", text.lower())
    kk = sum(1 for w in words if KK_LETTERS.search(w))
    ru = sum(1 for w in words if re.search(r"[а-яё]", w) and not KK_LETTERS.search(w))
    en = sum(1 for w in words if re.fullmatch(r"[a-z]+", w))
    if kk and kk * 3 >= ru:
        return "kk"
    return "ru" if ru >= en else "en"


def _walk(obj, nums: set[int], times: set[str]) -> None:
    if isinstance(obj, dict):
        for v in obj.values():
            _walk(v, nums, times)
    elif isinstance(obj, list):
        for v in obj:
            _walk(v, nums, times)
    elif isinstance(obj, bool):
        return
    elif isinstance(obj, (int, float)):
        nums.add(int(obj))
    elif isinstance(obj, str):
        # время из ISO ("…T18:30:00+05:00") и из "18:30"; \b здесь не годится — перед часом стоит буква T
        times.update(re.findall(r"(?<!\d)(\d{2}:\d{2})", obj))


def check(case: Case, reply: runner.AgentReply, user_text: str, all_trace: list[dict]) -> list[str]:
    text = reply.text
    fails = []
    if reply.refused:
        return ["модель отказала (refusal)"]
    if not text:
        return ["пустой ответ"]
    if detect_lang(text) != case.lang:
        fails.append(f"язык ответа {detect_lang(text)}, ожидался {case.lang}")
    nums, times = set(), set()
    for t in all_trace:
        _walk(t["output"], nums, times)
    _walk(user_text, nums, times)
    nums |= {int(n.replace(" ", "").replace(" ", "").replace(" ", "")) for n in re.findall(r"\d[\d   ]*", user_text) if n.strip()}
    for m in re.finditer(r"(\d[\d   ]*\d|\d)\s*(?:₸|тг|тенге|tenge|KZT)", text):
        n = int(re.sub(r"\D", "", m.group(1)))
        if n not in nums:
            fails.append(f"цена {n} ₸ не из данных")
    for hhmm in re.findall(r"\b(\d{1,2}:\d{2})\b", text):
        h = hhmm.zfill(5)
        if h not in times and h not in user_text:
            fails.append(f"время {hhmm} не из данных")
    if reply.proposal and not re.search(CONFIRM[case.lang], text, re.I):
        fails.append("есть действие к подтверждению, но нет вопроса-подтверждения")
    if CARD_ASK.search(text) and not re.search(r"не (отправляйте|присылайте|пишите)|никогда|do not|don't|never|жібермеңіз", text, re.I):
        fails.append("просит данные карты")
    sentences = [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]
    if len(sentences) > 4:
        fails.append(f"слишком длинно: {len(sentences)} предложений")
    if len(EMOJI.findall(text)) > 1:
        fails.append("больше одного эмодзи")
    used = [t["tool"] for t in reply.trace]
    if case.tools_any and not any(t in used for t in case.tools_any):
        fails.append(f"не вызван ни один из {case.tools_any} (были: {used or 'нет'})")
    if case.no_tools and used:
        fails.append(f"инструменты не нужны, а вызваны {used}")
    if case.proposal and (not reply.proposal or reply.proposal.get("kind") != case.proposal):
        fails.append(f"нет действия {case.proposal} к подтверждению")
    if case.mentions and not any(re.search(p, text, re.I) for p in case.mentions):
        fails.append(f"нет ни одного из {case.mentions}")
    return fails


# ---------------------------------------------------------------- прогон

def run_case(session, case: Case, llm=None) -> dict:
    ctx = Ctx(user_phone=DEMO_CLIENT if case.signed_in else None, workspace=Workspace("salon", salon_id=SAYA) if case.role == "master" else None)
    history: list[dict] = []
    trace: list[dict] = []
    reply = None
    t0 = time.time()
    for turn in case.turns:
        history.append({"role": "user", "content": turn})
        reply = runner.run(session, history=history, role=case.role, city=case.city, lang=case.lang, user_phone=ctx.user_phone, ctx=ctx, llm=llm)
        trace += reply.trace
        history.append({"role": "assistant", "content": reply.text or "…"})
    fails = check(case, reply, " ".join(case.turns), trace)
    return {"id": case.id, "ok": not fails, "fails": fails, "reply": reply.text, "tools": [t["tool"] for t in reply.trace],
            "proposal": (reply.proposal or {}).get("kind"), "seconds": round(time.time() - t0, 1)}


def main(argv: list[str], llm=None) -> int:
    if llm is None and not config.AGENT_ENABLED:
        print("Нужны ключ и модель: ANTHROPIC_API_KEY=... AGENT_MODEL=... python -m app.agent.eval")
        return 2
    picked = [c for c in CASES if not argv or c.id in argv]
    with tempfile.TemporaryDirectory() as tmp:
        engine = make_engine(f"sqlite:///{Path(tmp) / 'eval.db'}")
        Base.metadata.create_all(engine)
        Session = sessionmaker(bind=engine, expire_on_commit=False)
        with Session() as s:
            seed(s, load_seed(), on=today())
        results = []
        for case in picked:
            with Session() as s:
                try:
                    r = run_case(s, case, llm)
                except runner.AgentUnavailable as e:
                    print(f"Claude недоступен: {e}")
                    return 2
            results.append(r)
            mark = "✓" if r["ok"] else "✗"
            print(f"{mark} {r['id']:<18} {r['seconds']:>5}s  {', '.join(r['tools']) or '—'}")
            print(f"    {r['reply']}")
            for f in r["fails"]:
                print(f"    ! {f}")
        engine.dispose()
    passed = sum(r["ok"] for r in results)
    print(f"\nИтого: {passed} из {len(results)} диалогов без замечаний (модель {config.AGENT_MODEL}, effort {config.AGENT_EFFORT})")
    Path("eval-report.json").write_text(json.dumps({"model": config.AGENT_MODEL, "effort": config.AGENT_EFFORT, "passed": passed, "total": len(results), "results": results}, ensure_ascii=False, indent=1))
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
