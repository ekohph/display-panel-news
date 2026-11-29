"""Run from webapp/: python -m uvicorn backend.main:app --port 8001."""

import json
import logging
import os
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException, Response
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ValidationError

APP_ROOT = Path(__file__).resolve().parents[1]
logger = logging.getLogger(__name__)


class Link(BaseModel):
    label: str
    url: str


class Tag(BaseModel):
    cat: str
    group: str


class Article(BaseModel):
    id: str
    date: str
    title: str
    text: str
    links: list[Link]
    tags: list[Tag]
    sourceLabels: list[str] = []


class Atlas(BaseModel):
    month: str
    files: list[str]
    taxonomy: dict[str, list[str]]
    articles: list[Article]


def create_router(data_path: Path | None = None) -> APIRouter:
    """Include this router in a host FastAPI app; apply host auth dependencies there."""
    path = Path(data_path or os.environ.get(
        "NEWS_ATLAS_DATA", APP_ROOT / "src/generated/atlas.json"
    )).resolve()
    router = APIRouter(prefix="/api/news-explorer", tags=["News Explorer"])

    def read_atlas() -> Atlas:
        # The indexer atomically replaces this file. Read on request so successful
        # reindexing is visible without restarting the API process.
        try:
            return Atlas.model_validate_json(path.read_text(encoding="utf-8"))
        except (OSError, UnicodeError, ValidationError, json.JSONDecodeError):
            logger.exception("News Explorer index is unavailable")
            raise HTTPException(
                status_code=503,
                detail="뉴스 인덱스를 읽을 수 없습니다. 서버에서 npm run index를 실행해 주세요.",
            ) from None

    @router.get("/atlas", response_model=Atlas)
    def atlas(response: Response) -> Atlas:
        response.headers["Cache-Control"] = "no-store"
        return read_atlas()

    @router.get("/health")
    def health() -> dict:
        data = read_atlas()
        return {"status": "ok", "month": data.month, "articles": len(data.articles)}

    return router


def create_app(data_path: Path | None = None, dist_path: Path | None = None) -> FastAPI:
    application = FastAPI(title="News Explorer API", version="1.0.0")
    application.include_router(create_router(data_path))
    dist = Path(dist_path or APP_ROOT / "dist")
    if (dist / "index.html").is_file():
        application.mount("/news-explorer", StaticFiles(directory=dist, html=True), name="explorer")

        @application.get("/", include_in_schema=False)
        def home():
            return RedirectResponse("/news-explorer/")

    return application


app = create_app()
