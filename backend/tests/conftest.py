"""
Тесты идут на отдельной SQLite-базе с демо-данными и «замороженным» временем:
записи сдвинуты на SEED_DAY, «сейчас» — SEED_DAY 08:00 по Алматы.
"""
import os
import shutil
from datetime import date, datetime

# приложение не должно трогать рабочую базу: свой движок подменяется в фикстуре client
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SEED_ON_START"] = "0"
os.environ["JOBS_ENABLED"] = "0"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app import timeutil  # noqa: E402
from app.database import Base, get_session, make_engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import load_seed, seed  # noqa: E402

SEED_DAY = date(2026, 10, 21)  # среда
NOW = datetime(2026, 10, 21, 8, 0)


@pytest.fixture(scope="session")
def template_db(tmp_path_factory):
    """База с демо-данными создаётся один раз, каждый тест получает свою копию."""
    path = tmp_path_factory.mktemp("seed") / "template.db"
    engine = make_engine(f"sqlite:///{path}")
    Base.metadata.create_all(engine)
    with sessionmaker(bind=engine)() as s:
        seed(s, load_seed(), on=SEED_DAY)
    engine.dispose()
    return path


@pytest.fixture()
def client(tmp_path, template_db):
    db = tmp_path / "test.db"
    shutil.copy(template_db, db)
    engine = make_engine(f"sqlite:///{db}")
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def session_override():
        with Session() as s:
            yield s

    timeutil.freeze(NOW)
    app.dependency_overrides[get_session] = session_override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    timeutil.freeze(None)
    engine.dispose()


OWNER_PHONE = "+77010000002"


def login(client, phone: str) -> dict:
    """Вход по коду (в демо код приходит в ответе) → заголовок Authorization."""
    code = client.post("/auth/code", json={"phone": phone}).json()["demo_code"]
    token = client.post("/auth/verify", json={"phone": phone, "code": code}).json()["token"]
    return {"Authorization": f"Bearer {token}"}
