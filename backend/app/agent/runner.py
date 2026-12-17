"""
Цикл помощника: Claude отвечает, при необходимости вызывает инструменты (tools.py), сервер выполняет их
на реальной базе и возвращает результаты, пока Claude не закончит ответ.

История от сайта приходит текстом (реплики пользователя и помощника); результаты инструментов живут
только внутри одного запроса, а карточки вариантов возвращаются сайту отдельно (options / proposal).
"""
import json
import logging
from dataclasses import dataclass, field

import anthropic
from sqlalchemy.orm import Session

from .. import config
from ..timeutil import now_local
from .prompt import MASTER_RULES, RULES, context_block
from .tools import EXECUTORS, Ctx, tools_for

log = logging.getLogger("genesis.agent")

MAX_STEPS = 6  # вызовов модели на одно сообщение пользователя
MAX_HISTORY = 20  # последних реплик из истории


class AgentUnavailable(Exception):
    """Ключа нет или Claude недоступен — сайт переключается на свои сценарии."""


@dataclass
class AgentReply:
    text: str
    options: list[dict] = field(default_factory=list)
    proposal: dict | None = None
    tools_used: list[str] = field(default_factory=list)
    refused: bool = False
    # что вызывал и что получил — для проверочных диалогов (app/agent/eval.py) и отладки
    trace: list[dict] = field(default_factory=list)


_client: anthropic.Anthropic | None = None


def client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        _client = anthropic.Anthropic(timeout=60.0, max_retries=2)
    return _client


def _system(role: str, ctx: str) -> list[dict]:
    rules = RULES if role == "client" else RULES + "\n\n" + MASTER_RULES
    # правила одинаковы для всех запросов — кэшируются; дата и пользователь — после точки кэша
    return [{"type": "text", "text": rules, "cache_control": {"type": "ephemeral"}}, {"type": "text", "text": ctx}]


def _for_model(out: dict) -> dict:
    """Номера клиентов модели не нужны: они уходят сайту в proposal, а в запрос к ИИ — нет."""
    prop = out.get("proposal")
    if isinstance(prop, dict) and "phones" in prop:
        return {**out, "proposal": {k: v for k, v in prop.items() if k != "phones"}}
    return out


def run(session: Session, *, history: list[dict], role: str, city: str, lang: str, user_phone: str | None, ctx: Ctx | None = None, llm=None) -> AgentReply:
    """history — [{role: user|assistant, content: str}], последняя реплика — пользователя."""
    if llm is None:
        if not config.AGENT_ENABLED:
            raise AgentUnavailable("ANTHROPIC_API_KEY или AGENT_MODEL не заданы")
        llm = client()
    now = now_local()
    system = _system(role, context_block(today=now.date().isoformat(), now_time=now.strftime("%H:%M"), city=city, role=role, lang=lang, user_phone=user_phone))
    messages: list[dict] = [{"role": m["role"], "content": m["content"]} for m in history[-MAX_HISTORY:]]
    reply = AgentReply(text="")
    ctx = ctx or Ctx(user_phone=user_phone)
    tools = tools_for(role, ctx)

    for _ in range(MAX_STEPS):
        try:
            response = llm.beta.messages.create(
                model=config.AGENT_MODEL,
                max_tokens=16000,
                system=system,
                tools=tools,
                messages=messages,
                # быстрые ответы в чате; глубина рассуждения настраивается
                output_config={"effort": config.AGENT_EFFORT},
                # если фильтры безопасности модели откажут, запрос повторит рекомендованная модель
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.AuthenticationError as e:
            raise AgentUnavailable("неверный ключ API") from e
        except anthropic.RateLimitError as e:
            raise AgentUnavailable("лимит запросов") from e
        except anthropic.APIStatusError as e:
            log.warning("agent API error %s: %s", e.status_code, e.message)
            raise AgentUnavailable(f"ошибка API {e.status_code}") from e
        except anthropic.APIConnectionError as e:
            raise AgentUnavailable("нет связи с API") from e

        if response.stop_reason == "refusal":
            reply.refused = True
            return reply

        tool_uses = [b for b in response.content if b.type == "tool_use"]
        if response.stop_reason != "tool_use" or not tool_uses:
            reply.text = "".join(b.text for b in response.content if b.type == "text").strip()
            return reply

        # весь ответ (с блоками рассуждений и вызовами) возвращается модели без изменений
        messages.append({"role": "assistant", "content": response.content})
        results = []
        for tu in tool_uses:
            reply.tools_used.append(tu.name)
            try:
                out = EXECUTORS[tu.name](session, dict(tu.input), ctx) if tu.name in EXECUTORS else {"error": "unknown_tool"}
                is_error = "error" in out
            except Exception as e:  # noqa: BLE001 — ошибка инструмента уходит модели, а не пользователю
                log.exception("tool %s failed", tu.name)
                out, is_error = {"error": "tool_failed", "detail": str(e)[:200]}, True
            if tu.name == "find_slots" and not is_error:
                reply.options = out["options"]
            reply.trace.append({"tool": tu.name, "input": dict(tu.input), "output": out})
            if not is_error and out.get("proposal"):
                reply.proposal = out["proposal"]
            results.append({"type": "tool_result", "tool_use_id": tu.id, "content": json.dumps(_for_model(out), ensure_ascii=False), "is_error": is_error})
        # все результаты — одним сообщением
        messages.append({"role": "user", "content": results})

    reply.text = ""
    return reply
