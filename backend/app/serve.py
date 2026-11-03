"""
Сайт и API по одному адресу — для размещения в интернете (Render и т. п.):
API — под /api, собранный сайт (npm run build:api с VITE_API_URL=/api) — всё остальное.

    uvicorn app.serve:app --host 0.0.0.0 --port $PORT
"""
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .main import app as api

SITE = Path(os.getenv("SITE_DIR", Path(__file__).resolve().parent.parent / "site"))

app = FastAPI(title="Genesis", docs_url=None, redoc_url=None, openapi_url=None, lifespan=api.router.lifespan_context)
app.mount("/api", api)
if (SITE / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=SITE / "assets"), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def site(path: str):
    """Файлы сайта как есть; любой другой путь (/almaty/map, /dashboard…) — index.html, дальше разбирается роутер сайта."""
    f = (SITE / path).resolve()
    if path and f.is_file() and SITE.resolve() in f.parents:
        return FileResponse(f)
    return FileResponse(SITE / "index.html")
