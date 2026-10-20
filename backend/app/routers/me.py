"""Избранное клиента и заявки с лендинга «Для бизнеса»."""
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import models
from ..auth import CurrentUser
from ..catalog import Catalog
from ..database import get_session
from ..errors import fail
from ..phone import normalize_phone, phone_error
from ..schemas import Master, Salon
from ..timeutil import now_local, to_iso

router = APIRouter(tags=["Клиент"])
SessionDep = Annotated[Session, Depends(get_session)]
Kind = Literal["salon", "master"]


class Favorites(BaseModel):
    salons: list[Salon]
    masters: list[Master]


class LeadIn(BaseModel):
    name: str
    phone: str
    kind: Literal["salon", "private", "home"]
    masters_count: int = 1
    district: str | None = None


class LeadOut(BaseModel):
    id: str
    created_at: str


@router.get("/me/favorites", response_model=Favorites, summary="Избранное")
def favorites(user: CurrentUser, session: SessionDep):
    cat = Catalog(session)
    rows = session.scalars(select(models.Favorite).where(models.Favorite.user_id == user.id).order_by(models.Favorite.created_at.desc())).all()
    return {
        "salons": [cat.salon_out(cat.salons[f.target_id]) for f in rows if f.kind == "salon" and f.target_id in cat.salons],
        "masters": [cat.master_out(cat.masters[f.target_id]) for f in rows if f.kind == "master" and f.target_id in cat.masters],
    }


@router.put("/me/favorites/{kind}/{target_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Добавить в избранное")
def add_favorite(kind: Kind, target_id: str, user: CurrentUser, session: SessionDep):
    if not session.get(models.Salon if kind == "salon" else models.Master, target_id):
        raise fail(404, "Салон не найден" if kind == "salon" else "Мастер не найден")
    if not session.get(models.Favorite, (user.id, kind, target_id)):
        session.add(models.Favorite(user_id=user.id, kind=kind, target_id=target_id, created_at=now_local()))
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/me/favorites/{kind}/{target_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Убрать из избранного")
def remove_favorite(kind: Kind, target_id: str, user: CurrentUser, session: SessionDep):
    session.execute(delete(models.Favorite).where(models.Favorite.user_id == user.id, models.Favorite.kind == kind, models.Favorite.target_id == target_id))
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/leads", response_model=LeadOut, status_code=status.HTTP_201_CREATED, tags=["Для бизнеса"], summary="Заявка на подключение")
def create_lead(body: LeadIn, session: SessionDep):
    if len(body.name.strip()) < 2:
        raise fail(422, "Укажите название салона или имя")
    if phone_error(body.phone):
        raise fail(422, "Укажите телефон в формате +7 7XX XXX XX XX")
    if not 1 <= body.masters_count <= 500:
        raise fail(422, "Число мастеров — от 1 до 500")
    lead = models.Lead(id=str(uuid.uuid4()), name=body.name.strip(), phone=normalize_phone(body.phone), kind=body.kind, masters_count=body.masters_count, district=body.district, created_at=now_local())
    session.add(lead)
    session.commit()
    return {"id": lead.id, "created_at": to_iso(lead.created_at)}
