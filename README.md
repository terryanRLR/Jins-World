# Jin's world 🎲

가족끼리 여행 가거나 명절에 모였을 때, 앱 설치 없이 **카톡 링크 하나로** 들어와서 각자 폰으로 같이 노는 웹 파티게임.

- 주소: **https://terryanrlr.github.io/Jins-World/**
- 지금 단계: **1단계 주사위 마당** 🎲 (큰 수 대결 · 족보 대결 · 목표 숫자 만들기 · 홀짝/높낮이, 배틀칩, NPC 3단계)
- 0단계 바탕: 방 만들기 · 링크로 들어오기 · 대기실 · 채팅 · 리액션 · 빠른 복귀 · 숨은 방장 · 연습 주사위
- 다음 단계: 2 추이니우 → 3 블랙잭 → 4 원카드 → 5 미니게임 마당 → 6 꾸미기와 재미
- 규칙: `docs/룰북/`

## 노는 법

1. 한 사람이 **방 만들기** → **📣 카톡으로 부르기**로 링크를 보낸다.
2. 받은 사람은 링크를 누르고 호칭(엄마 · 아빠 …)만 고르면 바로 들어온다. 이름은 꾸밈말 · 호칭 · 이모지 세 칸이고, 다 비워도 된다.
3. 모자라면 방장이 **＋NPC**로 채운다. 누르면 난이도(🌱 쉬움 · ⭐ 보통 · 🔥 어려움)를 고르고, 넣은 뒤에도 NPC 밑의 난이도 버튼을 누르면 바뀐다. 모두 **준비 완료**를 누르면 방장이 **▶ 시작**.
4. 카톡 보고 오거나 화장실 다녀와도 그대로 돌아온다. 그동안 차례가 오면 NPC가 대신 둔다.

## 처음 한 번만: 켜기 (방장이 할 일)

### 1. GitHub Pages 켜기
저장소 **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로 바꾼다.
그다음 `main` 에 올라올 때마다 자동으로 시험하고 배포한다 (`.github/workflows/pages.yml`).

### 2. Firebase 만들기 (무료)
게임 데이터는 Firebase Realtime Database 로 주고받는다. 이게 없으면 사이트는 뜨지만 「온라인 준비 중」으로 나온다.

1. [Firebase 콘솔](https://console.firebase.google.com)에서 **프로젝트 추가** (Google 애널리틱스는 꺼도 됨). 요금제는 무료(Spark) 그대로.
2. **빌드 → Realtime Database → 데이터베이스 만들기**. 위치는 **싱가포르(asia-southeast1)** 가 한국에서 가장 가깝다. 「잠금 모드」로 시작.
3. **Realtime Database → 규칙** 탭에 `firebase/database.rules.json` 내용을 통째로 붙여 넣고 **게시**.
4. **빌드 → Authentication → 시작하기 → 로그인 방법 → 익명** 을 켠다.
5. **Authentication → 설정 → 승인된 도메인** 에 `terryanrlr.github.io` 를 추가한다.
6. **프로젝트 설정(⚙) → 내 앱 → 웹(</>)** 으로 앱을 등록하고, 나오는 `firebaseConfig` 값 5개(`apiKey`, `authDomain`, `databaseURL`, `projectId`, `appId`)를 `app/src/net/firebase-config.ts` 에 붙여 넣는다.
   이 값들은 원래 공개돼도 되는 값이다. 안전은 3번의 보안 규칙이 지킨다.
7. `main` 에 올리면 끝.

> **보안 규칙이 바뀌면 다시 게시해야 한다.** `firebase/database.rules.json` 이 바뀐 커밋이 올라오면, 3번처럼 그 내용을 Firebase 콘솔 규칙 탭에 통째로 붙여 넣고 **게시**한다.
> (만드는 사람: 규칙은 `firebase/build-rules.mjs` 를 고치고 `node firebase/build-rules.mjs` 로 만든다.)

## 만드는 사람용

```bash
cd app
npm install
npm run dev:emu     # Firebase 에뮬레이터 + 개발 서버 (Java 25 이상 필요). 실제 Firebase 를 안 건드린다
npm test            # 규칙 코드 시험
npm run test:rules  # 보안 규칙 시험 (에뮬레이터)
npm run test:e2e    # 브라우저 여러 개로 방 시험 (에뮬레이터 + Playwright)
npm run build       # app/dist 에 빌드
```

폴더와 규칙은 `CLAUDE.md`, 전체 설계는 Design 저장소의 `가족게임/설계안.md` 에 있다.
