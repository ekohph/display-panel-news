from pathlib import Path
import logging
import sqlite3
from fastapi import APIRouter, FastAPI, HTTPException, Query, Response
from pydantic import BaseModel
from backend import storage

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
    taxonomy: dict[str,list[str]]
    articles: list[Article]

def create_router(data_dir: Path | None = None) -> APIRouter:
    root = Path(data_dir) if data_dir else storage.data_root()
    router = APIRouter(prefix='/api/news-explorer', tags=['News Explorer'])
    def run(operation, *args):
        try:
            return operation(root, *args)
        except Exception:
            logger.exception('News Explorer storage error')
            raise HTTPException(503, '뉴스 저장소를 읽을 수 없습니다. DB 인덱싱 상태를 확인해 주세요.') from None

    @router.get('/atlas', response_model=Atlas)
    def atlas(response: Response):
        data, manifest = run(storage.read_atlas)
        response.headers['Cache-Control']='no-store'
        response.headers['X-Dataset-Version']=manifest['version']
        return data

    @router.get('/health')
    def health():
        data, manifest = run(storage.read_atlas)
        return {'status':'ok','month':data['month'],'articles':len(data['articles']),'version':manifest['version'],'storage':['sqlite','duckdb','chroma']}

    @router.get('/analytics')
    def analytics():
        return run(storage.analytics)

    @router.get('/search')
    def search(q: str = Query(min_length=1,max_length=500), months: list[str] | None = Query(default=None), limit: int = Query(default=10,ge=1,le=50)):
        if not q.strip():raise HTTPException(422,'검색어를 입력해 주세요.')
        return run(storage.search,q,months,limit)

    return router

def create_app(data_dir: Path | None = None):
    app=FastAPI(title='News Explorer API',version='2.0.0')
    app.include_router(create_router(data_dir))
    return app

app=create_app()
