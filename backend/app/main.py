"""
Genesis API. Запуск: uvicorn app.main:app --reload  (документация — http://localhost:8000/docs)
"""
import asyncio
import contextlib
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config, jobs
from .database import Base, engine
from .routers import agent, analytics, promotions, auth, bookings, business, catalog, me, slots, notifications
from .seed import ensure_seeded


async def _jobs_loop() -> None:
    """Напоминания о визитах и push — раз в JOBS_INTERVAL секунд, в отдельном потоке (работа с базой синхронная)."""
    while True:
        await asyncio.to_thread(jobs.run_in_new_session)
        await asyncio.sleep(config.JOBS_INTERVAL)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if config.SEED_ON_START:
        ensure_seeded()
    else:
        Base.metadata.create_all(engine)
    task = asyncio.create_task(_jobs_loop()) if config.JOBS_ENABLED else None
    yield
    if task:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


app = FastAPI(
    title="Genesis API",
    version="0.1.0",
    description="Бэкенд платформы онлайн-записи в салоны красоты и к частным мастерам Алматы и Астаны. "
    "Время — Алматы (+05:00), цены — целые тенге. Ошибки — {\"detail\": \"текст\"}.",
    lifespan=lifespan,
)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_origin_regex=config.CORS_ORIGIN_REGEX or None, allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    """Как у остальных ошибок — одной строкой в detail (фронтенд показывает её пользователю)."""
    first = exc.errors()[0] if exc.errors() else {}
    where = ".".join(str(x) for x in first.get("loc", []) if x not in ("body", "query", "path"))
    return JSONResponse(status_code=422, content={"detail": f"Неверное поле {where}: {first.get('msg', '')}".strip()})


@app.get("/health", tags=["Служебное"])
def health():
    return {"status": "ok"}


app.include_router(catalog.router)
app.include_router(slots.router)
app.include_router(bookings.router)
app.include_router(auth.router)
app.include_router(me.router)
app.include_router(business.router)
app.include_router(agent.router)
app.include_router(notifications.router)
app.include_router(analytics.router)
app.include_router(promotions.router)
