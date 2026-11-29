# News Explorer 통합 인수인계

갱신: 2026-11-29 KST. 이 문서는 현재 구현을 기준으로 하며, 과거 11월 한정 초안 설명을 대체한다.

## 목적과 다음 작업

이 저장소의 `webapp/`을 Node.js + FastAPI 기반 모체 웹앱의 사이드바 메뉴 하나로 통합한다. 추천 메뉴명은 **News Explorer**(한국어: 뉴스 탐색), 경로는 `/news-explorer`다. Product Forecast와 나란히 배치한다.

현재 독립 웹앱은 구현되어 있다. **모체 앱 연결은 아직 하지 않았다.** 모체 저장소의 프런트 기술, 라우터, API 프록시, 인증과 배포 방식을 먼저 확인한다. Node.js 사용 사실만으로 프런트가 React라고 가정하지 않는다.

- 저장소: https://github.com/ekohph/display-panel-news
- 전달 기준: `main`의 최신 소스
- React 앱: `webapp/`
- 원본: `summaries/`
- 기존 `app/`의 Streamlit/RAG 앱은 별도이며 이번 프런트 통합 대상이 아니다.
- 기존 Sites 사이트는 별도 배포이며 Git push로 갱신되지 않는다.

## 구현된 데이터 흐름

```text
summaries/**/*.md
  → Node.js scripts/build-data.mjs
  → src/generated/atlas.json
  → FastAPI GET /api/news-explorer/atlas
  → React: 필터 → 기술/조직 그룹 → SVG 맵 → 기사 카드/상세
```

API는 Markdown을 직접 파싱하지 않는다. 매 요청마다 생성 JSON을 읽고 검증해 응답한다. React는 진입 시 API를 호출하고, 검색·기간 필터·그룹화·배치는 브라우저에서 처리한다. 로딩, 15초 요청 제한, 실패·재시도를 제공한다. 인덱스가 없거나 손상되면 API는 503을 반환한다.

현재 `atlas.config.json`은 `month: "all"`, `sourceDirectory: "../summaries"`다. 2026-05-24~2026-11-25의 56개 브리핑, 247개 기사 섹션이 수록된다. 날짜는 브리핑일이며 원문 발행일이 아니다. 원문 URL 기준으로 전체 아카이브를 완전히 중복 제거한 숫자는 아니다. 일부 과거 문서는 한 섹션에 여러 관련 보도를 포함한다.

Markdown 링크와 일반 URL을 모두 처리한다. 생성 JSON의 기존 TF-IDF `edges`는 과거 기사 지도용이며 현재 UI에서 사용하지 않고 API에서도 제외한다. 현재 선은 `groupArticles()`가 계산한 공동 등장 관계다.

## 실행

Node.js 22.12 이상과 Python 3.10 이상이 필요하다. 아래 명령은 저장소 루트에서 시작하는 Windows PowerShell 예시다.

```powershell
cd webapp
npm ci
npm run build
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
./.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
```

macOS/Linux는 `.venv/bin/python`을 사용한다. 운영 설치에는 `backend/requirements.txt`만 필요하다. 개발 중에는 API를 켜 둔 채 다른 터미널에서 `npm run dev`를 실행한다.

| 주소 | 용도 |
| --- | --- |
| `http://127.0.0.1:8001/news-explorer/` | FastAPI가 제공하는 빌드된 React 화면 |
| `http://127.0.0.1:5173/` | Vite 개발 화면. API는 8001로 프록시 |
| `http://127.0.0.1:8001/docs` | API 스키마와 실행 문서 |
| `/api/news-explorer/atlas` | 전체 기사·분류 JSON |
| `/api/news-explorer/health` | 인덱스 준비 상태, 기간, 기사 수 |

정적 경로는 앱 생성 시 dist가 있을 때 등록된다. 처음에는 build 후 서버를 시작한다. 이미 실행 중인 정적 서버에서 프런트 코드를 바꿨다면 다시 build하고 브라우저를 새로고침한다.

## 재인덱싱

Markdown 추가·수정·삭제 후 `webapp/`에서 `npm run index`를 실행한다. `dev`와 `build`도 인덱싱을 선행한다. 인덱서는 임시 파일 생성 후 정상 JSON으로 교체한다. API는 재시작 없이 새 파일을 읽는다.

**이미 열린 React 화면은 새로고침해야 새 데이터를 읽는다.** Vite가 UI 코드만 갱신하면 이전 API 데이터를 React 상태에 유지할 수 있다. 실제로 이전 11월 데이터가 화면에 남은 사례가 있었으므로 상단 `전체 기간 · 56개 브리핑`과 기사 수를 함께 확인한다. 자동 polling/파일 감시 API 갱신은 아직 없다.

생성 JSON, dist, node_modules, .venv는 Git에 넣지 않는다. 배포 서버에서는 인덱스를 생성하거나 CI 생성물을 별도로 전달해야 한다. `NEWS_ATLAS_DATA` 환경 변수로 서버 JSON의 절대 경로를 바꿀 수 있다. 인덱싱은 운영 명령/CI에서 수행하며 공개 재인덱싱 API는 없다.

## 유지해야 할 UI와 동작

화면 순서는 NEWS EXPLORER → 기술 분류 → 선택 분류의 하위 그룹 → 검색/기간 → 맵 → 선택 기사 상세다.

- PANEL ATLAS 헤더, 날짜·초안 배지, 지도 읽는 법 버튼, 소개 문장은 삭제했다. 다시 추가하지 않는다.
- 상위 분류명 아래에 작은 기사 수를 표시한다. 가능한 한 한 줄로 배치하고 좁은 화면에서는 가로 스크롤한다.
- 검색 placeholder는 `기술 키워드, 회사명 검색`이다. 현재 제목+본문의 부분 문자열 검색이며 의미 검색은 아니다.
- 브리핑 날짜는 `YYYY-MM` 체크박스 다중 선택이다. 기본은 전체 날짜이며 모든 달이 체크된다. 체크된 달의 합집합을 포함한다. 모두 해제하면 결과가 0건이다.
- 검색창 아래의 `× Clear All`은 검색·분류·기간과 점/기사/연결 선택을 초기화하고 맵 위치·배율을 복원한다. 기술 키워드/조직 탐색 기준은 유지한다.
- 키워드 수·기사 수 바로 아래에 `점을 선택하면 관련 기사들을 볼 수 있습니다.`를 표시한다. 옛 맵 캡션은 없다.
- 탐색 기준은 **기술 키워드 / 조직**만 제공한다. 기사 단위 점으로 되돌리지 않는다. 내부 모드 `company`와 `company:` ID는 조직 모드의 기존 식별자다.
- 별칭은 한 점으로 합치며 현재 필터 내 기사 ID 중복을 제거한다. 전체 기사 수는 여러 점에 중복 포함되어도 한 번만 센다.
- 조직에는 기업·대학·연구지원기관·정부·시장조사기관·특허 관련 기업을 포함한다. `sourceLabels`에만 나온 조직명도 추출한다. 명시되지 않은 소속을 추정하지 않는다.
- 점 클릭은 최근 기사 최대 3건의 작은 카드, 전체 기사 보기는 하단 상세다. 기사 목록은 최근순이다.
- 선 클릭은 공동 등장 기사 수와 근거 문장을 표시한다. 선 자체는 협력·거래·라이선스 관계가 아니다.
- 점은 테두리 없이 radial gradient glow로 표시한다.
- 최초 진입과 필터/탐색 기준 변경 시 애니메이션은 **시작 지연 없이 총 1.5초**다. 기사 선택이나 단순 부모 렌더링에서는 다시 시작하지 않는다.
- 움직임 끄기/다시 펼치기 버튼은 없다. 기존 localStorage `panel-atlas-motion` 값과 기기 reduced-motion 설정을 존중한다. 사용자 설정 화면은 아직 없다.
- 맵은 남은 화면 높이에 맞추고 ResizeObserver로 실제 영역에 점 좌표를 맞춘다. 첫 화면은 1280×720에서 세로 스크롤 없이 확인했다. 높이 520px 미만에서는 최소 높이 때문에 스크롤이 생길 수 있다.
- 비어 있는 기사 상세는 렌더링하지 않는다. 점/선 선택 후 상세가 아래에 생기므로 기사 읽기에는 스크롤이 가능하다.
- 원문 링크는 유지하고 GitHub 브리핑 및 `github.com/ekohph` 링크는 화면에서 제외한다.
- 점·선 키보드 선택, Escape로 카드/월 메뉴 닫기, 포커스 복귀를 유지한다.

상위 분류: 장비, 공정, 재료, 표시·발광 기술, 광학, 패키징·모듈, BP, 구동, 센서, 기타·미분류. OLED/MicroLED/MiniLED·LCD는 표시·발광 기술에, 터치는 센서에 포함한다. 분류 규칙과 기술 키워드 사전의 경로를 함께 수정해야 한다.

## 주요 파일

| 파일 | 역할 |
| --- | --- |
| `src/App.jsx` | API 로딩, 상단 필터, Graph, 카드, ArticlePanel |
| `src/style.css` | 전체 스타일, compact viewport 배치 |
| `src/graph.js` | 필터와 그래프 기본 배치 |
| `src/grouping.js` | 기술·조직 별칭, 기사 그룹, 공동 등장과 근거 |
| `scripts/build-data.mjs` | Markdown 파싱·분류·JSON 생성 |
| `atlas.config.json` | 원본 경로와 all/month 범위 |
| `backend/main.py` | Pydantic 스키마, API router/app factory, 정적 화면 |
| `backend/test_api.py` | API·갱신·오류·정적 화면 검증 |
| `vite.config.js` | API 프록시와 상대 asset 경로 |
| `test/*.test.mjs` | 파싱·전체 기간·별칭·필터·배치 회귀 테스트 |
| `backend/README.md` | 서버 설치 및 통합 상세 안내 |

## 모체 앱 통합

1. 모체 저장소 지침, 메뉴/라우터, 프런트 버전, Node 프록시, FastAPI 인증과 실행 구성을 확인한다.
2. React 모체라면 페이지 컴포넌트로 직접 통합하고 두 번째 React 런타임을 넣지 않는다. 모체 기술이 다르면 실제 구조를 확인한 뒤 통합 방식을 정한다.
3. 모체 사이드바에 News Explorer를 추가한다. Explorer 내부 왼쪽 사이드바나 별도 전역 헤더는 만들지 않는다.
4. CSS의 전역 `main`, `button`, `footer`와 일반 클래스명을 CSS Modules 또는 `.news-explorer` 범위로 격리한다. 기존 CSS에는 이전 레이아웃 규칙과 뒤쪽 override가 함께 있으므로 복사 전 정리한다.
5. 현재 100dvh는 독립 화면 기준이다. 모체 헤더가 있으면 모체 콘텐츠 영역의 남은 높이를 사용한다. 기본 viewport fit을 유지한다.
6. API router를 모체 FastAPI에 등록하고 기존 인증을 적용한다. Node는 해당 경로를 기존 FastAPI로 프록시한다. 별도 서버를 중복 실행할 필요는 없다.

```python
# import 경로는 모체 패키지 구조에 맞춰 변경
from pathlib import Path
from backend.main import create_router
app.include_router(create_router(Path('/srv/news/atlas.json')))
```

라우터 자체에 `/api/news-explorer` 접두사가 있다. React 기본 주소는 `/api/news-explorer/atlas`이며 필요하면 빌드 환경 변수 `VITE_ATLAS_API_URL`을 지정한다. 같은 origin 프록시를 우선 사용한다. 모체 React에 직접 붙이면 독립 앱의 StaticFiles mount는 필요 없다.

기사 응답은 `id`, `date`, `title`, `text`, `links[{label,url}]`, `tags[{cat,group}]`, `sourceLabels[]`다. 최상위는 `month`, `files`, `taxonomy`, `articles`다. 스키마 상세는 `/docs`에서 확인한다.

## 데이터베이스 검토 결과와 한계

현재 Explorer는 Chroma/DuckDB를 사용하지 않는다. 247개 섹션 규모에서는 JSON이 충분하다. 향후 DuckDB는 기사·조직·분류 관계와 월별 집계, Chroma는 자연어 의미 검색·유사 기사 추천에 활용하는 방향을 권장한다. 둘을 연결할 때 동일 `article_id`와 인덱스 버전을 유지한다. DuckDB 파일 쓰기는 인덱싱 작업 한 곳에서 관리하고 서버 워커 동시 접근 방식을 설계한다.

기존 `app/`에는 Chroma 의존성과 안내가 있지만 `get_embedding()`은 현재 None을 반환한다. 기존 벡터 재사용 전 임베딩 모델·차원·chunk ID를 확인한다. 이 문서는 DB 연결 완료를 뜻하지 않는다.

규칙 기반 사전이므로 전체 기간의 모든 조직/기술을 추출하지는 못한다. 검색은 출처 설명만 있는 조직명을 찾지 못할 수 있다. 이를 개선하려면 sourceLabels/정규화 조직명을 검색 대상에 포함하고 검증한다. 현재 관계는 의미 임베딩이 아닌 공동 등장이다. 데이터 증가 시 O(N²) 인덱싱·배치와 SVG label 겹침을 측정한 뒤 Worker/사전 계산/표시 제한 등을 검토한다.

## 검증과 완료 조건

```powershell
cd webapp
npm test
npm run build
./.venv/Scripts/python.exe -m unittest backend.test_api
```

현재 Node 테스트 11개, API 테스트 3개다. API 테스트 실행 전에 index/build로 생성 JSON이 있어야 한다. Python TestClient는 설치된 Starlette 버전에서 httpx 관련 deprecation 경고가 있으나 테스트는 통과했다.

GitHub Actions는 Node 테스트·인덱싱·빌드·Python 테스트를 실행한다. 업로드 아티팩트는 프런트 dist뿐이며 **서비스 배포와 서버 인덱스 전달은 하지 않는다.** main push만으로 기존 Sites나 모체 앱이 배포되지 않는다.

모체 통합 후에는 메뉴 진입/새로고침/뒤로가기, 다른 페이지 CSS 영향, 월 다중 선택, Clear All, 기술/조직 전환, 기사 카드와 연결 근거, 전체 56개/247개 수록, 1.5초 애니메이션, 초기 화면 높이, 키보드·좁은 화면, API 실패·재시도를 검증한다.

## 다음 에이전트에게 전달할 요청

> main의 webapp/INTEGRATION_HANDOFF.md를 읽고 News Explorer를 모체 Node.js + FastAPI 웹앱의 사이드바 메뉴로 통합해 주세요. 독립 앱은 React + Vite, Node Markdown 인덱서, FastAPI로 구현되어 있고 전체 summary를 사용합니다. 상단 필터·월 체크박스·Clear All·조직/기술 그룹·glow·1.5초 애니메이션·기사 카드·연결 근거를 유지하세요. 모체 라우터·인증·CSS·콘텐츠 높이에 맞춰 연결하고 테스트 및 화면 검증까지 완료해 주세요. Chroma/DuckDB 연결은 아직 구현하지 않았으며 별도 확장 사항입니다.
