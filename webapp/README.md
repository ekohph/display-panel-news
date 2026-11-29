# Panel Atlas · React 웹앱

뉴스 지도 초안과 같은 UI를 React + Vite로 구현했습니다. 기존 `app/`의 Streamlit 챗봇과 독립적이며, API 키나 별도 백엔드 없이 정적 파일로 실행됩니다.

## 로컬 실행

Node.js 22.12 이상에서 저장소 루트 기준:

```sh
cd webapp
npm ci
npm run dev
```

터미널에 표시되는 localhost 주소를 엽니다. 검색, 날짜, 상위 분류·하위 그룹, 지도/목록, 관련 기사 이동, 원문 링크, 지도 확대·이동을 지원합니다.

## 새 Markdown 반영 / 인덱싱

canonical source는 `../summaries/`입니다. 별도로 Markdown을 복사할 필요가 없습니다.

```sh
git pull --ff-only
npm run index
```

`atlas.config.json`의 `month` 기본값은 `2026-11`입니다. 11월 파일 추가·수정·삭제를 반영해 `src/generated/atlas.json` 전체를 다시 만듭니다. 개발 서버 실행 중에도 `npm run index`를 다시 실행하면 Vite가 변경된 JSON을 반영합니다. `npm run dev`와 `npm run build`는 시작 전에 인덱스를 자동 생성합니다.

다른 달은 `month`를 `2026-12`처럼 변경합니다. 전체 아카이브를 확인할 준비가 되면 `all`로 변경할 수 있습니다. 기본값은 11월로 유지하며 다른 달의 문서 형식과 분류 품질은 별도 검토가 필요합니다.

GitHub Actions `Build Panel Atlas`는 summaries 또는 webapp 변경 시 테스트·재인덱싱·빌드를 수행하고 `panel-atlas-dist` 아티팩트를 만듭니다. 이 워크플로는 **배포를 수행하지 않습니다**. 현재 개인용 Sites URL은 별도 저장소/배포이므로 여기의 push만으로 갱신되지 않습니다. GitHub Pages 등의 호스팅을 연결할 때 빌드 결과를 배포 단계에 전달하면 됩니다.

## 빌드 및 검증

```sh
npm test
npm run build
npm run preview
```

`dist/`를 정적 호스팅에 올립니다. Vite의 상대 asset 경로를 사용하므로 서브디렉터리 호스팅도 가능합니다. 빌드된 `index.html`은 HTTP 서버로 열어야 합니다. 의존성은 package-lock.json으로 고정합니다.

## 코드 구조

- `src/App.jsx`: React 상태, 필터, 지도, 기사 상세 컴포넌트
- `src/graph.js`: 그래프 배치, 기사 필터
- `src/style.css`: 기존 사이트의 반응형 스타일
- `scripts/build-data.mjs`: Markdown 파싱, 기술 분류, TF-IDF, 연결 생성
- `atlas.config.json`: 대상 월, 원본 경로 설정
- `test/index.test.mjs`: 실제 11월 자료 및 추가·수정·삭제 회귀 검증

## 데이터 해석과 한계

날짜는 원문 발행일이 아닌 브리핑일입니다. 상위 분류/하위 그룹을 규칙 기반으로 다중 부여하고 나머지는 기타·미분류로 보존합니다. 문맥에 따라 오분류할 수 있습니다. 제목과 첫 출처로 만든 ID는 앞에 새 기사가 삽입되어도 유지됩니다.

연결 점수는 TF-IDF cosine 65% + 하위 그룹 Jaccard 35%입니다. 기사별 상위 3개 후보 중 0.12를 넘는 연결의 합집합을 사용하므로 한 노드의 연결 수는 3개를 넘을 수 있습니다. 임베딩 의미 거리나 확률이 아닙니다. 현재 전체 재계산과 브라우저 배치는 O(N²)이므로 큰 아카이브에서는 임베딩 캐시·근접 이웃 인덱스·서버에서 계산한 좌표로 확장해야 합니다.

기사 원문 링크를 제공하며 GitHub 브리핑 링크는 웹앱에 표시하지 않습니다. `github.com/ekohph` 계정 링크는 인덱싱 시 제외합니다. 원본 Markdown은 수정하지 않으며 인덱스와 빌드 파일은 생성물이므로 커밋하지 않습니다.
