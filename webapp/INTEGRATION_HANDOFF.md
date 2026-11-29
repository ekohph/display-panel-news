# News Explorer 통합 인수인계

갱신: 2026-11-29 KST. Node + FastAPI + 세 DB, 전체 구면 배치와 조직/기술 복합 검색까지 반영한 현재 구현 명세다. 이전 Vite/JSON 서버 및 앞쪽 반구 전용 배치를 대체한다.

## 목표와 현재 구조

모체 웹앱의 Product Forecast와 나란히 **News Explorer** 메뉴를 추가한다. 모체 앱 자체의 연결은 아직 수행하지 않았다. 이 저장소는 통합 가능한 독립 구현이다.

```text
브라우저 → Node.js :3000
             ├─ /news-explorer/ → esbuild로 빌드한 React 정적 파일
             └─ /api/* → FastAPI :8001
                            ├─ /atlas: SQLite
                            ├─ /analytics: DuckDB
                            └─ /search: Chroma → SQLite 기사
Markdown → Node 파서 → 중간 JSON → Python 인덱서 → 세 DB snapshot
```

**Vite는 완전히 제거했다.** 의존성, config, dev/preview 명령, 클라이언트 환경 변수에 Vite가 없다. Node는 빌드 도구와 화면/API 프록시 서버 역할을 맡고 React는 UI를 맡는다. FastAPI는 API만 제공하며 정적 화면을 제공하지 않는다.

## 실행과 주소

저장소 루트에서 `cd webapp` 후:

```powershell
npm ci
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
npm run index
npm run build
```

각각 다른 터미널에서:

```powershell
./.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
npm start
```

- 사용자 화면: `http://127.0.0.1:3000/news-explorer/`
- API 문서: `http://127.0.0.1:8001/docs`
- 5173 포트는 더 이상 사용하지 않는다. 예전 탭은 새 주소로 바꾼다.
- Linux/macOS 가상환경 경로는 `.venv/bin/python`이다.
- Node 설정: `PORT`, `HOST`, `API_ORIGIN` (기본 3000, 127.0.0.1, http://127.0.0.1:8001)
- 인덱서/API 설정: `NEWS_DATA_DIR` (기본 webapp/data), 양쪽에 같은 위치를 지정한다.
- npm index의 Python 선택: `PYTHON` 환경 변수 → 로컬 .venv → python 명령 순서다.

## 데이터 저장·동기화

원본은 summaries/의 모든 날짜형 Markdown이다. 현재 56개 파일, 247개 기사 섹션(2026-05-24~2026-11-25)을 읽는다. 일반 URL과 Markdown 링크 모두 지원한다. `atlas.config.json`의 month는 all이다. 날짜는 원문 발행일이 아니라 브리핑일이다. 섹션 단위 기사이며 원문 URL 기준 완전 중복 제거는 아니다.

`npm run index`는 파서와 DB 인덱서를 모두 실행한다. `npm run parse`는 중간 JSON만 생성하는 테스트/진단용 명령이다. API는 JSON의 기사 데이터를 직접 읽지 않는다.

SQLite에 articles, article_tags, entities, article_entities, metadata를 저장한다. 기사 payload에는 출처 링크, sourceLabels, sourceFile, contentHash와 추출 조직 정보가 포함된다. DuckDB는 SQLite의 기사/태그/조직 관계를 분석용 테이블로 복사한다. Chroma는 공통 article_id를 ID로 쓰고 문서·임베딩·월 metadata를 저장한다.

현재는 전체 snapshot 재생성 방식이다. 수정/삭제도 새 버전에 반영된다. 세 DB가 모두 성공한 뒤 current.json을 원자적으로 교체하며 실패하면 기존 버전을 계속 사용한다. index.lock은 동시 인덱싱을 막는다. 이전 snapshot은 자동 삭제하지 않는다. 강제 종료 후 lock 제거와 이전 버전 정리는 프로세스/사용 여부 확인 후 운영자가 수행한다.

Chroma 기본 임베딩은 로컬 ONNX all-MiniLM-L6-v2다. 첫 실행에는 공개 모델 다운로드가 필요하며 문서는 외부 임베딩 API로 보내지 않는다. 영어 중심 모델로 한국어 자연어 검색 품질은 제한적이다. 다국어 모델 교체·문단 chunk 검색·변경분만 재임베딩은 후속 개선사항이다. 모델을 바꾸면 전체 인덱스를 다시 만든다.

API는 요청마다 활성 snapshot을 선택한다. 열린 UI의 데이터 갱신은 새로고침이 필요하다. UI는 기본 atlas JSON 응답을 받은 뒤 별칭을 고려한 복합 문자열 필터와 그룹화를 브라우저에서 수행한다. `/search` 의미 검색과 `/analytics` 집계는 구현된 API이며 아직 UI 검색 방식이나 통계 화면에 연결하지 않았다.

## API 계약

- GET `/api/news-explorer/atlas`: month, files, taxonomy, articles. 기사 필드는 id/date/title/text/links/tags/sourceLabels. X-Dataset-Version 헤더 제공.
- GET `/api/news-explorer/health`: 활성 버전과 기사 수, SQLite 읽기 상태. 모든 DB의 상세 무결성 검사는 아니다.
- GET `/api/news-explorer/analytics`: 월/기술분류/조직별 기사 수와 버전.
- GET `/api/news-explorer/search?q=OLED&months=2026-11&limit=5`: Chroma 검색 결과와 SQLite 기사. months 반복 전달 가능. distance는 확률이 아니다.

Node 프록시는 API의 원래 HTTP 상태를 전달하고 연결 실패 시 JSON 502를 반환한다. API 경로를 HTML index로 fallback하지 않는다. 프런트도 Content-Type과 JSON 형식을 확인해 Unexpected token '<' 대신 연결 오류를 안내한다.

## 모체 앱 통합 순서

1. 모체 저장소 지침, 프런트 기술/라우터/버전, Node 서버, 인증, API 경로와 배포 방식을 확인한다.
2. 모체가 React라면 Explorer를 페이지로 옮기고 기존 React 런타임과 빌드 시스템을 사용한다. 이 저장소의 esbuild와 Node 서버를 별도로 중복 실행할 필요는 없다.
3. 모체 사이드바에 News Explorer 메뉴를 만들고 `/news-explorer` 페이지를 연결한다. Explorer 내부 왼쪽 사이드바·별도 전역 헤더를 만들지 않는다.
4. 모체 Node 서버에 정적 페이지 경로와 `/api/news-explorer/*` 프록시를 추가한다. 참고 구현은 server.mjs다.
5. backend 패키지를 모체 Python 패키지에 옮기고 기존 FastAPI에 라우터를 등록한다. 기존 인증 dependencies를 적용한다.

```python
from pathlib import Path
from backend.main import create_router
app.include_router(create_router(Path('/srv/news/data')))
```

6. 생성 DB는 코드와 별도로 배포한다. 최초 배포 시 npm run index를 실행하거나 완성 snapshot과 current.json을 함께 전달한다. 공유 경로에는 인덱서 단일 쓰기 정책을 유지한다.
7. style.css의 전역 선택자와 과거 override를 CSS Modules 또는 기능 루트 범위로 격리한다. 기존 id 기반 상세 이동은 모체 구조에 맞춰 ref로 바꾸는 것이 좋다.
8. 독립 화면은 100dvh 기준이다. 모체 헤더/사이드바가 있으면 모체 콘텐츠 영역의 남은 높이로 조정한다.

현재 Chroma는 PersistentClient 로컬 모드다. 다중 워커/다중 호스트 운영은 Chroma 서버 모드로 전환하는 등 별도 동시성 설계가 필요하다. DuckDB는 버전별 읽기 전용 snapshot으로 열며 요청 중 DB를 수정하지 않는다.

## 유지할 화면과 상호작용

- NEWS EXPLORER → 상단 기술 분류/하위 그룹 → 검색·월 체크박스 → 맵 → 선택 기사 상세 순서.
- PANEL ATLAS 헤더, 날짜·초안 배지, 도움말 버튼, 소개 문장은 없다.
- 분류 이름 아래 작은 개수, 한 줄 배치 우선, 좁은 화면은 가로 스크롤.
- 검색 placeholder: `기술 키워드, 회사명 검색`.
- 월 체크박스는 YYYY-MM, 기본 전체 날짜, 체크한 월의 합집합. 모두 해제하면 0건.
- 검색창 아래 `× Clear All`: 필터·선택·회전 각도/배율 초기화. 기술 키워드/조직 모드는 유지.
- 개수 행 바로 아래 `점을 선택하면 관련 기사들을 볼 수 있습니다.` 표시.
- 모드는 기술 키워드 / 조직. 내부 company 모드는 조직의 기존 식별자다.
- 동일 별칭은 하나의 점, 기사 ID는 각 묶음과 전체 합계에서 중복 제거.
- 조직은 기업·대학·연구기관·정부·특허 관련 기업 등을 포함. 출처 설명만의 명시적 이름도 추출.
- 점 클릭: 최신 최대 3개 기사 카드와 하단 전체 목록. 선 클릭: 공동 기사와 근거. 선은 거래·협력의 증거가 아니다.
- 점은 테두리 없는 radial glow. 애니메이션은 시작 지연 없이 1.5초, 진입/필터 변경 시만 실행.
- 움직임 끄기/다시 펼치기 버튼 없음. 기존 motion 저장값과 기기 reduced-motion 설정 유지.
- 맵은 ResizeObserver로 실제 공간에 맞춰 배치. 첫 화면은 1280×720에서 스크롤 없이 검증. 520px 미만 높이는 최소 높이로 스크롤할 수 있다.
- 비어 있는 상세 영역은 렌더링하지 않고 선택 후 하단에 표시한다. 기사 읽기에는 스크롤 가능.
- 원문 링크 유지, github.com/ekohph 기사 이동 링크 제외. 키보드·Escape·포커스 복귀 유지.

상위 분류는 장비/공정/재료/표시·발광 기술/광학/패키징·모듈/BP/구동/센서/기타·미분류다. 터치는 센서, OLED·MicroLED·MiniLED/LCD는 표시·발광 기술이다. 분류 사전과 키워드 경로를 함께 수정한다. 규칙 기반이라 모든 조직·키워드 추출을 보장하지 않는다.

## 전체 구면 배치와 회전

`src/hemisphere.js`라는 파일명은 이전 구현에서 유지되지만 현재는 구 전체를 사용한다. `sphereLayout(nodes, edges)`가 ID 순서의 결정적인 Fibonacci sphere 초기 좌표를 만들고, 공동 등장 관계의 Jaccard score에 따른 약한 인력과 전체 점 사이 반발력을 적용한다. 매 단계 단위 구면으로 정규화하여 전체 분포와 느슨한 군집을 함께 유지한다. Chroma 임베딩/UMAP 기반 배치는 아니다. 거리와 깊이를 의미적 유사도의 정확한 수치로 해석하지 않는다.

`projectHemisphere`는 구면 좌표를 yaw/pitch로 회전하고 화면 비율에 맞는 타원으로 투영한다. 점 충돌은 투영 후 화면 좌표에서 보정하므로 엄밀한 3D 투영과는 조금 다르다. 깊이는 앞쪽 점의 크기/선명도와 뒤쪽 점의 흐림에 사용한다. 점 크기에는 기사 수와 깊이가 모두 반영된다. `hemisphereLabels`는 앞쪽 라벨을 우선 배치하고 겹치는 라벨을 숨긴다. 숨겨진 라벨도 hover/focus/선택 시 표시한다.

- 포인터를 5px 이상 움직이면 드래그 회전으로 처리하고 기사 카드/선 클릭을 막는다. 단순 클릭은 기존 동작을 유지한다.
- 좌우/상하 드래그는 yaw/pitch를 변경한다. 휠과 확대/축소 버튼은 배율을 변경한다. 드래그는 평면 이동이 아니다.
- `전체 보기`는 회전과 배율을 초기화한다. 필터/탐색 모드가 바뀌면 새 점 집합으로 배치하고 1.5초 펼쳐짐을 실행한다. 드래그 자체는 펼쳐짐을 다시 시작하지 않는다.
- 선택/검색할 수 있는 모든 점은 유지한다. 뒤쪽 점도 흐리게 보이며 회전하면 앞으로 나온다.
- 점/선과 충돌 계산은 브라우저에서 수행한다. 현재 69개 기술 키워드 규모로 검증했다. 수천 개 노드를 표시하려면 계산량 제한, 공간 인덱스 또는 Worker 적용이 필요하다.

## 조직명 + 기술 키워드 복합 검색

`src/grouping.js`의 `articleQueryMatcher`를 `graph.js`의 `filterArticles`가 사용한다. 검색어는 조직/기술 모드와 관계없이 기사 제목·본문·sourceLabels·기술 분류 경로에 적용한다. 필터링된 기사들을 선택한 모드로 다시 그룹화하므로 검색 결과에도 함께 언급된 다른 조직/키워드가 나타날 수 있다.

- `BOE glass`, `BOE, glass`, `BOE + glass`: 모든 검색어를 만족하는 기사(AND).
- `"LG Display" glass`: 따옴표로 묶은 이름은 한 검색어로 처리한다.
- 기존 조직/기술 사전을 활용한 별칭 검색. 예: BOE/징둥팡, glass/유리. 일반적인 자동 번역 기능은 아니다.
- 월·상위 분류·하위 그룹 필터와 함께 적용된다. 검색어가 없으면 기존 필터만 적용한다.
- 현재 전체 자료에서 `BOE glass`는 3개 기사 섹션을 반환한다. 같은 섹션에 두 표현이 있다는 뜻이며 BOE의 특정 유리 기술 소유·채택을 입증하는 검색은 아니다.
- UI AND 검색과 FastAPI `/search`의 Chroma 의미 검색은 서로 다른 계약이다. 모체 앱에서 통합할 때 이 차이를 유지하거나 명시적으로 검색 모드를 설계한다.

## 코드와 검증

- server.mjs: Node 정적 서버·API 프록시 (모체 이식 참고)
- scripts/build.mjs: esbuild, scripts/index.mjs: Python 인덱서 실행
- scripts/build-data.mjs: Markdown 파서, src/grouping.js: 기술/조직 사전·복합 검색
- backend/storage.py: 세 DB snapshot·조회, backend/index_data.py: 전체 인덱싱
- backend/main.py: FastAPI 라우터, src/api.js: 응답 검사
- src/hemisphere.js: 전체 구면 군집·회전 투영·충돌·라벨 배치
- src/App.jsx, graph.js, style.css: 현재 UI·필터·드래그 처리

검증: npm run parse → npm run build → npm test → 가상환경 Python -m unittest backend.test_api. Node 테스트에는 API 프록시와 HTML 오응답 회귀 검증이 포함된다. Python 테스트는 실제 세 DB를 만들되 네트워크 없는 테스트 임베딩을 사용한다. 실제 인덱싱은 로컬 ONNX 모델이다.

최종 로컬 검증 대상은 Node 테스트 20개와 Python 테스트 3개다. 구면 좌표 정규화/양쪽 반구 분포/관계 거리 감소, 회전 후 충돌·초기화, 360px 폭 투영, 복합 검색·별칭·기간 교집합을 포함한다. 브라우저에서 약 180도 회전 후 반대편 분포, `BOE glass` 3건과 조직 모드 BOE 카드도 확인했다. 작은 화면에서는 라벨이 많이 생략될 수 있다.

GitHub Actions는 테스트·프런트 빌드·dist 보관만 수행하며 서버/DB 배포는 하지 않는다. data/, .venv/, dist/, node_modules/, src/generated/는 Git 제외다. 기존 Sites 사이트와 app/ Streamlit 앱은 별도다.
