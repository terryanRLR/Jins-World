// 브라우저 여러 개로 0단계를 시험한다 (설계안 11장 0단계 기준, 2-5 시험 기준).
//   npm run test:e2e               (Firebase 에뮬레이터 + vite 개발 서버를 띄우고 처음부터 끝까지)
//   PART=2/4 npm run test:e2e      네 조각 가운데 둘째만 (포트가 같아서 한 컴퓨터에서 조각을 같이 돌리려면 VITE_URL 로 서버 하나를 나눠 쓴다)
//   ONLY=고스톱,섯다 npm run test:e2e   이름에 그 말이 든 것만
// 게임 하나가 실패해도 다음 게임으로 넘어가고, 화면에서 오류(pageerror · 막음)가 하나라도 나면 그 게임은 실패다.
// 브라우저 하나하나가 저장 공간이 따로라서, 서로 다른 폰처럼 움직인다.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const PORT = 5180;
const BASE = process.env.VITE_URL || `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR || 'test-results';
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('•', ...a);

async function startVite() {
  const p = spawn('node_modules/.bin/vite', ['--mode', 'emulator', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite 가 뜨지 않음')), 30000);
    p.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); resolve(); } });
    p.stderr.on('data', (d) => process.stderr.write(d));
  });
  return p;
}

const vite = process.env.VITE_URL ? null : await startVite();
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

/** 화면에서 난 오류. 게임마다 비우고 본다 */
const broken = [];

async function newPhone(name) {
  const ctx = await browser.newContext(phone);
  // 깜빡이는 버튼(pulse)은 Playwright 가 「멈추지 않는 요소」로 보고 못 누른다 (다시 그려질 때마다 처음부터 또 움직임)
  // → 시험에서는 움직이는 효과를 끈다. 시험하는 것은 동작이지 효과가 아니다.
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = '*,*::before,*::after{animation:none!important}';
    document.head.appendChild(st);
  }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { broken.push(`${name}: ${e.message}`); console.error(`[${name}] 페이지 오류:`, e.message); });
  page.on('dialog', (d) => { void d.accept(); }); // 「모두 대기실로 갈까요?」 같은 확인
  page.on('console', (m) => { if (m.type() !== 'error' || m.text().includes('permission_denied')) return; if (m.text().includes('[막음]')) broken.push(`${name}: ${m.text().slice(0, 200)}`); console.error(`[${name}]`, m.text()); });
  return { ctx, page, name };
}

/** 게임 고르기: 묶음 탭을 누르고 게임 칸을 누른다 (registry 의 GAME_LIST cat 과 같게) */
const GAME_CAT = { bodytalk: 'party', jjirit: 'party', cockpit: 'party', raid: 'mini', ring: 'mini', tank: 'mini', kong: 'mini', kimjang: 'party', kart: 'mini', bloom: 'mini', bunsik: 'party', dice: 'dice', yacht: 'dice', chuiniu: 'dice', practice: 'dice', blackjack: 'card', onecard: 'card', thief: 'card', liar: 'card', hula: 'card', sevenpoker: 'card', holdem: 'card', indian: 'card', tycoon: 'card', liarfind: 'party', mafia: 'party', sevens: 'card', yut: 'board', chosung: 'party', bingo: 'board', seotda: 'card', gostop: 'card', relay: 'party', mywords: 'party', dots: 'board', trip: 'board', minigames: 'mini' };
async function pickGame(page, id) {
  // 폰은 고르기 창(.gp) 하나에 미니게임과 주사위 놀이까지 펼쳐져 있다 (0.85.0). id 는 'onecard' 또는 'minigames:golf'.
  // 고르면 창이 열린 채 설명이 나온다 → ✕ 로 닫는다
  await page.locator('button.lb-game').click();
  await page.locator(`.gp-tab[data-cat="${GAME_CAT[id.split(':')[0]]}"]`).tap();
  const tile = page.locator(`.gp-tile[data-pick="${id === 'minigames' ? 'minigames:series' : id}"]`);
  await tile.tap();
  await tile.and(page.locator('[aria-pressed="true"]')).waitFor({ timeout: 5000 });
  await page.locator('.gp-x').click();
}
/** 주사위 마당의 놀이. 폰에서는 규칙이 아니라 고르기 창에서 고른다 */
const DICE_MODE = { '🎯 목표 숫자 만들기': 'target', '🔮 맞히기': 'guess', '⚡ 한 방 대결': 'duel', '🐷 다 같이 욕심 주사위': 'greed' };

/** 규칙 바꾸기: 큰 판을 열고 · 누르고 · 닫는다. picks 는 단추 이름들 (줄 이름을 주면 그 줄에서만) */
async function setRule(page, ...picks) {
  const mode = picks.find(([row]) => row === '모드');
  if (mode) { await pickGame(page, `dice:${DICE_MODE[mode[1]]}`); picks = picks.filter((x) => x !== mode); if (!picks.length) return; }
  await page.locator('.lb-rules-btn').click();
  for (const [row, name] of picks) {
    const from = row ? page.locator('.lb-sheet .row', { hasText: row }) : page.locator('.lb-sheet');
    await from.getByRole('button', { name, exact: typeof name === 'string' }).click();
  }
  await page.getByRole('button', { name: '다 됐어요' }).click();
}
/** 규칙 한눈에 보기 칸 (방장 아닌 사람도 본다) */
const fact = (page, label, value) => page.locator('.lb-fact', { hasText: label }).getByText(value, { exact: true });

async function hideFor(page, ms) {
  const set = (state) => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    Object.defineProperty(document, 'hidden', { value: s === 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  await set('hidden');
  await sleep(ms);
  await set('visible');
}

/** 지금 누를 수 있나. 차례 시간이 끝나면 단추가 사라지는데, isEnabled 는 다시 나타나기를 30초나 기다린다 → 짧게만 본다 */
const usable = (loc) => loc.isEnabled({ timeout: 400 }).catch(() => false);

// 부채꼴로 겹친 손패는 카드 왼쪽 위 모서리만 보인다 → 사람처럼 모서리를 누른다
const CORNER = { x: 10, y: 16 };


const want = (process.env.ONLY ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number);
const passed = []; const failed = [];
/** 게임 하나. 실패하면 두 폰의 화면을 남기고 다음으로 */
async function section(name, run, phones = () => []) {
  const t = Date.now(); broken.length = 0;
  try {
    await run();
    if (broken.length) throw new Error(`화면에서 오류 ${broken.length}번: ${broken.slice(0, 3).join(' / ')}`);
    passed.push(name); log(`✔ ${name} (${Math.round((Date.now() - t) / 1000)}초)`);
  } catch (e) {
    failed.push(name); console.error(`✗ ${name}:`, e);
    for (const [i, p] of phones().entries()) await p.page.screenshot({ path: `${SHOTS}/실패-${name.replace(/[^가-힣a-z0-9]/gi, '')}-${i + 1}.png` }).catch(() => {});
  }
}

if (part === 1 && !want.length) await section('바탕: 방 · 자리 · 다시 연결', async () => {
  // 1) 엄마: 프로필 → 방 만들기
  const A = await newPhone('엄마');
  await A.page.goto(BASE);
  await A.page.getByRole('button', { name: '엄마', exact: true }).click();
  await A.page.getByRole('button', { name: '저장' }).click();
  await A.page.getByRole('button', { name: /방 만들기/ }).click();
  await A.page.locator('.room-code b').waitFor();
  const code = (await A.page.locator('.room-code b').textContent()).trim();
  assert.match(code, /^\d{4}$/);
  log('방 만들기 OK:', code);

  // 2) 아빠: 링크로 바로 → 호칭 버튼 하나 → 입장 (3번 터치)
  const B = await newPhone('아빠');
  await B.page.goto(`${BASE}?방=${code}`);
  await B.page.getByRole('button', { name: '아빠', exact: true }).click();
  await B.page.getByRole('button', { name: '입장하기' }).click();
  await B.page.locator('.lobby').waitFor();
  log('링크로 입장 OK');

  // 3) 막내폰: 이름 세 칸을 다 비우고 입장 → 동물 이름 + 숫자
  const C = await newPhone('빈이름');
  await C.page.goto(`${BASE}?방=${code}`);
  await C.page.getByRole('button', { name: '입장하기' }).click();
  await C.page.locator('.lobby').waitFor();
  const cName = await C.page.locator('.seat.me .seat-name').textContent();
  assert.match(cName, /^[^\d\s]+1나$/, `자동 이름: ${cName}`);
  log('빈칸 이름 자동 OK:', cName.replace('나', ''));

  // 4) 채팅 · 리액션
  await B.page.locator('.chat-btn').click();
  await B.page.getByRole('button', { name: '빨리 해~' }).click();
  await B.page.getByRole('button', { name: '닫기' }).click();
  await A.page.locator('.bubble', { hasText: '빨리 해~' }).waitFor({ timeout: 5000 });
  await C.page.getByRole('button', { name: '리액션 🎉' }).click();
  await A.page.locator('.floater', { hasText: '🎉' }).waitFor({ timeout: 5000 });
  log('채팅 말풍선 · 리액션 OK');

  // 5) 준비 → NPC 추가 → 시작
  await B.page.getByRole('button', { name: '준비 완료' }).click();
  await C.page.getByRole('button', { name: '준비 완료' }).click();
  await A.page.locator('.add-npc').click();
  await A.page.locator('.npc-level-pick').getByRole('button', { name: '🌱 쉬움' }).click(); // 난이도 고르기
  await A.page.getByText('느긋한 거북이').waitFor();
  await A.page.getByRole('button', { name: /느긋한 거북이, NPC 쉬움/ }).click(); // 작은 칸을 누르면 그 사람 창
  await A.page.locator('.npc-level-row').getByRole('button', { name: '⭐ 보통' }).click();
  await A.page.getByRole('button', { name: '다 됐어요' }).click();
  await A.page.getByRole('button', { name: /느긋한 거북이, NPC 보통/ }).waitFor();
  await pickGame(A.page, 'practice');
  await A.page.screenshot({ path: `${SHOTS}/1-대기실.png` });
  // 화면 모드: 자동이면 옆으로 넓은 화면에서 가로(두 칸)
  const tallSize = A.page.viewportSize();
  await A.page.setViewportSize({ width: 1280, height: 800 });
  // 크기를 바꾼 뒤 resize 이벤트가 와야 바뀐다 → 잠깐 기다린다
  await A.page.waitForFunction(() => document.documentElement.classList.contains('wide'), null, { timeout: 3000 }).catch(() => {});
  assert.ok(await A.page.evaluate(() => document.documentElement.classList.contains('wide')), '넓은 화면인데 가로 모드가 아님');
  await A.page.screenshot({ path: `${SHOTS}/1-대기실-가로.png` });
  await A.page.setViewportSize(tallSize);
  await A.page.waitForFunction(() => !document.documentElement.classList.contains('wide'), null, { timeout: 3000 }).catch(() => {});
  assert.ok(!(await A.page.evaluate(() => document.documentElement.classList.contains('wide'))), '폰 화면인데 가로 모드');
  await A.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [A, B, C]) await p.page.getByRole('button', { name: '🎲 굴리기' }).waitFor({ timeout: 8000 });
  log('게임 시작 OK');

  // 6) 모두 굴리기 → 결과
  for (const p of [A, B, C]) await p.page.getByRole('button', { name: '🎲 굴리기' }).click();
  await A.page.locator('.win-plate').waitFor({ timeout: 8000 });
  await A.page.screenshot({ path: `${SHOTS}/2-결과.png` });
  log('굴리기 · 결과 OK');

  // 7) 화면을 12초 뒤로 보냈다 오기 → 대리 굴리기 + 놓친 일 요약
  await B.page.getByText('2라운드').waitFor({ timeout: 10000 });
  await hideFor(C.page, 12500);
  await C.page.locator('.missed').waitFor({ timeout: 8000 });
  await C.page.screenshot({ path: `${SHOTS}/3-놓친일요약.png` });
  const missedText = await C.page.locator('.missed').textContent();
  assert.ok(/대신 NPC가 굴림/.test(missedText), `요약: ${missedText}`);
  await C.page.getByRole('button', { name: '알겠어' }).click();
  log('자리 비움 → 대리 굴리기 · 놓친 일 요약 OK');

  // 8) 심판 폰(엄마)을 꺼도 게임이 이어진다
  const roundBefore = Number((await B.page.locator('.round-head b').textContent()).replace(/\D/g, ''));
  await A.ctx.close();
  await B.page.getByText(`${roundBefore + 1}라운드`).waitFor({ timeout: 30000 });
  await B.page.locator('.proxy').first().waitFor({ timeout: 20000 });
  log('심판 넘겨받기 OK: 라운드', roundBefore, '→', roundBefore + 1);

  // 9) 페이지 새로고침 → 버튼 없이 내 자리
  const t0 = Date.now();
  await B.page.reload();
  await B.page.locator('.room-main').waitFor();
  await B.page.locator('.seat.me').waitFor();
  const reloadMs = Date.now() - t0;
  assert.ok(reloadMs < 3000, `새로고침 복귀 ${reloadMs}ms`);
  log('새로고침 → 내 자리 OK:', reloadMs, 'ms');

  // 10) 비행기 모드 켰다 끄기
  await C.ctx.setOffline(true);
  await C.page.locator('.banner.warn').waitFor({ timeout: 8000 });
  await sleep(1500);
  const t1 = Date.now();
  await C.ctx.setOffline(false);
  await C.page.locator('.banner.warn').waitFor({ state: 'detached', timeout: 10000 });
  log('비행기 모드 → 다시 연결 OK:', Date.now() - t1, 'ms');

  // 11) 다른 브라우저(카톡 안 → 크롬)로 엄마 자리 되찾기
  const D = await newPhone('엄마-새폰');
  await D.page.goto(`${BASE}?방=${code}`);
  await D.page.getByRole('button', { name: '입장하기' }).click();
  await D.page.getByText('돌아온 사람인가요?').waitFor({ timeout: 8000 });
  await D.page.screenshot({ path: `${SHOTS}/4-자리되찾기.png` });
  const t2 = Date.now();
  await D.page.locator('.seat.pick', { hasText: '엄마' }).click();
  await D.page.locator('.seat.me', { hasText: '엄마' }).waitFor({ timeout: 5000 });
  log('다른 브라우저로 자리 되찾기 OK:', Date.now() - t2, 'ms');

  // 12) 방장 넘겨받기 (방장이 30초 넘게 없으면)
  await B.page.locator('.seat', { hasText: '👑' }).filter({ hasText: '아빠' }).waitFor({ timeout: 45000 }).catch(async () => {
    // 엄마 자리를 D가 되찾았으면 방장은 그대로 엄마 자리일 수도 있다
    const crown = await B.page.locator('.seat', { hasText: '👑' }).textContent();
    assert.ok(/엄마|아빠/.test(crown), `방장 표시: ${crown}`);
  });
  await B.page.screenshot({ path: `${SHOTS}/5-게임중.png` });
  log('방장 표시 확인 OK');
  for (const p of [B, C, D]) await p.ctx.close();
});

// ── 여기부터 게임마다: 이모(세로 폰, 방장)와 삼촌(세로 폰), NPC 둘 ──
const E = await newPhone('이모');
await E.page.goto(BASE);
await E.page.getByRole('button', { name: '이모', exact: true }).click();
await E.page.getByRole('button', { name: '저장' }).click();
await E.page.getByRole('button', { name: /방 만들기/ }).click();
await E.page.locator('.room-code b').waitFor();
const code2 = (await E.page.locator('.room-code b').textContent()).trim();
const F = await newPhone('삼촌');
await F.page.goto(`${BASE}?방=${code2}`);
await F.page.getByRole('button', { name: '삼촌', exact: true }).click();
await F.page.getByRole('button', { name: '입장하기' }).click();
await F.page.locator('.lobby').waitFor();
await E.page.locator('.add-npc').click();
await E.page.locator('.npc-level-pick').getByRole('button', { name: '🌱 쉬움' }).click();
await E.page.getByText('느긋한 거북이').waitFor();
await E.page.locator('.add-npc').click();
await E.page.locator('.npc-level-pick').getByRole('button', { name: '🔥 어려움' }).click();
await E.page.getByText('허풍 여우').waitFor(); // 어려움은 어울리는 성격(여우)이 먼저
await F.page.getByRole('button', { name: /NPC 어려움/ }).click(); // 작은 칸을 누르면 그 사람 창
await F.page.locator('.person', { hasText: '어려움' }).waitFor(); // 방장 아닌 사람에게는 글로 보인다
await F.page.getByRole('button', { name: '다 됐어요' }).click();
await setRule(E.page, ['라운드', '3']); // 라운드 3
await fact(F.page, '라운드', '3').waitFor(); // 방장 아닌 사람에게도 보인다

/** 어디에 있든 대기실로 (앞 게임이 중간에 실패했어도) */
async function home() {
  for (let i = 0; i < 12; i++) {
    if (await E.page.locator('.lobby').isVisible()) return;
    const b = E.page.getByRole('button', { name: '대기실로' }).first();
    if (await b.isVisible()) await b.click({ timeout: 2000 }).catch(() => {});
    await sleep(500);
  }
}
const GAMES = [];
const game = (name, run) => GAMES.push([name, run]);

// ── 1단계: 주사위 마당 ──
game('주사위 마당', async () => {
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.screenshot({ path: `${SHOTS}/6-주사위마당-대기실.png` });

  async function playBigRound(withReroll) {
    for (const p of [E, F]) await p.page.getByRole('button', { name: '🎲 굴리기' }).click({ timeout: 15000 });
    if (withReroll) {
      await E.page.locator('.die-btn').first().click();
      await E.page.screenshot({ path: `${SHOTS}/7a-다시굴리기고르기.png` });
      await E.page.getByRole('button', { name: /고른 것 다시/ }).click();
    } else {
      await E.page.getByRole('button', { name: '✋ 이대로!' }).click();
    }
    await F.page.getByRole('button', { name: '✋ 이대로!' }).click();
    await E.page.locator('.win-plate').filter({ hasText: /🏆|이월/ }).waitFor({ timeout: 20000 });
  }
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.roulette').waitFor({ timeout: 8000 });
  await playBigRound(true);
  await E.page.screenshot({ path: `${SHOTS}/7-큰수대결.png` });
  log('큰 수 대결: 굴리기 · 골라서 다시 굴리기 · 결과 OK');
  await playBigRound(false);
  await playBigRound(false);
  await E.page.locator('.ranking').waitFor({ timeout: 20000 });
  await E.page.screenshot({ path: `${SHOTS}/8-최종순위.png` });
  const chipsSum = await E.page.locator('.ranking li').count();
  assert.equal(chipsSum, 4);
  log('3라운드 끝 → 최종 순위 OK');

  // 목표 숫자 만들기
  await home();
  await setRule(E.page, ['모드', '🎯 목표 숫자 만들기']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) {
    await p.page.locator('.target').waitFor({ timeout: 8000 });
    const keys = p.page.locator('.die-key');
    await keys.nth(0).click();
    await p.page.getByRole('button', { name: '×', exact: true }).click();
    await keys.nth(1).click();
    await p.page.getByRole('button', { name: /이 식으로 낼래요/ }).click();
  }
  await E.page.locator('.win-plate').filter({ hasText: /🏆|이월/ }).waitFor({ timeout: 20000 });
  await E.page.screenshot({ path: `${SHOTS}/9-목표숫자.png` });
  log('목표 숫자 만들기: 식 내기 · 결과 OK');

  // 맞히기 (주사위 1개 · 눈 하나)
  await home();
  await setRule(E.page, ['모드', '🔮 맞히기'], ['주사위 개수', '1개'], ['질문', '눈 하나']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) await p.page.locator('.choices button').first().click({ timeout: 8000 });
  await E.page.locator('.win-plate').filter({ hasText: /🏆|이월/ }).waitFor({ timeout: 20000 });
  log('맞히기 (주사위 1개): 고르기 · 결과 OK');

  // 한 방 대결
  await home();
  await setRule(E.page, ['모드', '⚡ 한 방 대결']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) await p.page.getByRole('button', { name: '🎲 굴리기' }).click({ timeout: 15000 });
  await E.page.locator('.win-plate, .result-line').filter({ hasText: /🏆|동점/ }).waitFor({ timeout: 20000 });
  log('한 방 대결: 굴리기 · 결과 OK');

  // 다 같이 욕심 주사위: 한 사람은 멈추고, 한 사람은 계속 (라운드 결과까지)
  await home();
  await setRule(E.page, ['모드', '🐷 다 같이 욕심 주사위']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.win-plate').or(E.page.getByRole('button', { name: '✋ 멈춤' })).first().waitFor({ timeout: 15000 });
  if (await E.page.getByRole('button', { name: '✋ 멈춤' }).isVisible()) await E.page.getByRole('button', { name: '✋ 멈춤' }).click();
  await E.page.locator('.win-plate').waitFor({ timeout: 150000 }); // 안 고르면 5초마다 계속: 꽝이 나올 때까지
  log('다 같이 욕심 주사위: 멈춤 · 라운드 결과 OK');
});

// ── 심판 폰이 프로필을 꾸며도 게임은 간다 (0.73.0: 방 화면이 사라져 심판까지 멈췄다) ──
game('꾸미는 동안에도 심판', async () => {
  await home();
  await pickGame(E.page, 'practice');
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  const roll = F.page.getByRole('button', { name: /굴리기/ }).first();
  await roll.waitFor({ timeout: 8000 });
  await E.page.getByRole('button', { name: '설정' }).click();
  await E.page.getByRole('button', { name: /내 프로필 바꾸기/ }).click();
  await E.page.locator('.pf-stage').waitFor();
  await roll.click();
  await roll.waitFor({ state: 'hidden', timeout: 5000 }); // 심판이 받아 주면 단추가 사라진다
  await E.page.locator('.pf-act').getByRole('button', { name: '저장' }).click();
  await E.page.locator('.pf-stage').waitFor({ state: 'detached' });
  await E.page.getByRole('button', { name: '대기실로' }).first().click();
});

// ── 2단계: 추이니우 (사람 둘 + NPC 둘) ──
game('추이니우', async () => {
  await home();
  await pickGame(E.page, 'chuiniu');
  await setRule(E.page, ['판 수', '3']);
  await fact(F.page, '판 수', '3').waitFor();
  await F.page.getByText('짜이').first().waitFor(); // 스위치 설명이 방장 아닌 사람에게도 보인다
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.screenshot({ path: `${SHOTS}/10-추이니우-대기실.png` });
  await E.page.getByRole('button', { name: '▶ 시작' }).click();

  // 내 컵은 나에게만: 내 주사위 5개는 보이고, 남의 컵은 닫혀 있다
  for (const p of [E, F]) {
    await p.page.locator('.my-cup .die-face').first().waitFor({ timeout: 8000 });
    assert.equal(await p.page.locator('.my-cup .die-face').count(), 5);
    assert.equal(await p.page.locator('.cup-open').count(), 0);
  }
  const eDice = await E.page.locator('.my-cup').textContent();
  log('추이니우: 내 컵만 보임 OK');

  // 차례가 오면 번갈아 부르기 · 카이. 3판이 끝날 때까지
  const acts = new Map([[E, 0], [F, 0]]);
  let sawPicker = false;
  let sawReveal = false;
  const until = Date.now() + 150_000;
  while (Date.now() < until) {
    if (await E.page.locator('.ranking').isVisible()) break;
    if (!sawReveal && await E.page.locator('.cup-open').first().isVisible()) {
      sawReveal = true;
      await sleep(4500);
      await E.page.screenshot({ path: `${SHOTS}/12-추이니우-열기.png` });
      assert.ok(await E.page.locator('.cup-open').count() >= 2);
    }
    for (const p of [E, F]) {
      const kai = p.page.getByRole('button', { name: '카이! 🫵' });
      const bid = p.page.getByRole('button', { name: /📣 부르기/ });
      if (!(await bid.isVisible())) continue;
      if (!sawPicker) { sawPicker = true; await p.page.screenshot({ path: `${SHOTS}/11-추이니우-부르기.png` }); }
      const n = acts.get(p);
      acts.set(p, n + 1);
      if (n % 2 === 1 && await kai.isVisible()) await kai.click();
      else if (await usable(bid)) await bid.click();
      else await kai.click();
      await sleep(300);
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 5000 });
  assert.ok(sawPicker && sawReveal);
  assert.equal(await E.page.locator('.ranking li').count(), 4);
  await E.page.screenshot({ path: `${SHOTS}/13-추이니우-끝.png` });
  log(`추이니우: 부르기 · 카이 · 컵 열기 · 3판 끝 OK (사람 행동 ${acts.get(E) + acts.get(F)}번, 처음 내 컵 ${eDice?.replace(/\s+/g, ' ')})`);
});

// ── 3단계: 블랙잭 (사람 둘 + NPC 둘, 5판) ──
game('블랙잭', async () => {
  await home();
  await pickGame(E.page, 'blackjack');
  await setRule(E.page, ['판 수', '5']);
  await fact(F.page, '판 수', '5').waitFor();
  await F.page.getByText('더블다운').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.screenshot({ path: `${SHOTS}/14-블랙잭-대기실.png` });
  await E.page.getByRole('button', { name: '▶ 시작' }).click();

  // 걸기: 둘 다 고른다
  await E.page.getByRole('button', { name: '🪙 50', exact: true }).click({ timeout: 8000 });
  await E.page.screenshot({ path: `${SHOTS}/15-블랙잭-걸기.png` });
  await F.page.getByRole('button', { name: '🪙 10', exact: true }).click({ timeout: 8000 });

  // 카드를 받으면 딜러 두 번째 카드는 엎어져 있다 (내가 고르는 동안)
  let sawHidden = false;
  let sawResult = false;
  let hits = 0;
  const bjUntil = Date.now() + 150_000;
  while (Date.now() < bjUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    if (!sawResult && await E.page.locator('.bj-out').first().isVisible()) {
      sawResult = true;
      await E.page.screenshot({ path: `${SHOTS}/17-블랙잭-결과.png` });
    }
    for (const p of [E, F]) {
      const bet = p.page.getByRole('button', { name: '🪙 10', exact: true });
      if (await bet.isVisible() && await usable(bet)) { await bet.click(); continue; }
      const stand = p.page.getByRole('button', { name: '✋ 스탠드' });
      if (!(await stand.isVisible())) continue;
      if (!sawHidden) {
        sawHidden = true;
        assert.equal(await p.page.locator('.dealer .card.back').count(), 1, '딜러 두 번째 카드가 엎어져 있다');
        assert.equal(await p.page.locator('.dealer .card:not(.back)').count(), 1);
        await p.page.screenshot({ path: `${SHOTS}/16-블랙잭-고르기.png` });
      }
      // 엄마 쪽은 처음에 한 번 히트해 본다
      if (p === E && hits === 0) { hits++; await p.page.getByRole('button', { name: '👆 히트' }).click(); }
      else await stand.click();
      await sleep(300);
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 5000 });
  assert.ok(sawHidden && sawResult);
  assert.equal(await E.page.locator('.ranking li').count(), 4);
  await E.page.screenshot({ path: `${SHOTS}/18-블랙잭-끝.png` });
  log(`블랙잭: 걸기 · 딜러 카드 엎음 · 히트/스탠드 · 결과 · 5판 끝 OK (히트 ${hits}번)`);
});

// ── 4단계: 원카드 (사람 둘 + NPC 둘, 1판) ──
game('원카드', async () => {
  await home();
  await pickGame(E.page, 'onecard');
  await setRule(E.page, ['제한시간', '10초']);
  await fact(F.page, '제한시간', '10초').waitFor();
  await F.page.getByText('원카드 외치기').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.screenshot({ path: `${SHOTS}/19-원카드-대기실.png` });
  await E.page.getByRole('button', { name: '▶ 시작' }).click();

  // 내 손패 7장은 나에게만, 남은 장수만 보인다
  for (const p of [E, F]) {
    await p.page.locator('.oc-hand .card').first().waitFor({ timeout: 8000 });
    assert.equal(await p.page.locator('.oc-hand .card').count(), 7);
    assert.ok(await p.page.locator('.oc-count').count() >= 3);
  }
  log('원카드: 내 손패만 보임 OK');

  let ocPlays = 0;
  let ocDraws = 0;
  let sawTurn = false;
  let sawResult2 = false;
  const ocUntil = Date.now() + 300_000;
  while (Date.now() < ocUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    if (!sawResult2 && await E.page.locator('.win-plate').isVisible()) {
      sawResult2 = true;
      await E.page.screenshot({ path: `${SHOTS}/21-원카드-결과.png` });
    }
    for (const p of [E, F]) {
      const mine = p.page.locator('.oc-call.mine');
      if (await mine.isVisible()) { await mine.click(); continue; }
      const pick = p.page.locator('.suit-key').first();
      if (await pick.isVisible()) { await pick.click(); continue; }
      const drawBtn = p.page.getByRole('button', { name: /먹/ });
      if (!(await drawBtn.isVisible())) continue;
      if (!sawTurn) { sawTurn = true; await p.page.screenshot({ path: `${SHOTS}/20-원카드-차례.png` }); }
      const can = p.page.locator('.oc-hand button.card.can');
      if (await can.count() > 0) { ocPlays++; await can.first().click({ position: CORNER }); }
      else { ocDraws++; await drawBtn.click(); }
      await sleep(300);
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 5000 });
  assert.ok(sawTurn && sawResult2);
  assert.equal(await E.page.locator('.ranking li').count(), 4);
  await E.page.screenshot({ path: `${SHOTS}/22-원카드-끝.png` });
  log(`원카드: 내기 · 먹기 · 원카드 · 결과 · 끝 OK (사람이 낸 것 ${ocPlays}번, 먹은 것 ${ocDraws}번)`);
});

// ── 확장안: 도둑잡기 (사람 둘 + NPC 둘, 1판) ──
game('도둑잡기', async () => {
  await home();
  await pickGame(E.page, 'thief');
  await F.page.getByText('손가락 올리기').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) {
    await p.page.locator('.th-hand .card').first().waitFor({ timeout: 8000 });
    // 남의 손패는 장수만 (0장이 아니게: 공개 화면의 장수가 화면까지 온다)
    assert.ok(await p.page.locator('.oc-count', { hasText: /×[1-9]/ }).count() >= 2);
  }
  await E.page.screenshot({ path: `${SHOTS}/22a-도둑잡기-시작.png` });
  let thDraws = 0;
  let sawPick = false;
  let sawThief = false;
  const thUntil = Date.now() + 300_000;
  while (Date.now() < thUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    if (!sawThief && await E.page.locator('.win-plate').isVisible()) {
      sawThief = true;
      await E.page.screenshot({ path: `${SHOTS}/22c-도둑잡기-도둑.png` });
    }
    for (const p of [E, F]) {
      const backs = p.page.locator('.th-row button.card');
      if (await backs.count() === 0) continue;
      if (!sawPick) { sawPick = true; await p.page.screenshot({ path: `${SHOTS}/22b-도둑잡기-뽑기.png` }); }
      // 손가락 올리기가 켜져 있어서 두 번 누르면 뽑는다
      await backs.first().click({ position: CORNER });
      await sleep(300);
      const go = p.page.getByRole('button', { name: /이 카드 뽑기/ });
      if (await go.isVisible()) { await go.click(); thDraws++; }
      await sleep(300);
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 5000 });
  assert.ok(sawPick && sawThief);
  assert.equal(await E.page.locator('.ranking li').count(), 4);
  await E.page.screenshot({ path: `${SHOTS}/22d-도둑잡기-끝.png` });
  log(`도둑잡기: 내 손패만 보임 · 손가락 올리고 뽑기 · 도둑 공개 · 끝 OK (사람이 뽑은 것 ${thDraws}번)`);
});

// ── 확장안: 거짓말 카드 (사람 둘 + NPC 둘, 1판) ──
game('거짓말 카드', async () => {
  await home();
  await pickGame(E.page, 'liar');
  await F.page.getByText('거짓말! 받는 시간').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) await p.page.locator('.oc-hand .card').first().waitFor({ timeout: 8000 });
  await E.page.screenshot({ path: `${SHOTS}/22e-거짓말카드-시작.png` });
  let lcPlays = 0;
  let lcCalls = 0;
  let sawLcReveal = false;
  const lcUntil = Date.now() + 360_000;
  while (Date.now() < lcUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    if (!sawLcReveal && await E.page.locator('.lc-reveal').isVisible()) {
      sawLcReveal = true;
      await E.page.screenshot({ path: `${SHOTS}/22f-거짓말카드-뒤집기.png` });
    }
    for (const p of [E, F]) {
      const callBtn = p.page.locator('.lc-call');
      if (await callBtn.isVisible()) {
        // 세 번에 한 번 외치고 나머지는 넘어간다
        if (lcCalls++ % 3 === 0) await callBtn.click();
        else await p.page.getByRole('button', { name: /넘어가기/ }).click();
        continue;
      }
      const cards = p.page.locator('.oc-hand button.card');
      const send = p.page.getByRole('button', { name: /내기$/ });
      if (await send.isVisible() && await cards.count() > 0) {
        const truth = p.page.locator('.oc-hand button.card.can');
        await (await truth.count() > 0 ? truth.first() : cards.first()).click({ position: CORNER });
        // 누르기 직전에 차례가 끝날 수도 있다 (고른 카드가 지워지던 버그는 0.74.0 에서 고침)
        if (await send.click({ timeout: 5000 }).then(() => true, () => false)) lcPlays++; else assert.ok(!(await send.isVisible()), '카드를 골랐는데 내기 단추가 안 켜진다');
      }
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 5000 });
  assert.ok(lcPlays > 0);
  assert.equal(await E.page.locator('.ranking li').count(), 4);
  await E.page.screenshot({ path: `${SHOTS}/22g-거짓말카드-끝.png` });
  log(`거짓말 카드: 내기 · 거짓말! · 넘어가기 · 끝 OK (사람이 낸 것 ${lcPlays}번, 뒤집기 봄: ${sawLcReveal})`);
});

// ── 확장안: 훌라 (사람 둘 + NPC 둘, 1판) ──
game('훌라', async () => {
  await home();
  await pickGame(E.page, 'hula');
  await F.page.getByText('처음 등록 최소 점수').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) await p.page.locator('.oc-hand .card').first().waitFor({ timeout: 8000 });
  await E.page.screenshot({ path: `${SHOTS}/22h1-훌라-시작.png` });
  let hlTurns = 0;
  let hlMelds = 0;
  const hlUntil = Date.now() + 360_000;
  while (Date.now() < hlUntil) {
    if (await E.page.locator('.win-plate').isVisible()) break;
    for (const p of [E, F]) {
      const pg = p.page;
      const thanks = pg.getByRole('button', { name: /땡큐!/ }).first();
      if (await thanks.isVisible()) { await thanks.click(); continue; }
      const draw = pg.getByRole('button', { name: /덱에서 한 장/ });
      if (await draw.isVisible()) { await draw.click(); hlTurns++; continue; }
      const find = pg.getByRole('button', { name: /묶음 찾아 주기/ });
      if (await find.isVisible()) {
        // 등록할 수 있으면 등록, 아니면 첫 카드를 버린다
        if (!(await find.click({ timeout: 2000 }).then(() => true, () => false))) continue; // 누르기 직전에 차례가 끝났다
        const meld = pg.getByRole('button', { name: /등록$/ });
        if (await usable(meld)) { await meld.click(); hlMelds++; if (hlMelds === 1) await pg.screenshot({ path: `${SHOTS}/22h2-훌라-등록.png` }); continue; }
        // 차례 시간이 끝나면 손패가 다시 그려져서 사라질 수 있다 → 짧게만 기다린다
        await pg.locator('.oc-hand button.card').first().click({ position: CORNER, timeout: 3000 }).catch(() => {});
        const drop = pg.getByRole('button', { name: /버리기/ });
        if (await usable(drop)) await drop.click();
      }
    }
    await sleep(300);
  }
  await E.page.locator('.win-plate').waitFor({ timeout: 5000 });
  assert.ok(hlTurns > 0);
  await E.page.screenshot({ path: `${SHOTS}/22h3-훌라-끝.png` });
  log(`훌라: 가져오기 · 등록 · 버리기 · 끝 OK (사람 차례 ${hlTurns}번, 등록 ${hlMelds}번)`);
});

// ── 세븐 포커 (사람 둘 + NPC 둘, 1판) ──
game('세븐 포커', async () => {
  await home();
  await pickGame(E.page, 'sevenpoker');
  await setRule(E.page, ['판 수', '1판']);
  await F.page.getByText('기본 판돈').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) await p.page.locator('.oc-hand .card').first().waitFor({ timeout: 8000 });
  await sleep(1800); // 카드를 나눠 주는 연출이 끝나야 손패가 보인다
  // 고르기: 첫 카드 버리고 둘째 카드 보이기
  for (const p of [E, F]) {
    const cards = p.page.locator('.oc-hand button.card');
    // 버린 카드를 다시 누르면 되돌아온다 (0.56.1)
    await cards.nth(2).click({ position: CORNER });
    await p.page.locator('.sp-card.drop').waitFor();
    await cards.nth(2).click({ position: CORNER });
    await p.page.getByText('1) 버릴 카드를 골라요').waitFor();
    assert.equal(await p.page.locator('.sp-card.drop').count(), 0);
    await cards.nth(0).click({ position: CORNER });
    await cards.nth(1).click({ position: CORNER });
    await p.page.getByRole('button', { name: /정했어요/ }).click();
  }
  await E.page.screenshot({ path: `${SHOTS}/22h4-세븐포커-고르기.png` });
  let spBets = 0;
  const spUntil = Date.now() + 300_000;
  while (Date.now() < spUntil) {
    if (await E.page.locator('.win-plate').isVisible() || await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const pg = p.page;
      for (const name of [/체크/, /콜 🪙/]) {
        const b = pg.getByRole('button', { name }).first();
        if (await b.isVisible()) { await b.click(); spBets++; if (spBets === 1) await pg.screenshot({ path: `${SHOTS}/22h5-세븐포커-베팅.png` }); break; }
      }
    }
    await sleep(300);
  }
  await E.page.locator('.win-plate, .ranking').first().waitFor({ timeout: 10000 });
  assert.ok(spBets > 0);
  await E.page.screenshot({ path: `${SHOTS}/22h6-세븐포커-끝.png` });
  log(`세븐 포커: 고르기 · 체크 · 콜 · 족보 비교 · 끝 OK (사람이 건 것 ${spBets}번)`);
});

// ── 텍사스 홀덤 (사람 둘 + NPC 둘, 한 판 결과까지) ──
game('텍사스 홀덤', async () => {
  await home();
  await pickGame(E.page, 'holdem');
  await setRule(E.page, ['판 수', '3판']);
  await F.page.getByText('빅 블라인드').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) await p.page.locator('.oc-hand .card').first().waitFor({ timeout: 8000 });
  let hdBets = 0;
  let hdResult = false;
  const hdUntil = Date.now() + 400_000;
  while (Date.now() < hdUntil) {
    if (await E.page.locator('.ranking').isVisible()) break; // 3판 끝
    if (!hdResult && await E.page.locator('.win-plate').isVisible()) { hdResult = true; await E.page.screenshot({ path: `${SHOTS}/22h8-홀덤-결과.png` }); }
    for (const p of [E, F]) {
      const pg = p.page;
      for (const name of [/체크/, /콜 🪙/]) {
        const b = pg.getByRole('button', { name }).first();
        if (await b.isVisible()) { await b.click(); hdBets++; if (hdBets === 1) await pg.screenshot({ path: `${SHOTS}/22h7-홀덤-베팅.png` }); break; }
      }
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 10000 });
  assert.ok(hdBets > 0 && hdResult);
  log(`텍사스 홀덤: 블라인드 · 체크 · 콜 · 가운데 카드 · 족보 비교 · 3판 끝 OK (사람이 건 것 ${hdBets}번)`);
});

// ── 인디언 포커 (사람 둘 + NPC 둘, 5판) ──
game('인디언 포커', async () => {
  await home();
  await pickGame(E.page, 'indian');
  await setRule(E.page, ['판 수', '5판']);
  await F.page.getByText('가장 높은 카드 폴드 벌금').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  // 내 카드는 뒷면 🙈, 남의 카드는 앞면
  for (const p of [E, F]) {
    await p.page.locator('.in-forehead b', { hasText: '🙈' }).waitFor({ timeout: 8000 });
    assert.ok(await p.page.locator('.in-forehead .card:not(.back)').count() >= 3, '남의 카드 셋이 보여야 함');
  }
  await E.page.screenshot({ path: `${SHOTS}/22h9-인디언포커.png` });
  let inBets = 0;
  const inUntil = Date.now() + 300_000;
  while (Date.now() < inUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      for (const name of [/체크/, /콜 🪙/]) {
        const b = p.page.getByRole('button', { name }).first();
        if (await b.isVisible()) { await b.click(); inBets++; break; }
      }
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 10000 });
  assert.ok(inBets > 0);
  log(`인디언 포커: 내 카드만 안 보임 · 체크 · 콜 · 5판 끝 OK (사람이 건 것 ${inBets}번)`);
});

// ── 대부호 (사람 둘 + NPC 둘, 1판) ──
game('대부호', async () => {
  await home();
  await pickGame(E.page, 'tycoon');
  await setRule(E.page, ['판 수', '1판']);
  await F.page.getByText('카드 바치기').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) await p.page.locator('.oc-hand .card').first().waitFor({ timeout: 8000 });
  let dfMoves = 0;
  const dfUntil = Date.now() + 300_000;
  while (Date.now() < dfUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const pg = p.page;
      const pass = pg.getByRole('button', { name: /패스/ });
      if (await pass.isVisible()) { await pass.click(); dfMoves++; continue; }
      // 판이 비었으면 가장 약한 카드 한 장 내기
      if (await pg.getByRole('button', { name: /카드를 골라요/ }).isVisible()) {
        // 낼 수 있는 한 장을 찾을 때까지 하나씩 골라 본다 (못 내는 카드면 다시 눌러 뺀다)
        const cards = pg.locator('.oc-hand button.card');
        const n = await cards.count();
        for (let k = 0; k < n; k++) {
          await cards.nth(k).click({ position: CORNER });
          const go = pg.getByRole('button', { name: /1장 내기/ });
          if (await usable(go)) { await go.click(); break; }
          await cards.nth(k).click({ position: CORNER });
        }
        dfMoves++;
        if (dfMoves === 1) await pg.screenshot({ path: `${SHOTS}/22i0-대부호.png` });
      }
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 10000 });
  assert.ok(dfMoves > 0);
  log(`대부호: 내기 · 패스 · 계급 · 끝 OK (사람이 둔 것 ${dfMoves}번)`);
});

// ── 세븐 · 7 늘어놓기 (사람 둘 + NPC 둘, 1판) ──
game('세븐 · 7 늘어놓기', async () => {
  await home();
  await pickGame(E.page, 'sevens');
  await F.page.getByText('순위 하나당').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.sv-board').waitFor({ timeout: 8000 });
  await E.page.screenshot({ path: `${SHOTS}/22h7-세븐-시작.png` });
  let svPlays = 0;
  const svUntil = Date.now() + 300_000;
  while (Date.now() < svUntil) {
    if (await E.page.locator('.win-plate').isVisible() || await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const pg = p.page;
      const card = pg.locator('.oc-hand button.card.can').first();
      if (await card.isVisible()) { await card.click({ position: CORNER }); svPlays++; continue; }
      const passBtn = pg.getByRole('button', { name: /패스/ });
      if (await passBtn.isVisible() && await usable(passBtn)) await passBtn.click();
    }
    await sleep(300);
  }
  await E.page.locator('.win-plate, .ranking').first().waitFor({ timeout: 10000 });
  assert.ok(svPlays > 0);
  await E.page.screenshot({ path: `${SHOTS}/22h8-세븐-끝.png` });
  log(`세븐: 이어 내기 · 패스 · 순위 OK (사람이 낸 것 ${svPlays}번)`);
});

// ── 윷놀이 (사람 둘 + NPC 둘, 두 편, 말 2개, 1판) ──
game('윷놀이', async () => {
  await home();
  await pickGame(E.page, 'yut');
  await setRule(E.page, ['편', '🤝 두 편'], ['말', '2개 (빠른 판)']);
  await fact(F.page, '말', '2개 (빠른 판)').waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.yu-board').waitFor({ timeout: 8000 });
  let yuThrows = 0;
  let yuMoves = 0;
  const yuUntil = Date.now() + 300_000;
  while (Date.now() < yuUntil) {
    if (await E.page.locator('.win-plate').isVisible() || await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const roll = p.page.locator('.yu-throw');
      if (await roll.isVisible() && await usable(roll)) { await roll.click(); if (++yuThrows === 1) { await sleep(700); await p.page.screenshot({ path: `${SHOTS}/22h9-윷놀이-던지기.png` }); } continue; }
      const opt = p.page.locator('.yu-opt').first();
      if (await opt.isVisible()) { if (++yuMoves === 2) await p.page.screenshot({ path: `${SHOTS}/22ha-윷놀이-고르기.png` }); await opt.click({ timeout: 1000 }).catch(() => {}); }
    }
    await sleep(300);
  }
  await E.page.locator('.win-plate, .ranking').first().waitFor({ timeout: 10000 });
  assert.ok(yuThrows > 0);
  await E.page.screenshot({ path: `${SHOTS}/22hb-윷놀이-끝.png` });
  log(`윷놀이: 던지기 · 말 옮기기 · 두 편 · 끝 OK (사람이 던진 것 ${yuThrows}번, 옮긴 것 ${yuMoves}번)`);
});

// ── 초성 퀴즈 (사람 둘 + NPC 둘, 5문제). 답은 몰라도 된다: 틀린 답 하나를 보내고 끝까지 간다 ──
game('초성 퀴즈', async () => {
  await home();
  await pickGame(E.page, 'chosung');
  await setRule(E.page, ['문제 수', '5문제'], ['제한시간', '15초']);
  await fact(F.page, '문제 수', '5문제').waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  const cqInput = E.page.getByLabel('답 쓰기');
  await E.page.locator('.cq-mid.play').waitFor({ timeout: 15000 });
  await cqInput.fill('가'.repeat(await E.page.locator('.cq-tiles > span').count() + 1));
  await cqInput.press('Enter');
  await E.page.locator('.cq-note', { hasText: '글자로 써 주세요' }).waitFor({ timeout: 3000 });
  await E.page.screenshot({ path: `${SHOTS}/22hc-초성-문제.png` });
  await E.page.locator('.cq-mid.result').waitFor({ timeout: 25000 });
  await F.page.screenshot({ path: `${SHOTS}/22hd-초성-정답.png` });
  await E.page.locator('.ranking').waitFor({ timeout: 150_000 });
  log('초성 퀴즈: 글자 수 알림 · 정답 보기 · 순위 OK');
});

// ── 찌릿! 통했다 (사람 둘 + NPC 둘, 세 판). 한 명은 쓰고 한 명은 보기에서 고른다 ──
game('찌릿! 통했다', async () => {
  await home();
  await pickGame(E.page, 'jjirit');
  await setRule(E.page, ['주제', '🧸 아이도 쉬운 것'], ['판 수', '3판'], ['쓰는 시간', '20초']);
  await fact(F.page, '판 수', '3판').waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.getByLabel('낱말 쓰기').fill('사과');
  await E.page.getByRole('button', { name: '정했다!' }).click();
  await E.page.locator('.jj-sent', { hasText: '사과' }).waitFor({ timeout: 5000 });
  await F.page.getByRole('button', { name: '보기에서 고르기' }).click();
  await F.page.locator('.jj-cards .btn').first().click();
  await E.page.screenshot({ path: `${SHOTS}/22he-통했다-쓰기.png` });
  await E.page.locator('.jj-row.open').first().waitFor({ timeout: 30000 });
  await F.page.screenshot({ path: `${SHOTS}/22hf-통했다-열기.png` });
  await E.page.locator('.jj-end').waitFor({ timeout: 200_000 });
  await E.page.screenshot({ path: `${SHOTS}/22hg-통했다-끝.png` });
  log('찌릿! 통했다: 쓰기 · 보기에서 고르기 · 실 열기 · 끝 화면 OK');
});

// ── 빙고 (사람 둘 + NPC 둘, 3 × 3, 한 줄) ──
game('빙고', async () => {
  await home();
  await pickGame(E.page, 'bingo');
  await setRule(E.page, ['작을수록 빨리', '3 × 3 (빠른 판)'], ['몇 줄', '1줄']);
  await fact(F.page, '몇 줄', '1줄').waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.bg-board').waitFor({ timeout: 8000 });
  const bgFirst = await E.page.locator('.bg-cell').first().textContent();
  await E.page.locator('.bg-cell').first().click();
  await E.page.locator('.bg-cell').nth(4).click();
  assert.equal(await E.page.locator('.bg-cell').nth(4).textContent(), bgFirst, '두 칸을 누르면 자리가 바뀐다');
  for (const p of [E, F]) await p.page.getByRole('button', { name: '✅ 이대로 할게요' }).click();
  const bgUntil = Date.now() + 120_000;
  while (Date.now() < bgUntil) {
    if (await E.page.locator('.win-plate').isVisible() || await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const cell = p.page.locator('.bg-board.tap .bg-cell:not([disabled])').first();
      if (!(await cell.isVisible())) continue;
      await cell.click({ timeout: 1000 }).catch(() => {});
      await p.page.getByRole('button', { name: /부르기$/ }).click({ timeout: 1000 }).catch(() => {});
    }
    await sleep(300);
  }
  await E.page.locator('.win-plate, .ranking').first().waitFor({ timeout: 10000 });
  await E.page.screenshot({ path: `${SHOTS}/22he-빙고-끝.png` });
  log('빙고: 판 꾸미기 · 부르기 · 끝 OK');
});

// ── 섯다 (사람 둘 + NPC 둘, 5판, 한 장씩 두 번) ──
game('섯다', async () => {
  await home();
  await pickGame(E.page, 'seotda');
  await setRule(E.page, ['판 수', '5판'], ['패 받기', '한 장씩 두 번']);
  await fact(F.page, '판 수', '5판').waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.hw-hand').waitFor({ timeout: 8000 });
  await E.page.getByRole('button', { name: '📜 족보' }).click();
  await E.page.locator('.hw-ranks').first().waitFor();
  await E.page.screenshot({ path: `${SHOTS}/22hf-섯다-족보.png` });
  await E.page.getByRole('button', { name: '알겠어' }).click();
  let sdBets = 0;
  const sdUntil = Date.now() + 240_000;
  while (Date.now() < sdUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const call = p.page.locator('.bet-pad .btn.primary');
      if (await call.isVisible()) { await call.click({ timeout: 1000 }).catch(() => {}); if (++sdBets === 2) await p.page.screenshot({ path: `${SHOTS}/22hg-섯다-걸기.png` }); }
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 10000 });
  assert.ok(sdBets > 0);
  log(`섯다: 족보 · 걸기 · 끝 OK (사람이 건 것 ${sdBets}번)`);
});

// ── 고스톱 (사람 둘 + NPC 둘, 3판: 셋씩 돌아가며 친다) ──
game('고스톱', async () => {
  await home();
  await pickGame(E.page, 'gostop');
  await setRule(E.page, ['판 수', '3판']);
  await fact(F.page, '판 수', '3판').waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.gs-floor, .gs-sum').first().waitFor({ timeout: 8000 });
  await E.page.getByRole('button', { name: '📜 점수' }).click();
  await E.page.locator('.hw-ranks').first().waitFor();
  await E.page.getByRole('button', { name: '알겠어' }).click();
  let gsPlays = 0;
  const gsUntil = Date.now() + 300_000;
  while (Date.now() < gsUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const stop = p.page.getByRole('button', { name: '✋ 스톱' });
      if (await stop.isVisible()) { await p.page.screenshot({ path: `${SHOTS}/22hk-고스톱-고스톱.png` }); await stop.click({ timeout: 1000 }).catch(() => {}); continue; }
      const card = p.page.locator('.gs-hand button:not([disabled])').first();
      if (await card.isVisible()) await card.click({ timeout: 1000 }).catch(() => {});
      const go = p.page.locator('.gs-two .btn:not([disabled]), .gs-go .btn.primary:not([disabled])').first();
      if (await go.isVisible()) { await go.click({ timeout: 1000 }).catch(() => {}); if (++gsPlays === 3) await p.page.screenshot({ path: `${SHOTS}/22hl-고스톱-치기.png` }); }
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 10000 });
  assert.ok(gsPlays > 0);
  log(`고스톱: 점수표 · 치기 · 끝 OK (사람이 친 것 ${gsPlays}번)`);
});

// ── 땅따먹기 (사람 둘 + NPC 둘, 4 × 4) ──
game('땅따먹기', async () => {
  await home();
  await pickGame(E.page, 'dots');
  await setRule(E.page, ['작을수록 빨리', '4 × 4 (빠른 판)']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.dt-board').waitFor({ timeout: 8000 });
  let dtLines = 0;
  const dtUntil = Date.now() + 180_000;
  while (Date.now() < dtUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      const hit = p.page.locator('.dt-hit').first();
      if (!(await hit.isVisible())) continue;
      await hit.click({ timeout: 1000 }).catch(() => {});
      await p.page.getByRole('button', { name: '✏️ 여기에 긋기' }).click({ timeout: 1000 }).catch(() => {});
      if (++dtLines === 3) await p.page.screenshot({ path: `${SHOTS}/22hh-땅따먹기.png` });
    }
    await sleep(300);
  }
  await E.page.locator('.ranking').waitFor({ timeout: 10000 });
  assert.ok(dtLines > 0);
  log(`땅따먹기: 긋기 · 끝 OK (사람이 그은 것 ${dtLines}번)`);
});

// ── 장보기 카트 (사람 둘 + NPC 둘, 두 바퀴). 손을 안 대도 도우미가 끝까지 데려간다 ──
game('장보기 카트', async () => {
  await home();
  await pickGame(E.page, 'kart');
  await setRule(E.page, ['바퀴', '2바퀴']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.kt-pad').waitFor({ timeout: 8000 });
  await sleep(14_000);
  await F.page.keyboard.down('ArrowRight'); await sleep(400); await F.page.keyboard.up('ArrowRight');
  await F.page.screenshot({ path: `${SHOTS}/22hi-장보기카트.png` });
  assert.deepEqual(await E.page.locator('.kt-order li').count(), 4);
  await E.page.locator('.kt-result').waitFor({ timeout: 120_000 });
  await E.page.locator('.ranking').waitFor({ timeout: 20_000 });
  log('장보기 카트: 달리기 · 골인 · 끝 OK');
});

// ── 펑펑 꽃밭 (사람 둘 + NPC 둘, 하트 하나). ──
game('펑펑 꽃밭', async () => {
  await home();
  await pickGame(E.page, 'bloom');
  await setRule(E.page, ['하트', '1개'], ['시간', '1분']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.bl-plant').waitFor({ timeout: 8000 });
  await sleep(6_000);
  await F.page.keyboard.press('Space'); await F.page.keyboard.down('ArrowRight'); await sleep(500); await F.page.keyboard.up('ArrowRight');
  await F.page.screenshot({ path: `${SHOTS}/22hj-펑펑꽃밭.png` });
  assert.deepEqual(await E.page.locator('.bl-who li').count(), 4);
  await E.page.locator('.kt-result').waitFor({ timeout: 130_000 });
  await E.page.locator('.ranking').waitFor({ timeout: 20_000 });
  log('펑펑 꽃밭: 심기 · 끝 OK');
});

// ── 우당탕 분식집 (사람 둘 + NPC 둘, 골목 하루). 부엌은 그림판이라 자리를 재서 누른다 ──
game('우당탕 분식집', async () => {
  await home();
  await pickGame(E.page, 'bunsik');
  await setRule(E.page, ['가게', '골목'], ['하루 길이', '1분']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.bs-card').waitFor({ timeout: 8000 });
  await E.page.screenshot({ path: `${SHOTS}/22hk-분식집-메뉴.png` });
  await E.page.locator('.bs-card').waitFor({ state: 'detached', timeout: 15_000 });
  // 재료 통을 누르면 손에 든다. 자리는 날마다 섞이므로 아래 줄을 차례로 눌러 본다 (맨 끝은 음식물 통)
  const box = await E.page.locator('.mst.bunsik canvas').boundingBox(); const s = Math.min((box.width - 12) / 10, (box.height - 108) / 16); const spot = (x, y) => [box.x + 6 + (box.width - 12 - s * 10) / 2 + x * s, box.y + 50 + (box.height - 108 - s * 16) / 2 + y * s];
  const held = E.page.locator('.bs-hand', { hasText: /떡|고추장|면|달걀|어묵/ }).first(); for (const x of [3, 5, 7]) { await E.page.mouse.click(...spot(x, 15)); await E.page.waitForTimeout(1_500); if (await held.count()) break; } await held.waitFor({ timeout: 6000 });
  await E.page.mouse.click(...spot(0.95, 5.7)); await F.page.screenshot({ path: `${SHOTS}/22hl-분식집.png` });
  await E.page.locator('.bs-closed').waitFor({ timeout: 100_000 });
  await E.page.locator('.bs-final').waitFor({ timeout: 20_000 });
  assert.equal(await F.page.locator('.bs-praise li').count(), 4);
  log('우당탕 분식집: 집기 · 하루 끝 · 칭찬 OK');
});

// ── 김장독을 지켜라 (사람 둘 + NPC 둘, 뒷마당 다섯 떼). 마당은 그림판이라 자리를 재서 누른다 ──
game('김장독을 지켜라', async () => {
  await home();
  await pickGame(E.page, 'kimjang');
  await setRule(E.page, ['마당', '뒷마당'], ['길이', '짧게 (다섯 떼)']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.kj-card').waitFor({ timeout: 8000 });
  await E.page.screenshot({ path: `${SHOTS}/22hm-김장독-안내.png` });
  await E.page.locator('.kj-foot').waitFor({ timeout: 15_000 });
  // 빈 자리(3.4, 3.9)를 누르면 무기 넷이 나오고, 고추총을 세우면 다른 폰의 배춧잎도 같이 준다
  const box = await E.page.locator('.mst.kimjang canvas').boundingBox(); const s = Math.floor(Math.min((box.width - 12) / 10, (box.height - 164) / 13) * 4) / 4;
  await E.page.mouse.click(box.x + 6 + (box.width - 12 - s * 10) / 2 + 3.4 * s, box.y + 50 + (box.height - 164 - s * 13) / 2 + 3.9 * s);
  assert.equal(await E.page.locator('.kj-arms button').count(), 4);
  await E.page.screenshot({ path: `${SHOTS}/22hn-김장독-무기.png` });
  await E.page.locator('.kj-arms button').first().click();
  await F.page.waitForFunction(() => Number(document.querySelector('.kj-chip.leaf b')?.textContent) <= 120, null, { timeout: 6000 });
  await E.page.locator('.kj-closed').waitFor({ timeout: 220_000 });
  await F.page.screenshot({ path: `${SHOTS}/22ho-김장독-끝.png` });
  await E.page.locator('.bs-final').waitFor({ timeout: 20_000 });
  assert.equal(await F.page.locator('.bs-praise li').count(), 4);
  log('김장독을 지켜라: 세우기 · 한 마당 끝 · 칭찬 OK');
});

// ── 콩알총 대소동 (사람 둘 + NPC 둘, 첫 물결만). 들판은 그림판이라 방향키로 걷는다 ──
game('콩알총 대소동', async () => {
  await home();
  await pickGame(E.page, 'kong');
  await setRule(E.page, ['매운맛', '순한맛'], ['길이', '물결 5 (6분쯤)']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) { await p.page.locator('.kg-card').first().waitFor({ timeout: 8000 }); assert.equal(await p.page.locator('.kg-card').count(), 3); }
  await E.page.screenshot({ path: `${SHOTS}/22hm-콩알총-카드.png` });
  for (const p of [E, F]) await p.page.locator('.kg-card').first().click();
  await E.page.locator('.kg-intro').waitFor({ timeout: 10_000 });
  await E.page.locator('.kg-intro').waitFor({ state: 'detached', timeout: 10_000 });
  await E.page.keyboard.down('ArrowRight'); await E.page.waitForTimeout(4_000); await E.page.keyboard.up('ArrowRight');
  await E.page.screenshot({ path: `${SHOTS}/22hn-콩알총.png` });
  // 물결 하나를 넘기면 카드를 다시 고른다. 두 폰의 잡은 수가 거의 같다
  const kills = async (p) => Number((await p.page.locator('.kg-kills').innerText()).replace(/\D/g, '')); const [a, b] = [await kills(E), await kills(F)]; assert.ok(Math.abs(a - b) < 25, `잡은 수 ${a} · ${b}`);
  await E.page.locator('.kg-card').first().waitFor({ timeout: 90_000 });
  log('콩알총 대소동: 카드 · 걷기 · 첫 물결 OK');
});

// ── 쿵쾅 탱크 (사람 둘 + NPC 둘). 고르고, 몰고, 쏘고, 조준경까지. 두 폰의 점수판이 같다 ──
game('쿵쾅 탱크', async () => {
  await home();
  await pickGame(E.page, 'tank');
  await setRule(E.page, ['시간', '2분']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) { await p.page.locator('.tk-cards button').first().waitFor({ timeout: 8000 }); assert.equal(await p.page.locator('.tk-cards button').count(), 6); }
  await E.page.screenshot({ path: `${SHOTS}/22hp-탱크-고르기.png` });
  for (const p of [E, F]) await p.page.locator('.tk-go').click();
  await E.page.locator('.tk-fire').waitFor({ timeout: 12_000 });
  await E.page.keyboard.down('w'); await E.page.waitForTimeout(1_500); await E.page.keyboard.up('w');
  for (let i = 0; i < 4; i++) { await E.page.keyboard.down(' '); await E.page.waitForTimeout(450); await E.page.keyboard.up(' '); await E.page.waitForTimeout(1_600); }
  await E.page.screenshot({ path: `${SHOTS}/22hq-탱크.png` });
  await E.page.keyboard.press('q'); await E.page.waitForTimeout(400); await E.page.screenshot({ path: `${SHOTS}/22hr-탱크-조준경.png` });
  await E.page.locator('.tk-result').waitFor({ timeout: 150_000 });
  const list = (p) => p.page.locator('.tk-result li').allInnerTexts(); assert.deepEqual((await list(E)).map((x) => x.replace(/\D/g, '')), (await list(F)).map((x) => x.replace(/\D/g, '')));
  await E.page.locator('.ranking').waitFor({ timeout: 20_000 });
  log('쿵쾅 탱크: 고르기 · 몰기 · 쏘기 · 조준경 · 끝 OK');
});

// ── 으라차차 링 (사람 둘 + NPC 둘). 무기를 고르고, 걷고, 톡톡 · 꾹 · 뛰기 · 재주까지. 두 폰의 결과가 같다 ──
game('으라차차 링', async () => {
  await home();
  await pickGame(E.page, 'ring');
  await setRule(E.page, ['시간', '2분']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  for (const p of [E, F]) { await p.page.locator('.tk-cards button').first().waitFor({ timeout: 8000 }); assert.equal(await p.page.locator('.tk-cards button').count(), 8); }
  await E.page.screenshot({ path: `${SHOTS}/22hs-링-고르기.png` });
  await E.page.locator('.tk-cards button').nth(3).click();
  for (const p of [E, F]) await p.page.locator('.tk-go').click();
  await E.page.locator('.tk-fire').waitFor({ timeout: 12_000 });
  for (let i = 0; i < 4; i++) { await E.page.keyboard.down(i % 2 ? 'a' : 'd'); await E.page.waitForTimeout(500); await E.page.keyboard.up(i % 2 ? 'a' : 'd'); for (let k = 0; k < 3; k++) { await E.page.keyboard.press('j'); await E.page.waitForTimeout(220); } }
  await E.page.keyboard.down('j'); await E.page.waitForTimeout(700); await E.page.keyboard.up('j'); await E.page.keyboard.press('k'); await E.page.waitForTimeout(300); await E.page.keyboard.press('l');
  await E.page.screenshot({ path: `${SHOTS}/22ht-링.png` });
  await E.page.locator('.tk-result').waitFor({ timeout: 150_000 });
  const list = (p) => p.page.locator('.tk-result li').allInnerTexts(); assert.deepEqual((await list(E)).map((x) => x.replace(/\D/g, '')), (await list(F)).map((x) => x.replace(/\D/g, '')));
  await E.page.locator('.ranking').waitFor({ timeout: 20_000 });
  log('으라차차 링: 고르기 · 걷기 · 때리기 · 뛰기 · 재주 · 끝 OK');
});

// ── 이어 그리기 (사람 둘 + NPC 둘, 네 번) ──
game('이어 그리기', async () => {
  await home();
  await pickGame(E.page, 'relay');
  await setRule(E.page, ['이어 가기', '네 번 (짧게)'], ['그리는 시간', '45초']);
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  let rlDraws = 0; let rlTexts = 0;
  const rlUntil = Date.now() + 300_000;
  while (Date.now() < rlUntil) {
    if (await E.page.locator('.ranking').isVisible()) break;
    for (const p of [E, F]) {
      if (await p.page.locator('.rl-tools').isVisible()) {
        const box = await p.page.locator('.g-mid canvas').boundingBox();
        await p.page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.4);
        await p.page.mouse.down();
        await p.page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 8 });
        await p.page.mouse.up();
        await p.page.screenshot({ path: `${SHOTS}/22hi-이어-그리기-${rlDraws}.png` });
        await p.page.getByRole('button', { name: '✅ 다 그렸어요' }).click({ timeout: 1000 }).then(() => { rlDraws++; }).catch(() => {});
      } else if (await p.page.locator('.rl-form input').isVisible()) {
        await p.page.locator('.rl-form input').fill('사과');
        await p.page.getByRole('button', { name: '다 썼어요' }).click({ timeout: 1000 }).then(() => { rlTexts++; }).catch(() => {});
      } else await p.page.getByRole('button', { name: /다음 장/ }).click({ timeout: 300 }).catch(() => {});
    }
    await sleep(300);
  }
  await E.page.locator('.rl-album').waitFor({ timeout: 10000 });
  await E.page.screenshot({ path: `${SHOTS}/22hj-이어-그림책.png`, fullPage: true });
  assert.ok(rlDraws > 0 && rlTexts > 0);
  log(`이어 그리기: 그리기 ${rlDraws} · 쓰기 ${rlTexts} · 그림책 OK`);
});

// ── 확장안: 요트 주사위 (사람 둘 + NPC 둘, 12차례) ──
game('요트 주사위', async () => {
  await home();
  await pickGame(E.page, 'yacht');
  await F.page.getByText('위쪽 보너스').first().waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.yc-mine').waitFor({ timeout: 8000 });
  let ycTurns = 0;
  let sawSheet = false;
  const ycUntil = Date.now() + 300_000;
  while (Date.now() < ycUntil) {
    if (await E.page.getByText('요트 주사위 끝').isVisible()) break;
    for (const p of [E, F]) {
      const rollBtn = p.page.getByRole('button', { name: /^🎲 굴리기/ });
      if (await rollBtn.isVisible() && await usable(rollBtn)) { await rollBtn.click(); await sleep(300); continue; }
      const cat = p.page.locator('.yc-cat:not([disabled])').first();
      if (await cat.isVisible()) {
        if (!sawSheet) { sawSheet = true; await p.page.screenshot({ path: `${SHOTS}/22h-요트-칸고르기.png` }); }
        await cat.click();
        ycTurns++;
      }
    }
    await sleep(300);
  }
  await E.page.getByText('요트 주사위 끝').waitFor({ timeout: 5000 });
  assert.ok(ycTurns >= 12);
  assert.equal(await E.page.locator('.ranking li').count(), 4);
  await E.page.screenshot({ path: `${SHOTS}/22i-요트-끝.png` });
  log(`요트 주사위: 굴리기 · 칸 고르기 · 12차례 · 끝 OK (사람이 고른 칸 ${ycTurns}번)`);
});

game('미니게임 마당 · 룰 카드', async () => {
  await home();
  // 게임 설명 (0.60.0): 마우스를 올리면 바뀌고, ❔ 는 설명만 보이고 게임은 안 바꾼다
  // 초성으로 찾아서 고르면 설명이 나오고, 대기실 칸에도 그 게임이 보인다
  await E.page.locator('button.lb-game').click();
  await E.page.getByRole('textbox', { name: '게임 이름으로 찾기' }).fill('ㅁㄴㄱㅍ');
  await E.page.locator('.gp-tile[data-pick="minigames:golf"]').tap();
  await E.page.locator('.gp-about .ab-win').waitFor({ timeout: 3000 });
  await E.page.screenshot({ path: `${SHOTS}/22j-게임-설명.png` });
  await E.page.locator('.gp-x').click();
  await E.page.locator('.lb-game b').getByText('미니 골프').waitFor({ timeout: 5000 });
  await pickGame(E.page, 'minigames');
  await setRule(E.page, ['판 수', '3판']);
  await fact(F.page, '판 수', '3판').waitFor();
  await F.page.getByRole('button', { name: '준비 완료' }).click();
  await E.page.screenshot({ path: `${SHOTS}/23-미니게임-대기실.png` });
  await E.page.getByRole('button', { name: '▶ 시작' }).click();
  await E.page.locator('.mini-intro').waitFor({ timeout: 8000 });
  await E.page.screenshot({ path: `${SHOTS}/24-미니게임-소개.png` });

  // 쉬는 시간: E 가 예약하면 이번 판이 끝난 뒤 둘 다 멈추고 판이 가려진다. 둘 다 준비하면 이어진다
  await E.page.getByRole('button', { name: '쉬는 시간' }).click();
  await E.page.screenshot({ path: `${SHOTS}/24b-쉬는시간-고르기.png` });
  await E.page.getByRole('button', { name: '화장실 타임' }).click();
  await F.page.getByRole('button', { name: '곧 쉬어요' }).waitFor({ timeout: 5000 });
  let rested = false;
  const seen = new Set();
  const miniUntil = Date.now() + 420_000; // 긴 게임(스도쿠 80초 · 벽돌 60초)이 셋 걸려도
  while (Date.now() < miniUntil) {
    if (await E.page.getByText('미니게임 마당 끝').isVisible()) break;
    for (const p of [E, F]) {
      const pg = p.page;
      if (await pg.locator('.rs').isVisible()) {
        if (!rested) { rested = true; assert.equal(await pg.locator('.fit-game').count(), 0); await pg.screenshot({ path: `${SHOTS}/24c-쉬는시간.png` }); }
        const ok = pg.getByRole('button', { name: '준비 됐어요' });
        if (await ok.isVisible()) await ok.click();
        continue;
      }
      const click = async (loc, tag) => {
        if (await loc.isVisible() && await usable(loc)) {
          if (!seen.has(tag)) { seen.add(tag); await pg.screenshot({ path: `${SHOTS}/25-미니게임-${tag}.png` }); }
          await loc.click({ timeout: 1500 }).catch(() => {}); // 누르기 직전에 판이 바뀌기도 한다 (살얼음판)
          return true;
        }
        return false;
      };
      if (await click(pg.locator('.mini-light.green'), '반응속도')) continue;
      if (await click(pg.getByRole('button', { name: /흔들기 준비/ }).first(), '흔들기')) continue;
      const tap = pg.locator('.mini-tap');
      if (await tap.isVisible() && await usable(tap)) {
        if (!seen.has('연타')) { seen.add('연타'); await pg.screenshot({ path: `${SHOTS}/25-미니게임-연타.png` }); }
        for (let i = 0; i < 15; i++) await tap.dispatchEvent('pointerdown');
        continue;
      }
      if (await click(pg.locator('.mini-box .btn.primary.huge').filter({ hasText: /^\d+!$/ }), '눈치')) continue;
      // 숫자 터치: 다음 숫자부터 차례로 (같은 판을 모두가 같이 본다)
      const nums = pg.locator('.mini-num:not([disabled])');
      if (await nums.count() > 0) {
        if (!seen.has('숫자터치')) { seen.add('숫자터치'); await pg.screenshot({ path: `${SHOTS}/25-미니게임-숫자터치.png` }); }
        for (let n = 1; n <= 25; n++) {
          const b = pg.locator('.mini-num:not([disabled])', { hasText: new RegExp(`^${n}$`) });
          if (await b.count()) await b.dispatchEvent('pointerdown');
        }
        continue;
      }
      if (await click(pg.locator('.ic-tile:not([disabled])').first(), '살얼음판')) continue;
      if (await click(pg.locator('.sn-act:not([disabled])').first(), '눈싸움')) continue;
      // 물풍선 포격: 겨눈 그대로 준비 완료 (먹구름이 되면 비를 뿌린다)
      if (await pg.locator('.sg-go:not([disabled]):not(.done)').isVisible()) { if (!seen.has('물풍선포격')) { seen.add('물풍선포격'); await pg.screenshot({ path: `${SHOTS}/26-미니게임-물풍선포격.png` }); } await pg.locator('.sg-go').dispatchEvent('pointerdown'); continue; }
      if (await click(pg.locator('.sg.out canvas').first(), '먹구름')) continue;
      // 택배 대결: 아무 데나 쿵쿵 (문을 닫으면 아래 줄이 배달 기사로 이어진다)
      if (await pg.locator('.pk-key.primary').isVisible()) { if (!seen.has('택배대결')) { seen.add('택배대결'); await pg.screenshot({ path: `${SHOTS}/25-미니게임-택배대결.png` }); } await pg.locator('.pk-key').nth(p === E ? 0 : 1).dispatchEvent('pointerdown'); await pg.locator('.pk-key.primary').dispatchEvent('pointerdown'); continue; }
      // 화투 사천성: 도와줘가 알려 준 두 장을 누른다 · 동물 톡톡 대결은 아무 데나 톡 (기본은 90초 점수 내기라 떨어지는 사람이 없다)
      if (await pg.locator('.sc-help:not([disabled])').isVisible()) { if (!seen.has('화투사천성')) { seen.add('화투사천성'); await pg.screenshot({ path: `${SHOTS}/25-미니게임-화투사천성.png` }); } await pg.locator('.sc-help').click(); for (const b of await pg.locator('.sc-tile.help[data-card]').all()) await b.dispatchEvent('pointerdown').catch(() => {}); continue; }
      if (await click(pg.locator('.mst.zoo canvas').first(), '동물톡톡대결')) continue;
      if (await click(pg.locator('.mst.rhythm canvas').first(), '리듬장단')) continue;
      // 새해 불꽃놀이: 가운데 대포를 꾹 눌렀다 떼고, 하늘을 톡
      if (await pg.locator('.fw:not(.fw-show) .mst.fire canvas').isVisible()) { const b = await pg.locator('.mst.fire canvas').first().boundingBox(); if (b) { await pg.mouse.move(b.x + b.width / 2, b.y + b.height * 0.92); await pg.mouse.down(); await sleep(420); await pg.mouse.up(); await sleep(700); await pg.mouse.click(b.x + b.width / 2, b.y + b.height * 0.3); } if (!seen.has('새해불꽃놀이')) { seen.add('새해불꽃놀이'); await pg.screenshot({ path: `${SHOTS}/25-미니게임-새해불꽃놀이.png` }); } continue; }
      if (await click(pg.locator('.mst.fishing canvas').first(), '얼음낚시')) continue;
      if (await click(pg.locator('.wr-foe:not([disabled])').first(), '운석전쟁')) continue;
      if (await click(pg.locator('.fl-key').first(), '청기백기')) continue;
      if (await click(pg.locator('.mini-choices .btn').first(), '고르기')) continue;
      if (await click(pg.locator('.mini-balance .btn').first(), '밸런스')) continue;
      if (await pg.locator('.sk-num:not([disabled])').count()) { if (!seen.has('스도쿠')) { seen.add('스도쿠'); await pg.screenshot({ path: `${SHOTS}/25-미니게임-스도쿠.png` }); } for (const b of await pg.locator('.sk-num:not([disabled])').all()) await b.dispatchEvent('pointerdown'); continue; }
      await click(pg.getByRole('button', { name: '이 질문으로 ▶' }), '투표');
    }
    await sleep(250);
  }
  await E.page.getByText('미니게임 마당 끝').waitFor({ timeout: 5000 });
  assert.ok(rested, '쉬는 시간이 한 번 있었다');
  assert.equal(await E.page.locator('.ranking li').count(), 4);
  assert.ok(await E.page.getByText(/은행 보너스/).count() >= 1);
  await E.page.screenshot({ path: `${SHOTS}/26-미니게임-끝.png` });

  // ── 룰 카드 ──
  await E.page.locator('.rule-pick').waitFor({ timeout: 8000 });
  assert.equal(await E.page.locator('.rule-card').count(), 3);
  for (const p of [E, F]) {
    const mine = p.page.locator('.rule-card:not([disabled])').first();
    if (await mine.isVisible()) await mine.click();
  }
  await E.page.locator('.rule-card.on').waitFor({ timeout: 10000 });
  await E.page.screenshot({ path: `${SHOTS}/27-룰카드.png` });
  await E.page.getByRole('button', { name: '🔁 한 판 더' }).click();
  await E.page.locator('.rule-badge').waitFor({ timeout: 10000 });
  log('룰 카드: 꼴찌가 고르기 · 다음 판에 붙기 OK');
  log(`미니게임 마당: 연속 3판 · 보너스 OK (본 게임: ${[...seen].join(', ')})`);
});

// ── 폰 하나 모드: 인터넷을 끊고 폰 한 대로 원카드 한 판 (설계안 2-6, 11장 6단계 기준) ──
game('폰 하나 모드: 인터넷을 끊고 폰 한 대로 원카드 한 판', async () => {
  const L = await newPhone('폰하나');
  await L.page.goto(BASE);
  // 새 폰은 프로필 만들기가 먼저 나온다
  await L.page.getByRole('button', { name: '막내', exact: true }).click();
  await L.page.getByRole('button', { name: '저장' }).click();
  await L.page.getByRole('button', { name: /폰 하나로 하기/ }).waitFor({ timeout: 15000 });
  await L.ctx.setOffline(true);
  await L.page.getByRole('button', { name: /폰 하나로 하기/ }).click();
  await L.page.locator('.add-npc').click();
  await L.page.getByRole('button', { name: '+ 엄마' }).click();
  await L.page.getByRole('button', { name: '다 됐어요' }).click();
  await pickGame(L.page, 'onecard');
  await L.page.screenshot({ path: `${SHOTS}/28-폰하나-준비.png` });
  await L.page.getByRole('button', { name: /▶ 시작/ }).click();
  let covers = 0;
  let localPlays = 0;
  const localUntil = Date.now() + 240_000;
  while (Date.now() < localUntil) {
    if (await L.page.locator('.ranking').isVisible()) break;
    const cover = L.page.locator('.local-cover .btn');
    if (await cover.isVisible()) {
      if (covers === 0) await L.page.screenshot({ path: `${SHOTS}/29-폰하나-가림.png` });
      covers++;
      await cover.click();
      continue;
    }
    const can = L.page.locator('.oc-hand button.card.can');
    const draw = L.page.getByRole('button', { name: /먹/ });
    if (await can.count() > 0) { localPlays++; await can.first().click({ position: CORNER }); }
    else if (await draw.isVisible()) await draw.click();
    const pick = L.page.locator('.suit-key').first();
    if (await pick.isVisible()) await pick.click();
    await sleep(200);
  }
  await L.page.locator('.ranking').waitFor({ timeout: 5000 });
  assert.ok(covers >= 2, '차례가 바뀔 때 가림 화면이 나온다');
  await L.page.screenshot({ path: `${SHOTS}/30-폰하나-끝.png` });
  log(`폰 하나 모드: 인터넷 끊고 원카드 한 판 OK (가림 화면 ${covers}번, 낸 카드 ${localPlays}장)`);
});

for (const [i, [name, run]] of GAMES.entries()) {
  if (want.length ? !want.some((w) => name.includes(w)) : i % parts !== part - 1) continue;
  await section(name, async () => { await home(); await run(); }, () => [E, F]);
}

await browser.close();
if (vite) { try { process.kill(-vite.pid, 'SIGTERM'); } catch { vite.kill(); } }
console.log(`\n통과 ${passed.length} · 실패 ${failed.length}${failed.length ? `: ${failed.join(' / ')}` : ''}`);
process.exit(failed.length ? 1 : 0);
