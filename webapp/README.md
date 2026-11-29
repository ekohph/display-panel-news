# News Explorer · React + FastAPI

전체 뉴스 summary를 기술 키워드 또는 조직 기준으로 탐색하는 웹앱입니다. 상단 분류, 월별 체크박스, 검색, 점/선의 기사 카드와 상세를 제공합니다.

- [현재 구현과 모체 앱 통합 인수인계](./INTEGRATION_HANDOFF.md)
- [FastAPI 설치·실행 안내](./backend/README.md)

## 실행

Node.js 22.12 이상, Python 3.10 이상. 저장소 루트 기준 PowerShell:

```powershell
cd webapp
npm ci
npm run build
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
./.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
```

화면: http://127.0.0.1:8001/news-explorer/ · API 문서: http://127.0.0.1:8001/docs

개발 시 API를 실행한 상태에서 다른 터미널의 webapp/에서 `npm run dev`를 실행합니다. Vite(5173)가 API를 8001로 프록시합니다. Linux/macOS에서는 `.venv/bin/python`을 사용합니다.

## 데이터 갱신

`../summaries/`의 Markdown이 원본이며 `atlas.config.json`의 `month`는 `all`입니다. 현재 56개 파일, 247개 기사 섹션(2026-05-24~2026-11-25)을 읽습니다. 일반 URL과 Markdown 링크를 모두 지원합니다.

`npm run index`로 `src/generated/atlas.json`을 다시 생성합니다. dev/build도 인덱싱을 선행합니다. FastAPI는 JSON을 읽고 React는 API 응답을 표시합니다. API 재시작은 필요 없지만 열린 화면은 새로고침해야 갱신됩니다.

날짜는 브리핑일이고 집계는 기사 섹션 단위입니다. 모든 원문 기사의 완전한 중복 제거는 아닙니다. 조직·기술은 규칙 기반 추출이며 선은 같은 기사에 함께 나온 관계입니다. 의미 유사도나 기업 거래를 뜻하지 않습니다. Chroma/DuckDB는 아직 연결하지 않았습니다.

## 검증과 배포

```powershell
npm test
npm run build
./.venv/Scripts/python.exe -m unittest backend.test_api
```

Node 11개, API 3개 테스트가 있습니다. GitHub Actions는 테스트·빌드 후 dist를 아티팩트로 보관하며 서비스 배포는 하지 않습니다. 서버 배포에는 Python 코드와 생성 인덱스도 필요합니다. dist, generated JSON, .venv, node_modules는 Git에 포함하지 않습니다. 기존 Sites 사이트와 Streamlit 앱은 별도입니다.
