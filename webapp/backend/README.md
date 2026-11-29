# DB 인덱싱 및 FastAPI 운영

## 구성

- Node.js: 3000 포트, React 정적 화면과 API 프록시
- FastAPI: 8001 포트, API만 제공
- SQLite: 기사 원문/태그/조직/출처/본문 해시의 기준 저장소
- DuckDB: SQLite에서 만든 분석 스냅샷, 월·분류·조직별 집계
- Chroma: article_id와 문서/임베딩/월 metadata를 가진 검색 인덱스

전체 실행 명령은 [webapp README](../README.md)를 참고합니다. Vite는 사용하지 않습니다.

## 데이터 흐름과 갱신

```text
summaries/**/*.md
 → Node Markdown 파서 (중간 atlas.json)
 → Python backend.index_data
 → 새 버전 디렉터리의 SQLite → DuckDB → Chroma
 → 모두 성공하면 current.json을 원자적으로 교체
 → API가 해당 버전 DB 조회
```

`webapp/`에서 `.venv/Scripts/python.exe -m backend.index_data`를 실행합니다. 기본 저장 위치는 `webapp/data/`이며 `NEWS_DATA_DIR` 환경 변수로 인덱서와 API 모두 같은 절대 경로를 지정합니다.

각 버전 폴더에는 `articles.sqlite3`, `analytics.duckdb`, `chroma/`가 있습니다. 현재는 전체 snapshot 재생성 방식으로 추가·수정·삭제를 반영합니다. 변경분만 재임베딩하는 최적화는 아직 없습니다. 기사 ID는 동일 제목/첫 출처/브리핑일 기준으로 유지됩니다.

새 버전 생성 실패 시 기존 current.json은 그대로 유지됩니다. 이전 버전은 진행 중인 조회를 위해 자동 삭제하지 않습니다. 동시 인덱싱은 index.lock으로 차단합니다. 강제 종료로 lock이 남으면 해당 프로세스가 종료되었는지 확인한 뒤 운영자가 제거합니다. 이전 DB 버전은 사용 중인 서버를 종료한 상태에서 필요에 따라 정리합니다.

서버는 JSON을 원본 데이터로 읽지 않습니다. atlas API는 SQLite, analytics API는 DuckDB, search API는 Chroma를 조회하고 SQLite 기사로 결과를 연결합니다. JSON은 파서 전달물 및 활성 snapshot manifest에만 사용합니다.

## API

| 경로 | 기능 |
| --- | --- |
| GET `/api/news-explorer/atlas` | SQLite의 전체 기사·분류; 기존 React 계약 유지 |
| GET `/api/news-explorer/health` | SQLite 조회 상태·활성 버전·기사 수 |
| GET `/api/news-explorer/analytics` | DuckDB 월별/기술 분류별/조직별 집계 |
| GET `/api/news-explorer/search?q=OLED&limit=5&months=2026-11` | Chroma 벡터 검색; months 반복 전달 가능 |

health는 모든 벡터를 점검하는 무결성 검사는 아닙니다. 세 DB 생성 완료 여부는 publish 시 검증하며, 별도 저장소 손상은 해당 endpoint가 503으로 보고합니다. search의 distance는 확률이 아닙니다.

## 임베딩과 배포

기본 모델은 Chroma의 로컬 ONNX `all-MiniLM-L6-v2`입니다. 최초 실행에 모델 다운로드가 필요하며 이후 로컬 추론합니다. 유료 API 키는 필요 없습니다. 영어 중심 모델이라 한국어 자연어 의미 검색의 품질은 제한적입니다. 한국어 서비스 품질을 높이려면 다국어 임베딩 모델로 교체 후 전체 재인덱싱해야 합니다. 긴 기사 전체의 모든 문맥을 보존하는 문단별 chunk 검색은 아직 아닙니다.

Node는 `API_ORIGIN`(기본 http://127.0.0.1:8001), `PORT`(3000), `HOST`(127.0.0.1)를 받습니다. API 오류는 JSON 502 또는 원래 API 상태로 전달하며 HTML index fallback을 하지 않습니다.

FastAPI는 로컬 Persistent Chroma를 사용합니다. 운영 다중 워커/다중 호스트로 확장할 때는 Chroma 서버 모드와 공유 저장소 운영을 별도로 설계합니다. DuckDB 스냅샷은 읽기 전용으로 열어 쓰기 충돌을 피합니다.

모체 FastAPI에는 `app.include_router(create_router(Path('/srv/news/data')))`를 등록합니다. 기존 인증 dependencies를 적용하고 모체 Node 서버에서 `/api/news-explorer/*`를 연결합니다. 같은 origin이므로 별도 CORS가 필요 없습니다. API는 임의 파일 경로나 임의 SQL을 입력받지 않습니다.

## 검증

Node 테스트는 API HTML 오응답, 정적 파일 제공, API 프록시 상태·실패와 기존 필터를 검사합니다. Python 테스트는 실제 SQLite/DuckDB/Chroma 저장, 추가 버전 반영, 삭제·수정, publish 실패 시 이전 버전 유지, 검색 결과 기사 연결을 검증합니다. 자동 테스트에서는 작은 결정적 테스트 임베딩을 사용하므로 외부 모델 다운로드가 필요 없습니다. 실제 데이터 인덱싱에는 로컬 ONNX 모델을 사용합니다.
