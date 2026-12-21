# AI 추천 차트

"○○ 추천해 줘"라고 물었을 때 요즘 AI(ChatGPT, Claude, Gemini, 네이버 AI 등)가 어떤 브랜드를 말하는지,
GenRank.com API v2 데이터로 **음악 차트처럼** 보여 주는 웹앱입니다.

- **주간 차트**: 카테고리별 AI 추천 순위, 지난주 대비 ▲▼ / NEW, 가장 많이 오른 브랜드
- **AI별 추천**: 같은 질문에 AI마다 어떤 브랜드를 얼마나 자주 말했는지 (최근 4주, 표와 "AI별 최애")
- **1위 맞혀보기**: 4개 보기 중 이번 주 AI 추천 1위를 맞히는 퀴즈

Source: [GenRank.com](https://www.genrank.com) · 순위는 GenRank.com 발표값을 가공 없이 보여 줍니다.
이 앱은 개인 출품작이며 GenRank.com이 운영하지 않고, 특정 브랜드를 보증하지 않습니다.

## 구조

```
public/        정적 페이지 (index.html, app.js, style.css)
api/data.js    허용된 읽기 3가지만 GenRank에 전달하는 라우트 (Vercel 함수로도 동작)
server.js      의존성 없는 Node 서버 (Render 등에서 `npm start`)
lib/genrank.js GenRank API v2 클라이언트 (서버 전용, 메모리 캐시)
lib/core.js    응답을 차트·표·퀴즈 모양으로 바꾸는 순수 함수
lib/demo.js    키가 없을 때 쓰는 예시 데이터 (브랜드 이름은 가짜, "예시 데이터" 표시)
tests/         node:test 단위 테스트
```

사용하는 GenRank 엔드포인트: `GET /categories`, `GET /categories/{key}/rankings`, `GET /categories/{key}/matrix` (모두 `language=ko`).

## API 키와 호출 한도

- 키는 **저장소에 넣지 않습니다.** Vercel 프로젝트 환경 변수 `GENRANK_API_KEY`에만 넣어 주세요 (`.env.example` 참고).
- GenRank는 CORS를 열지 않으므로 브라우저는 `/api/data`만 부르고, 키는 서버에서만 씁니다.
- 사이트 키 한도(분당 10, 하루 100, 월 1,000회)를 지키려고, 응답을 서버 메모리에 6시간(카테고리 목록 24시간) 두고
  Vercel CDN에도 `s-maxage`로 캐시합니다. 순위는 주 1회 갱신되므로 충분합니다.
- 한도를 넘거나 GenRank가 느릴 때는 안내 문구를 보여 주고, 직전에 받은 값이 있으면 그것을 씁니다.

## 실행

```bash
npm test                 # 단위 테스트 (외부 호출 없음)
npm start                # http://localhost:3000, 키가 없으면 예시 데이터로 동작
```

배포:
- Render: Node 웹 서비스, 빌드 명령 `npm install`, 시작 명령 `npm start`, 환경 변수 `GENRANK_API_KEY`.
- Vercel: 저장소를 연결하고 환경 변수 `GENRANK_API_KEY`를 넣으면 됩니다. 빌드 단계는 없습니다.

## 사용한 AI 도구

- Claude Duet (Anthropic): 기획, 코드 작성, 테스트 작성을 도왔습니다. 최종 검토와 출품은 제작자가 했습니다.
