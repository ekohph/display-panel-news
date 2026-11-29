# FastAPI 실행과 통합


React는 `/api/news-explorer/atlas`에서 데이터를 읽는다. FastAPI는 Node 인덱서가 생성한 JSON을 제공한다. 검색·분류·조직 묶음·맵 배치는 React에 유지한다.

## 설치 및 독립 실행

Node.js 22.12 이상, Python 3.10 이상이 필요하다. 다음 명령은 `webapp/` 기준이다. Windows PowerShell 예시:

```powershell
npm ci
npm run build
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
./.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
```

macOS/Linux에서는 `.venv/Scripts/python.exe` 대신 `.venv/bin/python`을 사용한다. 운영 설치에는 `backend/requirements.txt`만 필요하다.

- 웹앱: `http://127.0.0.1:8001/news-explorer/`
- API 문서: `http://127.0.0.1:8001/docs`
- 데이터: `GET /api/news-explorer/atlas`
- 데이터 준비 상태: `GET /api/news-explorer/health`

빌드 후 서버를 시작하면 `/news-explorer/`에서 정적 React 화면을 제공한다. 빌드 전에 시작한 서버에는 정적 경로가 등록되지 않으므로 빌드 후 재시작한다. 개발 시에는 FastAPI를 실행한 상태로 다른 터미널에서 `npm run dev`를 실행한다. Vite의 `/api/news-explorer` 프록시가 8001 포트로 전달하므로 별도의 CORS 설정이 필요 없다. `npm run preview`도 같은 API 프록시를 사용한다.

## 재인덱싱

`summaries/`의 Markdown을 갱신한 후 `webapp/`에서 다음을 실행한다.

```sh
npm run index
```

서버는 매 요청마다 현재 인덱스를 읽기 때문에 API 재시작이 필요 없다. 열린 화면은 새로고침하면 새 데이터를 읽는다. 자동 polling이나 파일 감시는 아직 없다. 인덱서는 임시 파일 생성 후 교체하며, 실패한 갱신을 위해 정상 기존 데이터를 지우지 않는다. `atlas.config.json`의 `month` 기본값은 `all`이다.

API는 인덱싱 subprocess를 실행하지 않으며 쓰기/재인덱싱 HTTP 엔드포인트도 제공하지 않는다. CI나 운영 명령으로 생성 파일을 갱신한다. 기본 파일 경로는 `webapp/src/generated/atlas.json`이며 `NEWS_ATLAS_DATA` 환경 변수로 별도 절대 경로를 지정할 수 있다. 작업 디렉터리와 무관하게 기본 경로는 코드 파일 기준으로 계산한다.

인덱스가 없거나 형식이 잘못되면 데이터·health API는 HTTP 503을 반환한다. React는 로딩, 실패·재시도, 빈 검색 결과를 구분한다. API 응답은 `Cache-Control: no-store`이며 서버 재시작 없이 교체된 데이터를 읽는다.

## 모체 FastAPI에 연결

이 패키지를 모체 Python 소스에서 import할 수 있는 위치에 배치한 뒤 기존 FastAPI 앱에 라우터만 포함한다. 아래는 모체 저장소에 맞게 import 경로를 조정할 예시다.

```python
from pathlib import Path
from backend.main import create_router

app.include_router(create_router(Path('/srv/news/atlas.json')))
# 기존 모체 앱의 인증 dependencies도 같은 방식으로 적용한다.
```

라우터는 `/api/news-explorer` 접두사를 자체 보유한다. 모체 Node.js 프록시에서 해당 경로를 기존 FastAPI로 전달한다. React 페이지를 직접 통합하는 경우 독립 앱의 정적 mount와 별도 FastAPI 프로세스는 필요 없다. 모체 앱의 인증과 API prefix 규칙은 실제 코드를 확인하여 적용한다.

프런트의 기본 API 주소는 `/api/news-explorer/atlas`다. 다른 접두사가 필요하면 빌드 시 `VITE_ATLAS_API_URL`로 변경한다. 이 변수에는 공개 API 주소만 넣고 비밀 키를 넣지 않는다. 별도 origin을 사용하는 경우에만 호스트의 CORS/인증 정책에 맞춰 설정한다.

응답 스키마는 `Atlas`, `Article`, `Tag`, `Link`로 정의되어 `/docs`에 표시된다. 조직 출처 추출을 위한 `sourceLabels`는 유지하고, 현재 맵에 쓰지 않는 기존 TF-IDF `edges`는 반환하지 않는다. 그룹 관계는 프런트의 `groupArticles()`가 계산한다.

## 검증

```powershell
npm run index
./.venv/Scripts/python.exe -m unittest backend.test_api
npm test
npm run build
```

Python 테스트는 실제 전체 기간 인덱스 응답, 파일 교체 후 즉시 반영, 누락/손상 인덱스의 503, 모체 앱 라우터 등록, 정적 화면과 잘못된 경로의 404를 검증한다. GitHub Actions에도 Python 테스트를 추가했다.

구성 참고: [FastAPI APIRouter](https://fastapi.tiangolo.com/tutorial/bigger-applications/), [StaticFiles](https://fastapi.tiangolo.com/tutorial/static-files/), [TestClient](https://fastapi.tiangolo.com/tutorial/testing/).
