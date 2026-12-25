# Jin's world — 작업 규칙

> 가족 모임용 웹 파티게임. **설계안은 비공개 Design 저장소의 `가족게임/설계안.md`** 에 있다 (v1, 2026-12-20 확정).
> 설계를 바꿀 일이 생기면 그 설계안을 먼저 고치고, 이 파일의 요약을 맞춘다.
> **새로 이어받았으면 `docs/인수인계.md` 부터 읽는다.** 한 일은 `docs/작업기록.md` 맨 아래에 이어 쓴다.

## 꼭 지킬 것
- **규칙 코드(`app/src/engine/`)는 화면 · 네트워크를 모른다.** 게임마다 `GameRules`(init · apply · tick · publicView · privateView · normalize)만 만든다. 순수 함수여야 한다.
- 난수는 `engine/rng.ts` 의 시드 난수만 쓴다 (`Math.random` 금지). 난수 상태는 게임 상태 안에 둔다.
- 숨은 정보(손패 · 덱 · 주사위)는 `publicView` 에 넣지 않는다. NPC 도 `publicView`/`privateView` 로 받은 것만 쓴다.
- Firebase 는 빈 배열 · 빈 객체를 지운다 → 읽은 상태는 반드시 `normalize` 를 거친다.
- 하우스룰은 전부 스위치. **기본값은 바닐라** (원카드 바닐라는 J · Q · K · 7 포함).
- 거는 칩 이름은 **배틀칩** (가짜 칩, 돈 아님).
- 보안 규칙은 `firebase/build-rules.mjs` 를 고치고 `node firebase/build-rules.mjs` 로 만든다. `database.rules.json` 을 손으로 고치지 않는다. **규칙을 바꾸면 방장에게 콘솔에서 다시 게시해 달라고 꼭 알린다** (배포로는 안 올라간다). 새 경로를 쓰는 쓰기는 규칙이 게시되기 전에도 게임이 멈추지 않게 따로 쓴다 (`referee.ts` 의 배틀칩 쓰기처럼).
- 룰 카드(설계안 7-2)는 `engine/ruleCards.ts` 가 모든 게임 규칙을 감싸서 붙인다 (`registry.ts`). 게임 상태에 `ruleCard` · `cardOffer` 가 더해진다. 새 카드는 `RULE_CARDS` 에 한 줄.
- 쉬는 시간(⏸)은 `engine/pause.ts` 가 모든 게임을 감싸서 붙인다. 게임은 `ctx.now`(게임 시계)만 쓴다. 미니게임 화면은 `performance.now()` 대신 `ui/mini/playClock.ts` 를 쓴다.
- 대기실 스위치는 규칙 코드의 `settingsSchema` 로 만든다. 배틀칩을 쓰는 게임은 `chips()` 를 둔다.
- 남의 그림 · 소리(카톡 이모티콘 등)는 쓰지 않는다. 공개 라이선스 자료는 `THIRD_PARTY.md` 에 적는다. 그림 원본은 Design 저장소 `가족게임/그림/` 에서 만든다.
- 「미니게임 천국」 등 이미 있는 게임의 이름 · 캐릭터 · 그림을 따라 하지 않는다.
- 방 화면에 새 연출을 얹으면 `ui/Guard.tsx` 의 `quiet` 로 감싼다 (연출이 터져도 게임은 돌게). 게임 중에 `Room` 을 화면에서 없애지 않는다: 심판이 그 안에서 돈다.
- 이름 뒤의 조사는 `engine/josa.ts` (`iga` · `roOf`).
- 화면 글 · 커밋 메시지는 쉬운 한국어. 줄바꿈은 LF.

## 구조
```
app/src/engine/   규칙 코드 (types.ts 의 GameRules) · registry.ts 에 게임 등록
app/src/net/      Firebase · 방(room.ts) · 숨은 방장(referee.ts) · 넘겨받기(takeover.ts) · 접속 표시(presence.ts)
app/src/net/live.ts 실시간 자리 나누기 (심판을 안 거치는 빠른 길) · 셈은 engine/live.ts
app/src/ui/       화면 (Preact)
app/src/profile/  이름 조합 · 폰에 저장하는 것 · 업적 기록과 내 코드
app/src/sound/    합성 효과음 · 진동
app/src/local/    폰 하나 모드 (인터넷 없이, 같은 규칙 코드를 폰 안에서)
app/src/pwa/      서비스 워커 (빌드 때 vite.config 가 sw.js 를 만든다)
app/tests/        unit(규칙) · rules(보안 규칙) · e2e(브라우저 여러 개)
firebase/         보안 규칙
```

## 시험 (app 폴더에서)
- `npm test` · `npm run test:rules` · `npm run test:e2e` · `npm run build`
- 브라우저 시험은 나눠 돌릴 수 있다: `PART=2/4` · `ONLY=고스톱,섯다`. 화면에서 오류가 나면 실패다. 무거운 단위 시험은 브라우저 시험과 같이 돌리면 시간이 모자란다.
- 에뮬레이터는 Java 25 이상이 필요하다.
- 새 게임을 넣으면: 규칙 시험(unit) + NPC 자동 대전(난이도 순서대로 승률이 나오는지)을 함께 넣는다.

## 단계 (설계안 11장)
0 바탕 ✅ → 1 주사위 마당 ✅ → 2 추이니우 ✅ → 3 블랙잭 ✅ → 4 원카드 ✅ → 5 미니게임 마당 ✅ → 6 꾸미기와 재미
