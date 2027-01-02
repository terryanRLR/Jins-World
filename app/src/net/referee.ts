// 숨은 방장(심판) (설계안 2-2).
// 심판 폰만 이 코드를 돌린다: 행동을 읽어 규칙 코드에 넣고, 결과를 state(모두) · private(본인) · secret(심판만)에 나눠 쓴다.
// 게임 상태가 전부 Firebase 에 있어서, 심판 폰이 바뀌어도 새 심판이 secret 을 읽고 그대로 이어 간다.
import { tagPriv } from './privTag';
import {
  get, onChildAdded, orderByChild, orderByKey, endAt, query, ref, remove,
  serverTimestamp, set, startAt, update, type Unsubscribe,
} from 'firebase/database';
import { getDb } from './firebase';
import { unpackAction } from './clean';
import { serverNow } from './time';
import { GAMES, type AnyRules } from '../engine/registry';
import { isError, type BaseState, type Chips, type Ctx, type SeatInfo } from '../engine/types';
import { newSeed } from '../engine/rng';
import { fixSeen, mergeSeen, type Seen } from '../engine/fresh';
import { loadSeen, saveSeen } from '../profile/store';
import { cardFits, pickedCard } from '../engine/ruleCards';
import { isHidden, pauseOf } from '../engine/pause';
import {
  type DayRecord, addGame, endedAt, gameEntry, newLines, normalizeRecord, tally, tallyThrow,
} from '../engine/record';
import { awayMs, hostSeatOf, type Presence } from './takeover';
import { type Fest, type FestAct, type FestCtx, type FestMove, actFest, board, festSettings, normalizeFest, tickFest } from '../engine/fest';
import { lateTrip, type TripState } from '../engine/trip';
import type { Meta, Player } from './room';

export interface RoomView {
  meta: Meta | null;
  players: Record<string, Player>;
  presence: Record<string, Presence>;
  settings: Record<string, Record<string, unknown>>;
  chips: Record<string, Chips>;
}

/** 서버가 찍은 시각을 규칙 코드에 넘기는 행동 */
const TIMED = ['press', 'ring', 'guess'];

/** Firebase 는 undefined 를 못 쓴다. JSON 으로 한 번 걸러서 쓴다. */
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v ?? null));

export function seatInfos(view: RoomView, now: number): SeatInfo[] {
  return Object.entries(view.players).map(([id, p]) => ({
    id,
    isNpc: !!p.isNpc,
    role: p.role,
    awayMs: p.isNpc ? 0 : awayMs(view.presence[p.uid], now),
    brb: !!p.brb,
    ...(p.isNpc ? {} : { uid: p.uid }),
    ...(p.isNpc ? { npcLevel: p.npcLevel ?? 'normal' } : {}),
  }));
}

export class Referee {
  private full: BaseState | null = null;
  private session = -1;
  private chain: Promise<void> = Promise.resolve();
  private offs: Unsubscribe[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];
  private stopped = false;
  private lastActiveAt = 0;
  private lastChatAt = 0;
  /** 오늘의 기록 (설계안 7-3). 바뀌면 housekeeping 때 쓴다 */
  private rec: DayRecord | null = null;
  private recDirty = false;
  private seenFx = new Set<string>();
  /** 요즘 나온 질문 · 낱말 · 판 (engine/fresh.ts). 방의 숨은 칸과 이 폰에 적어 둬서, 심판이 바뀌거나 다음에 새 방을 만들어도 덜 겹친다 */
  private seen: Seen = {};
  /**
   * 모아 둔 가벼운 행동 (rules.lazy): 셈은 바로 하고, 쓰기는 다음 박자(0.5초)에 한 번만 한다. 여럿이 줄을 마구 보내도 쓰는 횟수가 1초에 두 번을 안 넘는다.
   * 쓰기 전에 심판이 바뀌어도 행동이 actions 에 남아 있어서, 새 심판이 마지막으로 쓴 상태에 다시 얹는다 (빠지거나 두 번 세지 않는다).
   */
  private held: string[] = [];
  /** 마지막으로 쓴 상태 (오늘의 기록은 쓴 것끼리 견준다) */
  private saved: BaseState | null = null;
  /** 운동회: 방금 쓴 것. 화면이 방의 값을 아직 옛것으로 들고 있을 때 이것을 쓴다 */
  private fest: Fest | null = null;

  constructor(
    private code: string,
    private uid: string,
    private view: () => RoomView,
  ) {}

  private get base() {
    return `rooms/${this.code}`;
  }

  private rules(): AnyRules | null {
    const game = this.view().meta?.game;
    return game ? GAMES[game] ?? null : null;
  }

  private ctx(): Ctx {
    const now = serverNow();
    return { now, seats: seatInfos(this.view(), now), chips: this.view().chips, seen: this.seen, host: hostSeatOf(this.view().meta?.host, this.view().players) };
  }

  private enqueue(job: () => Promise<void>) {
    this.chain = this.chain.then(async () => {
      if (this.stopped) return;
      try {
        await job();
      } catch (e) {
        // 심판 자리를 잃었으면 (권한 거절) 멈춘다. 다른 폰이 이어받는다.
        console.warn('[심판]', e);
      }
    });
  }

  async start() {
    const db = getDb();
    const secret = await get(ref(db, `${this.base}/secret`)).catch(() => null);
    const val = secret?.val() as { full?: unknown; session?: number; seen?: unknown } | null;
    this.seen = mergeSeen(loadSeen(), fixSeen(val?.seen));
    // 대기실에서 게임을 바꿔 둔 뒤에 이어받을 수도 있다: 남아 있는 판은 그 판의 규칙으로 읽는다
    const rules = GAMES[(val?.full as { game?: string } | undefined)?.game ?? ''];
    if (val?.full && rules) {
      this.full = rules.normalize(val.full);
      this.saved = this.full;
      this.session = val.session ?? -1;
    }
    const rec = await get(ref(db, `${this.base}/record`)).catch(() => null);
    this.rec = normalizeRecord(rec?.val(), serverNow());
    // 앞 심판이 끝난 게임을 적기 전에 나갔을 수 있다. 같은 판이면 번호가 같아서 두 번 안 적힌다
    if (this.full && this.noteEnd(this.full)) this.flushRecord();
    this.offs.push(
      // 던지기를 센다 (오늘의 기록: 토마토를 가장 많이 맞은 사람)
      onChildAdded(query(ref(db, `${this.base}/fx`), orderByChild('at'), startAt(serverNow() - 1500)), (c) => {
        const f = c.val() as { seat?: string; to?: string; emoji?: string } | null;
        if (!f?.to || !f.seat || this.seenFx.has(c.key!) || !this.rec) return;
        this.seenFx.add(c.key!);
        tallyThrow(this.rec, f.seat, f.to, f.emoji === '🍅');
        this.recDirty = true;
      }),
      onChildAdded(query(ref(db, `${this.base}/actions`), orderByKey()), (c) => {
        const a = c.val() as { seat: string; uid: string; type: string } & Record<string, unknown>;
        this.enqueue(() => this.handleAction(c.key!, a));
      }),
    );
    this.timers.push(setInterval(() => this.enqueue(() => this.tick()), 500));
    this.timers.push(setInterval(() => this.enqueue(() => this.housekeeping()), 3000));
    this.enqueue(() => this.tick());
  }

  stop() {
    this.stopped = true;
    this.offs.forEach((off) => off());
    this.timers.forEach((t) => clearInterval(t));
  }

  private async commit(next: BaseState, extra: Record<string, unknown> = {}) {
    const rules = this.rules()!;
    const full = clean(next);
    const held = this.held;
    for (const key of held) extra = { ...extra, [`actions/${key}`]: null };
    const updates: Record<string, unknown> = {
      'secret/full': full,
      'secret/session': this.session,
      state: clean({ ...(rules.publicView(full) as object), session: this.session }),
      ...extra,
    };
    const seen = mergeSeen(this.seen, rules.seen?.(full)); const news = JSON.stringify(seen) !== JSON.stringify(this.seen);
    if (news) updates['secret/seen'] = clean(seen);
    for (const seat of Object.keys(this.view().players)) {
      const pv = rules.privateView(full, seat);
      // 쉬는 시간에는 손패도 폰에 안 남게 지운다. 다시 시작할 때 같이 돌려준다
      if (pv !== null || isHidden(pauseOf(full))) updates[`private/${seat}`] = clean(tagPriv(pv, this.session));
    }
    await update(ref(getDb(), this.base), updates);
    if (news) { this.seen = seen; saveSeen(seen); }
    this.held = this.held.filter((k) => !held.includes(k));
    this.full = rules.normalize(full);
    this.noteRecord(this.saved, this.full);
    this.saved = this.full;
    // 배틀칩은 따로 쓴다: 보안 규칙을 아직 새로 게시하지 않은 방이라도 게임은 멈추지 않게
    const chips = rules.chips?.(full);
    if (chips && Object.keys(chips).length > 0) {
      const flat: Record<string, unknown> = {};
      for (const [seat, c] of Object.entries(chips)) flat[`chips/${seat}`] = clean(c);
      await update(ref(getDb(), this.base), flat).catch(() => {});
    }
  }

  private async handleAction(key: string, a: { seat: string; uid: string; type: string } & Record<string, unknown>) {
    const meta = this.view().meta;
    const rules = this.rules();
    const player = this.view().players[a.seat];
    const drop = { [`actions/${key}`]: null };
    const fail = (msg: string) =>
      update(ref(getDb(), this.base), { ...drop, [`errors/${a.seat}`]: { msg, at: serverTimestamp() } });

    // 실시간 게임의 자리 소식은 늦게 와도 알림 없이 버린다 (대기실로 돌아간 다음에 몇 개가 더 온다)
    if (a.type === 'fest') return this.festAction(a, player, drop);
    // 운동회의 사이 화면에서는 끝난 게임의 늦은 소식을 조용히 버린다
    if (meta?.status === 'playing' && (this.festNow()?.step ?? 'play') !== 'play') return void (await update(ref(getDb(), this.base), drop));
    if (a.type === 'at' && (meta?.status !== 'playing' || !this.full || this.session !== meta.session)) return void (await update(ref(getDb(), this.base), drop));
    if (!player || player.uid !== a.uid) return fail('이 자리의 주인이 아니에요');
    if (a.type === 'card' && meta?.status === 'lobby' && this.full && this.session === meta.session) return this.lateCard(a, drop, fail);
    if (!meta || meta.status !== 'playing' || !rules || !this.full || this.session !== meta.session) {
      return fail('지금은 게임 중이 아니에요');
    }
    const { at } = a; const action = unpackAction(a);
    // 눈치게임은 서버가 찍은 시각(받은 순서가 아니라 누른 순서)으로 판정한다 (설계안 1-5)
    // 열 만들기 종은 이 시각을 넘는 거짓 시각을 거르는 데, 그림 맞히기는 맞힌 때를 재는 데 쓴다
    const withAt = TIMED.includes(action.type) && typeof at === 'number' ? { ...action, at } : action;
    let res: ReturnType<AnyRules['apply']>;
    // 규칙 코드가 터져도 그 행동만 버린다. 안 그러면 행동이 남아서 심판이 바뀔 때마다 다시 터진다
    try { res = rules.apply(this.full, a.seat, withAt, { ...this.ctx(), ...(typeof at === 'number' ? { at } : {}) }); } catch (e) { console.error('[심판] 행동', a.type, e); return fail('그건 할 수 없어요'); }
    if (isError(res)) return fail(res.error);
    if (rules.lazy?.(action, this.full, res)) {
      this.full = rules.normalize(clean(res));
      this.held = [...this.held, key];
      return;
    }
    await this.commit(res, drop);
  }

  /** 대기실로 돌아온 뒤에도 다음 판을 시작하기 전까지는 룰 카드를 고르고 바꾼다. 게임을 바꿔 두었을 수 있어서 끝난 판의 규칙을 쓴다 */
  private async lateCard(a: { seat: string } & Record<string, unknown>, drop: Record<string, unknown>, fail: (msg: string) => Promise<void>) {
    const res = GAMES[this.full!.game]?.apply(this.full!, a.seat, { type: 'card', id: a.id }, this.ctx()) ?? { error: '지금은 룰 카드를 고를 수 없어요' };
    if (isError(res)) return fail(res.error);
    const { cardOffer, log } = res as BaseState & { cardOffer?: unknown };
    await update(ref(getDb(), this.base), { ...drop, 'secret/full': clean(res), 'state/cardOffer': clean(cardOffer), 'state/log': clean(log) });
    this.full = res; this.saved = res;
  }

  private async tick() {
    const meta = this.view().meta;
    if (!meta || meta.ref?.uid !== this.uid) return;
    if (meta.status !== 'playing') {
      // 대기실로 돌아갔으면 모아 둔 것은 버린다
      if (this.held.length) { const drop = Object.fromEntries(this.held.map((k) => [`actions/${k}`, null])); this.held = []; await update(ref(getDb(), this.base), drop); }
      return;
    }
    const fest = this.festNow();
    if (fest) {
      const move = tickFest(fest, this.festCtx());
      if (move) return this.festCommit(move);
      // 사이 화면이거나, 방금 연 종목이 아직 내 화면에 안 왔으면 게임을 돌리지 않는다
      if (fest.step !== 'play' || meta.session !== fest.s) return;
    }
    const rules = this.rules();
    if (!rules) return;
    const ctx = this.ctx();
    if (!this.full || this.full.game !== meta.game || this.session !== meta.session) {
      // 지난 게임 꼴찌가 고른 룰 카드를 이번 판에 붙인다 (게임을 바꾸면 공통 카드만, 설계안 7-2)
      const card = pickedCard(this.full);
      this.session = meta.session;
      const settings = {
        ...(rules.defaultSettings as object),
        ...(fest ? {} : this.view().settings?.[meta.game] ?? {}),
        // 운동회는 종목마다 정해 둔 짧은 규칙으로 한다. 룰 카드는 안 붙인다
        ...(fest ? festSettings(fest, this.view().settings?.[meta.game], ctx.seats, newSeed()) : card && cardFits(card, meta.game) ? { _card: card } : {}),
      };
      await this.commit(rules.init(settings, ctx, newSeed()));
      return;
    }
    if (meta.game === 'trip') { const late = lateTrip(this.full as unknown as TripState, this.view().players, meta.approvalInLobby); if (late.length) await update(ref(getDb(), this.base), Object.fromEntries(late.map((s) => [`players/${s}/role`, 'player']))); }
    const next = rules.tick(this.full, ctx);
    if (next) await this.commit(next);
    else if (this.held.length) await this.commit(this.full);
  }

  // ── 🏅 온 가족 운동회 (engine/fest.ts) ──
  private festNow(): Fest | null {
    const meta = this.view().meta; const f = meta?.status === 'playing' ? normalizeFest(meta.fest) : null;
    return f && this.fest && this.fest.id === f.id && this.fest.rev > f.rev ? this.fest : f;
  }
  private festCtx(): FestCtx {
    const v = this.view(); const now = serverNow();
    return { now, seats: seatInfos(v, now), players: v.players, approval: v.meta?.approvalInLobby, full: this.full, session: this.session, room: Math.max(v.meta?.session ?? 0, this.festNow()?.s ?? 0), seen: this.seen.fest ?? [], seed: newSeed() };
  }
  private async festAction(a: { seat: string; uid: string } & Record<string, unknown>, player: Player | undefined, drop: Record<string, unknown>) {
    const f = this.festNow(); const host = this.view().meta?.host?.uid === a.uid; const act = a.do as FestAct;
    // 구경하는 사람은 못 누른다. 방장은 구경하면서도 진행할 수 있다
    const can = !!player && player.uid === a.uid && (player.role === 'player' || (host && act !== 'ok' && act !== 'no'));
    const move = f && can ? actFest(f, a.seat, act, host, this.festCtx()) : null;
    if (move) return this.festCommit(move, drop);
    await update(ref(getDb(), this.base), drop);
  }
  /** 운동회의 걸음 하나를 방에 쓴다. 게임을 여는 것까지 한 번에 써서 심판이 그사이 바뀌어도 어긋나지 않는다 */
  private async festCommit(m: FestMove, extra: Record<string, unknown> = {}) {
    const up: Record<string, unknown> = { ...extra, 'meta/fest': clean(m.f) };
    if (m.open) { up['meta/game'] = m.open.game; up['meta/session'] = m.open.session; }
    if (m.close) up['meta/session'] = m.close;
    for (const s of m.sit ?? []) up[`players/${s}/role`] = 'player';
    // 모아 둔 게임 소식은 게임이 끝났으니 지운다
    if (m.f.step !== 'play' && this.held.length) { for (const k of this.held) up[`actions/${k}`] = null; this.held = []; }
    if (m.used) { this.seen = mergeSeen(this.seen, { fest: m.used }); up['secret/seen'] = clean(this.seen); saveSeen(this.seen); }
    this.fest = m.f;
    await update(ref(getDb(), this.base), up);
    if (m.f.step === 'end' && m.close && this.rec) this.festRecord(m.f);
  }
  /** 우승은 오늘의 기록에 명장면 한 줄로. 종목 하나하나는 이미 한 판씩 적혀 있어서 따로 세지 않는다 */
  private festRecord(f: Fest) {
    const top = board(f).filter((x) => x.place === 1 && x.total > 0); if (!this.rec || !top.length || !f.log.some((l) => !l.skip)) return;
    this.rec.hl = [{ at: serverNow(), t: `🏅 운동회 우승: ${top.map((x) => f.who[x.seat].n).join(', ')} (${top[0].total}점)`, s: 5 }, ...this.rec.hl].slice(0, 6); this.flushRecord();
  }

  /** 새 기록 줄 · 끝난 게임을 오늘의 기록에 더한다 */
  private noteRecord(prev: BaseState | null, next: BaseState) {
    if (!this.rec) return;
    const names: Record<string, string> = {};
    for (const [seat, p] of Object.entries(this.view().players)) names[seat] = p.name;
    // 기록 줄은 게임 시계로 적혀 있다. 쉰 시간을 더해 진짜 시각으로
    const lines = newLines(prev?.game === next.game ? prev.log : [], next.log).map((e) => ({ ...e, at: e.at + pauseOf(next).shift }));
    // 연승 불꽃 · 명장면은 바로 보이게 곧장 쓴다 (설계안 7-5)
    if (tally(this.rec, lines, next as BaseState & Record<string, unknown>, names)) this.flushRecord();
    // 끝난 게임도 바로 쓴다: 결과 화면을 보고 바로 나가는 심판이 많다
    if ((prev as { phase?: string } | null)?.phase !== 'final' && this.noteEnd(next)) this.flushRecord();
  }

  /** 끝난 게임이면 한 판을 적는다. 새로 적었으면 true */
  private noteEnd(st: BaseState): boolean {
    if (!this.rec || (st as { phase?: string }).phase !== 'final') return false;
    const g = gameEntry(st as BaseState & { bank?: Record<string, Chips> }, endedAt(st, serverNow()));
    return !!g && addGame(this.rec, `s${this.session}`, g);
  }

  private flushRecord() {
    if (!this.rec) return;
    this.recDirty = false;
    void set(ref(getDb(), `${this.base}/record`), clean(this.rec)).catch(() => {});
  }

  /** 오래된 리액션 지우기 · 채팅 50개 넘으면 지우기 · 마지막 활동 시각 (방 청소 기준) */
  private async housekeeping() {
    const db = getDb();
    const now = serverNow();
    const oldFx = await get(query(ref(db, `${this.base}/fx`), orderByChild('at'), endAt(now - 6000)));
    const jobs: Promise<unknown>[] = [];
    oldFx.forEach((c) => {
      jobs.push(remove(c.ref));
    });
    // 채팅은 통째로 받아야 셀 수 있다: 3초마다 말고 30초마다 (폰 데이터를 아낀다)
    if (now - this.lastChatAt > 30_000) {
      this.lastChatAt = now;
      const chat = await get(query(ref(db, `${this.base}/chat`), orderByKey()));
      let extra = chat.size - 50;
      chat.forEach((c) => { if (extra-- > 0) jobs.push(remove(c.ref)); });
    }
    if (now - this.lastActiveAt > 60_000) {
      this.lastActiveAt = now;
      jobs.push(update(ref(db), {
        [`${this.base}/meta/lastActive`]: serverTimestamp(),
        [`roomIndex/${this.code}`]: serverTimestamp(),
      }));
    }
    // 오늘의 기록은 따로 쓴다: 보안 규칙을 아직 새로 게시하지 않은 방이라도 게임은 멈추지 않게
    if (this.recDirty && this.rec) {
      this.recDirty = false;
      jobs.push(set(ref(db, `${this.base}/record`), clean(this.rec)).catch(() => {}));
    }
    await Promise.all(jobs);
  }
}
