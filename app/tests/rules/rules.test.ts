// 보안 규칙 시험 (Firebase 에뮬레이터에서): npm run test:rules
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';

let env: RulesTestEnvironment;
const TS = { '.sv': 'timestamp' };
const CODE = '4827';
const room = `rooms/${CODE}`;

const db = (uid: string) => env.authenticatedContext(uid).database();

function player(uid: string, extra: Record<string, unknown> = {}) {
  return { uid, name: uid, role: 'player', isNpc: false, joinedAt: 1, ...extra };
}

async function seed(extra: (d: Record<string, unknown>) => void = () => {}) {
  const data: Record<string, unknown> = {
    meta: {
      host: { seat: 's1', uid: 'u1' }, ref: { seat: 's1', uid: 'u1' },
      status: 'lobby', lastActive: Date.now(), approvalInLobby: false,
    },
    players: { s1: player('u1'), s2: player('u2', { joinedAt: 2 }) },
    members: { u1: 's1', u2: 's2' },
    presence: { u1: { online: true, at: Date.now() }, u2: { online: true, at: Date.now() } },
  };
  extra(data);
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.database().ref(room).set(data);
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-jins-world',
    database: {
      host: '127.0.0.1', port: 9000,
      rules: readFileSync(new URL('../../../firebase/database.rules.json', import.meta.url), 'utf8'),
    },
  });
});
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearDatabase(); });

describe('방 만들기', () => {
  it('빈 코드면 만든 사람이 방장 · 심판으로 방을 만든다', async () => {
    const d = db('u1');
    await assertSucceeds(d.ref(`roomIndex/${CODE}`).set(Date.now()));
    await assertSucceeds(d.ref(room).update({
      meta: { host: { seat: 's1', uid: 'u1' }, ref: { seat: 's1', uid: 'u1' }, status: 'lobby', lastActive: TS },
      'players/s1': player('u1'),
      'members/u1': 's1',
    }));
  });
  it('남을 방장으로 적거나, 있는 방의 meta 를 덮어쓸 수 없다', async () => {
    await assertFails(db('u1').ref(room).update({
      meta: { host: { seat: 's1', uid: 'u9' }, ref: { seat: 's1', uid: 'u1' }, status: 'lobby' },
    }));
    await seed();
    await assertFails(db('u2').ref(`${room}/meta`).set({ host: { seat: 's2', uid: 'u2' }, ref: { seat: 's2', uid: 'u2' } }));
  });
  it('쓰고 있는 방 번호는 못 가져가고, 24시간 지난 번호는 가져간다', async () => {
    await env.withSecurityRulesDisabled((c) => c.database().ref(`roomIndex/${CODE}`).set(Date.now()));
    await assertFails(db('u9').ref(`roomIndex/${CODE}`).set(Date.now()));
    await env.withSecurityRulesDisabled((c) => c.database().ref(`roomIndex/${CODE}`).set(Date.now() - 90_000_000));
    await assertSucceeds(db('u9').ref(`roomIndex/${CODE}`).set(Date.now()));
  });
  it('24시간 넘게 안 쓴 방만 지울 수 있다', async () => {
    await seed();
    await assertFails(db('u9').ref(room).remove());
    await seed((d) => { (d.meta as Record<string, unknown>).lastActive = Date.now() - 90_000_000; });
    await assertSucceeds(db('u9').ref(room).remove());
  });
});

describe('들어가기', () => {
  it('대기실이면 바로 자리에 앉는다', async () => {
    await seed();
    await assertSucceeds(db('u3').ref(room).update({ 'players/s3': player('u3'), 'members/u3': 's3' }));
  });
  it('게임 중이면 관전으로만 들어오고, 방장이 승인하면 앉는다', async () => {
    await seed((d) => { (d.meta as Record<string, unknown>).status = 'playing'; });
    await assertFails(db('u3').ref(room).update({ 'players/s3': player('u3'), 'members/u3': 's3' }));
    await assertSucceeds(db('u3').ref(room).update({ 'players/s3': player('u3', { role: 'spectator' }), 'members/u3': 's3' }));
    await assertFails(db('u3').ref(`${room}/players/s3/role`).set('player'));
    await assertSucceeds(db('u1').ref(`${room}/players/s3/role`).set('player'));
  });
  it('남의 자리를 가리키는 members 는 못 쓴다', async () => {
    await seed();
    await assertFails(db('u3').ref(`${room}/members/u3`).set('s1'));
  });
  it('NPC 는 방장만 넣는다', async () => {
    await seed();
    await assertFails(db('u2').ref(`${room}/players/n1`).set(player('npc', { isNpc: true })));
    await assertSucceeds(db('u1').ref(`${room}/players/n1`).set(player('npc', { isNpc: true })));
  });
});

describe('자리 되찾기', () => {
  it('주인이 접속해 있으면 못 가져간다', async () => {
    await seed();
    await assertFails(db('u9').ref(room).update({ 'players/s2/uid': 'u9', 'members/u9': 's2' }));
  });
  it('주인이 끊겼으면 가져간다', async () => {
    await seed((d) => { (d.presence as Record<string, unknown>).u2 = { online: false, at: 1 }; });
    await assertSucceeds(db('u9').ref(room).update({ 'players/s2/uid': 'u9', 'members/u9': 's2' }));
  });
  it('주인이 화면을 10초 넘게 뒤로 보냈으면 가져간다', async () => {
    await seed((d) => { (d.presence as Record<string, unknown>).u2 = { online: true, at: 1, awayAt: Date.now() - 20_000 }; });
    await assertSucceeds(db('u9').ref(room).update({ 'players/s2/uid': 'u9', 'members/u9': 's2' }));
  });
  it('주인은 자기 자리를 다른 폰에 넘겨줄 수 있다', async () => {
    await seed();
    await assertSucceeds(db('u2').ref(`${room}/players/s2/uid`).set('u9'));
  });
  it('NPC 자리는 되찾기로 못 가져간다', async () => {
    await seed((d) => { (d.players as Record<string, unknown>).n1 = player('npc', { isNpc: true }); });
    await assertFails(db('u9').ref(`${room}/players/n1/uid`).set('u9'));
  });
});

describe('방장 넘겨주기', () => {
  it('방장은 앉아 있는 다른 사람에게 방장을 넘겨준다', async () => {
    await seed();
    await assertSucceeds(db('u1').ref(`${room}/meta/host`).set({ seat: 's2', uid: 'u2' }));
  });
  it('방장이 아니면 남에게 넘겨주지 못한다', async () => {
    await seed((d) => { (d.players as Record<string, unknown>).s3 = player('u3', { joinedAt: 3 }); (d.members as Record<string, unknown>).u3 = 's3'; });
    await assertFails(db('u2').ref(`${room}/meta/host`).set({ seat: 's3', uid: 'u3' }));
  });
  it('자리와 주인이 안 맞거나 NPC · 관전 자리에는 못 넘긴다', async () => {
    await seed((d) => {
      const p = d.players as Record<string, unknown>;
      p.n1 = { uid: 'npc-1', name: 'NPC', role: 'player', isNpc: true, joinedAt: 3 };
      p.w1 = player('u4', { role: 'spectator', joinedAt: 4 });
    });
    await assertFails(db('u1').ref(`${room}/meta/host`).set({ seat: 's2', uid: 'u9' }));
    await assertFails(db('u1').ref(`${room}/meta/host`).set({ seat: 'n1', uid: 'npc-1' }));
    await assertFails(db('u1').ref(`${room}/meta/host`).set({ seat: 'w1', uid: 'u4' }));
  });
});

describe('심판 넘겨받기', () => {
  it('심판이 접속해 있으면 못 가져간다', async () => {
    await seed();
    await assertFails(db('u2').ref(`${room}/meta/ref`).set({ seat: 's2', uid: 'u2' }));
  });
  it('심판이 끊기면 방 사람이 가져간다 (방 밖 사람은 못 함)', async () => {
    await seed((d) => { (d.presence as Record<string, unknown>).u1 = { online: false, at: 1 }; });
    await assertFails(db('u9').ref(`${room}/meta/ref`).set({ seat: 'x', uid: 'u9' }));
    await assertSucceeds(db('u2').ref(`${room}/meta/ref`).set({ seat: 's2', uid: 'u2' }));
  });
  it('심판만 게임 상태 · 비밀 상태를 쓴다', async () => {
    await seed();
    await assertFails(db('u2').ref(`${room}/state`).set({ round: 9 }));
    await assertSucceeds(db('u1').ref(`${room}/state`).set({ round: 1 }));
    await assertFails(db('u2').ref(`${room}/secret`).once('value'));
    await assertSucceeds(db('u1').ref(`${room}/secret`).set({ full: { rng: 1 } }));
  });
});

describe('숨은 정보 · 행동 · 채팅', () => {
  it('내 손패는 나만 본다', async () => {
    await seed();
    await env.withSecurityRulesDisabled((c) => c.database().ref(`${room}/private/s2`).set({ hand: [1, 2] }));
    await assertSucceeds(db('u2').ref(`${room}/private/s2`).once('value'));
    await assertFails(db('u1').ref(`${room}/private/s2`).once('value'));
  });
  it('행동은 내 자리로만 보낸다', async () => {
    await seed();
    await assertSucceeds(db('u2').ref(`${room}/actions/a1`).set({ seat: 's2', uid: 'u2', type: 'roll' }));
    await assertFails(db('u2').ref(`${room}/actions/a2`).set({ seat: 's1', uid: 'u2', type: 'roll' }));
    await assertFails(db('u2').ref(`${room}/actions/a3`).set({ seat: 's1', uid: 'u1', type: 'roll' }));
  });
  it('방 사람만 채팅을 보고 쓴다. 30글자까지', async () => {
    await seed();
    await assertSucceeds(db('u2').ref(`${room}/chat/c1`).set({ seat: 's2', uid: 'u2', text: '빨리 해~' }));
    await assertFails(db('u2').ref(`${room}/chat/c2`).set({ seat: 's2', uid: 'u2', text: '가'.repeat(31) }));
    await assertFails(db('u9').ref(`${room}/chat`).once('value'));
    await assertFails(db('u9').ref(`${room}/chat/c3`).set({ seat: 's2', uid: 'u9', text: 'hi' }));
  });
  it('presence 는 내 것만 쓴다', async () => {
    await seed();
    await assertSucceeds(db('u2').ref(`${room}/presence/u2`).update({ awayAt: TS }));
    await assertFails(db('u2').ref(`${room}/presence/u1`).update({ online: false }));
  });
});

describe('배틀칩 · 스위치', () => {
  it('배틀칩은 심판만 쓰고, 방 사람만 본다', async () => {
    await seed();
    await assertFails(db('u2').ref(`${room}/chips/s2`).set({ n: 99999, debt: 0 }));
    await assertSucceeds(db('u1').ref(`${room}/chips/s2`).set({ n: 990, debt: 0 }));
    await assertSucceeds(db('u2').ref(`${room}/chips`).once('value'));
    await assertFails(db('u9').ref(`${room}/chips`).once('value'));
  });
  it('스위치는 방장만 바꾼다', async () => {
    await seed();
    await assertFails(db('u2').ref(`${room}/settings/dice/mode`).set('target'));
    await assertSucceeds(db('u1').ref(`${room}/settings/dice/mode`).set('target'));
  });
});

describe('오늘의 기록', () => {
  it('심판만 쓰고, 방 사람만 본다', async () => {
    await seed();
    const rec = { v: 1, since: 1, games: { s0: { game: 'dice', at: 1, net: { s1: 50 }, win: ['s1'] } } };
    await assertFails(db('u2').ref(`${room}/record`).set(rec));
    await assertSucceeds(db('u1').ref(`${room}/record`).set(rec));
    await assertSucceeds(db('u2').ref(`${room}/record`).once('value'));
    await assertFails(db('u9').ref(`${room}/record`).once('value'));
  });
});

describe('던지기 (fx 에 to)', () => {
  const fx = (uid: string, seat: string, to: string, emoji = '🍅') => ({ seat, uid, emoji, to, at: TS });
  it('내 자리에서 남의 자리로 던진다', async () => {
    await seed();
    await assertSucceeds(db('u2').ref(`${room}/fx/t1`).set(fx('u2', 's2', 's1')));
  });
  it('나한테 · 없는 자리에 · 남의 자리인 척 던질 수 없다', async () => {
    await seed();
    await assertFails(db('u2').ref(`${room}/fx/t1`).set(fx('u2', 's2', 's2')));
    await assertFails(db('u2').ref(`${room}/fx/t2`).set(fx('u2', 's2', 's9')));
    await assertFails(db('u2').ref(`${room}/fx/t3`).set(fx('u2', 's1', 's2')));
  });
  it('「나한테 던지기 금지」를 켠 사람에게는 못 던지고, 리액션은 그대로 된다', async () => {
    await seed((d) => { (d.players as Record<string, Record<string, unknown>>).s1.noThrow = true; });
    await assertFails(db('u2').ref(`${room}/fx/t1`).set(fx('u2', 's2', 's1')));
    await assertSucceeds(db('u2').ref(`${room}/fx/r1`).set({ seat: 's2', uid: 'u2', emoji: '😂', at: TS }));
  });
  it('던지기 금지는 내 자리에서 스스로 켜고 끈다', async () => {
    await seed();
    await assertSucceeds(db('u1').ref(`${room}/players/s1/noThrow`).set(true));
    await assertFails(db('u2').ref(`${room}/players/s1/noThrow`).set(false));
  });
});

describe('업적 · 칭호 (내 코드)', () => {
  const P = 'profiles/K7QM4X2B';
  const rec = { v: 1, at: TS, title: 'bjgod', c: { bjgod: 5 }, got: { bjgod: TS } };
  it('로그인한 사람은 코드로 기록을 만들고, 코드를 아는 사람은 읽고 더한다', async () => {
    await assertSucceeds(db('u1').ref(P).set(rec));
    await assertSucceeds(db('u2').ref(P).once('value'));
    await assertSucceeds(db('u2').ref(`${P}/c/loan`).set(2));
    await assertSucceeds(db('u2').ref(P).update({ title: '', at: TS }));
  });
  it('로그인 안 하면 못 읽고 못 쓴다', async () => {
    await assertFails(env.unauthenticatedContext().database().ref(P).set(rec));
    await env.withSecurityRulesDisabled(async (ctx) => { await ctx.database().ref(P).set({ ...rec, at: 1, got: { bjgod: 1 } }); });
    await assertFails(env.unauthenticatedContext().database().ref(P).once('value'));
  });
  it('profiles 전체 목록은 아무도 못 본다', async () => {
    await assertSucceeds(db('u1').ref(P).set(rec));
    await assertFails(db('u1').ref('profiles').once('value'));
  });
  it('기록을 통째로 지울 수 없다', async () => {
    await assertSucceeds(db('u1').ref(P).set(rec));
    await assertFails(db('u1').ref(P).remove());
  });
  it('코드 모양이 틀리거나, 모르는 칸 · 이상한 값은 막는다', async () => {
    await assertFails(db('u1').ref('profiles/K7QM4X2').set(rec));
    await assertFails(db('u1').ref('profiles/K7QM4X2O').set(rec));
    await assertFails(db('u1').ref(P).set({ ...rec, extra: 1 }));
    await assertFails(db('u1').ref(P).set({ c: { bjgod: 1 } }));
    await assertSucceeds(db('u1').ref(P).set(rec));
    await assertFails(db('u1').ref(`${P}/c/bjgod`).set(-1));
    await assertFails(db('u1').ref(`${P}/c/bjgod`).set('많이'));
    await assertFails(db('u1').ref(`${P}/c/BAD_KEY`).set(1));
    await assertFails(db('u1').ref(`${P}/title`).set('가'.repeat(13)));
  });
});

describe('실시간 자리 (장보기 카트)', () => {
  const play = (d: Record<string, unknown>) => { (d.meta as Record<string, unknown>).status = 'playing'; (d.players as Record<string, unknown>).n1 = { uid: 'npc', name: 'npc', role: 'player', isNpc: true }; };
  const line = '3f2.a1.zz.-4.9k.0';
  it('게임 중에 제 자리 한 줄을 덮어쓰고, 방 사람은 모두 읽는다', async () => { await seed(play); await assertSucceeds(db('u2').ref(`${room}/live/s2`).set(line)); await assertSucceeds(db('u2').ref(`${room}/live/s2`).set('1.2.3')); await assertSucceeds(db('u1').ref(`${room}/live`).get()); });
  it('남의 자리 · NPC 자리는 못 쓴다 (심판도). 방에 없는 사람은 읽지도 쓰지도 못한다', async () => { await seed(play); await assertFails(db('u2').ref(`${room}/live/s1`).set(line)); await assertFails(db('u1').ref(`${room}/live/s2`).set(line)); await assertFails(db('u2').ref(`${room}/live/n1`).set(line)); await assertFails(db('u9').ref(`${room}/live/s2`).set(line)); await assertFails(db('u9').ref(`${room}/live`).get()); await assertFails(db('u2').ref(`${room}/live`).set({ s2: line })); });
  it('짧은 글자만: 길거나, 다른 글자가 있거나, 글자가 아니면 막는다', async () => { await seed(play); for (const bad of ['a'.repeat(65), '<b>', '가나다', '', 12, true, { x: '1' }]) await assertFails(db('u2').ref(`${room}/live/s2`).set(bad)); await assertSucceeds(db('u2').ref(`${room}/live/s2`).set('a'.repeat(64))); });
  it('대기실에서는 못 쓰고, 심판은 지울 수 있다', async () => { await seed(); await assertFails(db('u2').ref(`${room}/live/s2`).set(line)); await seed((d) => { play(d); d.live = { s2: line }; }); await assertFails(db('u3').ref(`${room}/live/s2`).remove()); await assertSucceeds(db('u1').ref(`${room}/live/s2`).remove()); });
});
