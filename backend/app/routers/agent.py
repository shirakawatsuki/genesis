"""ИИ-помощник: POST /agent/chat — ответ Claude на реальных данных сайта."""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..agent.runner import AgentUnavailable, run
from ..agent.tools import Ctx
from ..auth import OptionalUser, workspace_of
from ..database import get_session
from ..errors import fail
from ..schemas import City, Lang

router = APIRouter(prefix="/agent", tags=["ИИ-помощник"])


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=2000)


class ChatIn(BaseModel):
    messages: list[Turn] = Field(min_length=1, max_length=40, description="история диалога, последняя реплика — пользователя")
    role: Literal["client", "master"] = "client"
    city: City = "almaty"
    lang: Lang = "ru"


class ChatOut(BaseModel):
    text: str
    options: list[dict] = Field(description="найденные свободные окна — сайт показывает их карточками")
    proposal: dict | None = Field(description="подготовленное действие (kind: booking | reschedule | cancel | hot_slot | remind); человек подтверждает кнопкой, сайт вызывает обычный API")
    tools_used: list[str]
    refused: bool


@router.post("/chat", response_model=ChatOut, responses={503: {"description": "помощник на сервере не настроен — используйте сценарии сайта"}}, summary="Сообщение помощнику")
def chat(body: ChatIn, session: Annotated[Session, Depends(get_session)], user: OptionalUser):
    if body.messages[-1].role != "user":
        raise fail(422, "Последняя реплика должна быть от пользователя")
    if body.role == "master" and not (user and user.role in ("owner", "master")):
        raise fail(403, "Помощник кабинета доступен после входа салона или мастера")
    try:
        ctx = Ctx(user_phone=user.phone if user else None, workspace=workspace_of(user) if body.role == "master" else None)
        r = run(session, history=[t.model_dump() for t in body.messages], role=body.role, city=body.city, lang=body.lang, user_phone=ctx.user_phone, ctx=ctx)
    except AgentUnavailable as e:
        raise fail(503, f"ИИ-помощник на сервере недоступен: {e}")
    return {"text": r.text, "options": r.options, "proposal": r.proposal, "tools_used": r.tools_used, "refused": r.refused}
