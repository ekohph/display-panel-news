# News Explorer · Node.js + FastAPI

React 화면은 Node.js 서버가 제공하고 API는 FastAPI가 처리합니다. **Vite는 의존성·설정·실행 명령에서 제거했습니다.** React 빌드는 esbuild만 사용합니다.

- [모체 앱 통합 인수인계](./INTEGRATION_HANDOFF.md)
- [DB 인덱싱 및 API 운영](./backend/README.md)

## 처음 실행

Node.js 22.12 이상, Python 3.10 이상. 저장소 루트에서 PowerShell:

```powershell
cd webapp
npm ci
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
./.venv/Scripts/python.exe -m backend.index_data
npm run build
```

첫 Chroma 인덱싱 시 공개 ONNX 임베딩 모델을 내려받고 로컬에서 실행합니다. 기사 본문을 외부 임베딩 API에 전송하지 않습니다. 모델 캐시를 받은 뒤에는 로컬 모델로 인덱싱합니다.

서로 다른 터미널에서 아래 두 서버를 실행합니다.

```powershell
# 터미널 1: webapp/
./.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
# 터미널 2: webapp/
npm start
```

- **화면: http://127.0.0.1:3000/news-explorer/**
- API 문서: http://127.0.0.1:8001/docs
- Node가 `/api/*`를 FastAPI로 전달합니다. 8001에서는 화면을 제공하지 않습니다.
- Linux/macOS는 `.venv/bin/python`을 사용합니다.
- 모체 앱에 연결할 때 Node 서버는 모체의 기존 서버로 대체하고 API 라우터를 기존 FastAPI에 등록합니다.

## 갱신 및 검사

Markdown 변경: `python -m backend.index_data`를 가상환경 Python으로 실행합니다. 이것이 Markdown 파싱과 세 DB 저장을 모두 수행하는 전체 인덱싱 명령입니다. `npm run index`도 같은 전체 인덱싱을 실행합니다. `npm run parse`는 중간 JSON만 만드는 진단용 명령입니다.

화면 변경: `npm run build` 후 브라우저 새로고침. 코드 자동 반영용 개발 서버는 없습니다. API 코드 변경은 FastAPI 재시작이 필요합니다. 데이터만 갱신하면 API 재시작 없이 새 snapshot을 읽습니다.

```powershell
npm run parse
npm run build
npm test
./.venv/Scripts/python.exe -m unittest backend.test_api
```

원본은 summaries/의 56개 파일, 247개 기사 섹션(2026-05-24~2026-11-25)입니다. SQLite는 기사·조직·분류 기준 저장소, DuckDB는 월/분류/조직 집계, Chroma는 벡터 검색을 담당합니다. UI 검색은 `BOE glass`처럼 공백·쉼표·+로 구분한 조건을 모두 만족하는 기사를 찾습니다. 조직/기술 별칭(BOE/징둥팡, glass/유리)을 인식하며, `"LG Display"`처럼 따옴표로 이름을 묶을 수 있습니다. 의미 검색 API `/api/news-explorer/search`는 별도입니다.

지도는 구 전체에 점을 배치하고 공동 등장 관계에 따라 느슨한 군집을 만듭니다. 드래그로 회전하고, 점을 클릭하면 기사 카드가 열립니다. 뒤쪽 점과 라벨은 깊이에 따라 흐리거나 숨겨지며 앞으로 돌리면 확인할 수 있습니다. `전체 보기`는 각도·배율을 초기화합니다. 구면 배치에는 Chroma 임베딩을 사용하지 않습니다.

GitHub Actions는 테스트와 프런트 빌드만 수행하며 배포하지 않습니다. `data/`, `.venv/`, `dist/`, `src/generated/`는 생성물이므로 Git에 포함하지 않습니다.
