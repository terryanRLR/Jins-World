// 온 가족 말판 여행의 글: 지금 장면을 한두 줄로 말해 준다 (화면의 큰 글자와 화면 읽기 프로그램이 같이 쓴다).
import { LANDS, SPOT, type LandId } from '../../engine/trip/map';
import { ITEMS, SKIES, TRAPS, evOf, fillText } from '../../engine/trip/events';
import { boardOf } from '../../engine/trip';
import { batchim, eul, iga } from '../../engine/josa';
import type { View } from './scene';

export interface Words { e?: string; t: string; say?: string; res?: string; tone?: 'good' | 'bad' | 'wild' }
const wa = (n: string) => `${n}${batchim(n) ? '과' : '와'}`;
/** open = 결과가 보일 때가 됐나 */
export function wordsOf(v: View, name: (s: string) => string, me: string, open: boolean): Words {
  const { sc } = v; const who = sc.s ?? v.turn; const mine = who === me; const n = who ? name(who) : ''; const you = mine ? '내가' : iga(n);
  switch (v.step) {
    case 'hello': { const b = boardOf(v.seed, v.s.len, v.crowd); return { e: '🧳', t: '온 가족 여행을 떠나요!', say: `${eul(b.lands.slice(0, -1).map((l) => LANDS[l].name).join(', '))} 지나 불꽃 축제 섬까지! 사진을 가장 많이 모은 사람이 이겨요.` }; }
    case 'day': { const k = SKIES[v.sky]; return { e: k.e, t: `${v.round}일째, ${k.t}`, say: k.say }; }
    case 'turn': return sc.r === 1 ? { e: '🎲', t: mine ? '한 번 더!' : `${n}, 한 번 더!`, say: '주사위를 또 굴려요' } : { e: '🎲', t: mine ? '내 차례예요!' : `${n} 차례` };
    case 'ask': {
      if (sc.k === 'fork') return { e: '🔀', t: '갈림길이에요', say: mine ? '어느 길로 갈까요?' : `${iga(n)} 길을 고르고 있어요` };
      if (sc.k === 'pick') return { e: '🎮', t: '놀이 칸!', say: mine ? '무슨 게임을 할까요? 내가 1등 하면 2장 더!' : `${iga(n)} 게임을 고르고 있어요` };
      if (sc.k === 'rival') return { e: '⚔️', t: '맞대결!', say: mine ? '누구와 겨룰까요?' : `${iga(n)} 상대를 고르고 있어요` };
      const ev = evOf(sc.id); return { e: ev?.e, t: ev?.t ?? '', say: sc.pot ? fillText(ev?.res[0] ?? '', { n: sc.pot }) : ev?.say, tone: ev?.tone };
    }
    case 'move': {
      if (sc.k === 'ride') { const l = LANDS[sc.id as LandId]; return { e: '🚀', t: `${l?.rideName ?? '탈것'}!`, say: l?.rideSay, tone: 'good' }; }
      const snap = sc.snap && who ? sc.snap[who] : undefined; const land = snap === undefined ? '' : LANDS[boardOf(v.seed, v.s.len, v.crowd).lands[snap]]?.name ?? '';
      const t = sc.k === 'roll' ? (open && land ? `${land}에 왔어요!` : mine ? '데굴데굴!' : `${iga(n)} 굴렸어요`) : sc.k === 'swap' ? '자리가 바뀌어요!' : sc.k === 'fly' ? `${you} 날아가요!` : (sc.n ?? 1) < 0 ? '어어, 뒤로!' : open && land ? `${land}에 왔어요!` : '앞으로 쭉쭉!';
      return { e: open && land ? '📸' : sc.k === 'roll' ? '🎲' : sc.k === 'swap' ? '🌀' : '👣', t, say: open && land ? '명소에서 찰칵!' : sc.k === 'roll' && sc.to ? `${wa(name(sc.to))} 손잡고 가요` : '' };
    }
    case 'last': return { e: '🚌', t: '막차가 왔어요!', say: '아직 길에 있던 사람을 모두 태우고 축제 섬으로 달려요', tone: 'good' };
    case 'card': {
      const id = sc.id as LandId;
      switch (sc.k) {
        case 'snack': return { t: `${LANDS[id]?.snack[sc.r ?? 0] ?? '간식'}, 냠냠!`, say: `${you} 맛있는 사진을 찍었어요`, tone: 'good' };
        case 'sign': return { t: '갈림길 표지판', say: `${you} 표지판 앞에서 한 장 찍었어요`, tone: 'good' };
        case 'gift': { const it = sc.item ? ITEMS[sc.item] : undefined; return it ? { e: it.e, t: `${eul(it.t)} 얻었어요!`, say: it.say, tone: 'good' } : { t: '가방이 꽉 찼어요', say: '선물 대신 사진을 받았어요', tone: 'good' }; }
        case 'trap': return { t: '아차!', say: TRAPS[id]?.[sc.r ?? 0]?.t, tone: 'bad' };
        case 'umb': return { e: '☂️', t: '우산이 막았어요!', say: `${n} 우산이 활짝! 아무 일도 없었어요`, tone: 'good' };
        case 'closed': return { t: `${SPOT[(sc.id as 'play') ?? 'play']?.t ?? '놀이'} 칸은 쉬는 중`, say: '오늘은 벌써 놀았어요. 대신 사진 한 장!', tone: 'good' };
        case 'cheer': return sc.n ? { e: '📣', t: `응원 덕분이에요!`, say: `${(sc.ask ?? []).map(name).join(', ')}도 사진 ${sc.n}장`, tone: 'good' } : { e: '📣', t: '응원 고마워요!', say: '이번에는 늘어난 사진이 없었어요' };
        case 'fair': return { t: '축제장 뽑기', say: open ? `${iga(String(sc.dice?.[0] ?? 1))} 나와서 사진 ${Math.ceil((sc.dice?.[0] ?? 1) / 2)}장!` : `${you} 주사위를 던져요`, tone: 'good' };
        case 'goal': return { e: '🎆', t: `${iga(n)} ${sc.n}번째로 도착!`, say: sc.n === 1 ? '첫 번째로 축제 섬을 밟았어요. 내일 막차가 떠나요!' : '불꽃 축제 섬에 온 걸 환영해요', tone: 'good' };
        case 'event': {
          const ev = evOf(sc.id); if (!ev) return { t: '' }; const f = { me: n, ...(sc.to ? { to: name(sc.to) } : {}), ...(sc.n !== undefined ? { n: sc.n } : {}) };
          const res = !open ? undefined : sc.r === -1 ? '우산이 활짝! 나쁜 일을 막았어요' : sc.r === -2 ? fillText('{to} 우산이 활짝! 아무 일도 없었어요', f) : fillText(ev.res[sc.r ?? 0] ?? '', f);
          return { e: ev.e, t: ev.t, say: fillText(ev.say, f), res, tone: (sc.r ?? 0) < 0 ? 'good' : ev.tone };
        }
        default: return { t: '' };
      }
    }
    default: return { t: '' };
  }
}
/** 여행 사진 아래의 글 */
export function snapText(c: string, name: string, to?: string, title?: (k: string) => string): string {
  const [k, id] = [c.slice(0, c.indexOf(':') < 0 ? undefined : c.indexOf(':')), c.slice(c.indexOf(':') + 1)];
  if (k === 'ride') return `${LANDS[id as LandId]?.rideName ?? '탈것'}에 탄 ${name}`; if (k === 'ev') return `${evOf(id)?.t ?? ''}${to ? `, ${wa(name)} ${to}` : `, ${name}`}`; if (k === 'win') return `${title?.(id) ?? '놀이'} 1등 ${name}`; if (k === 'goal') return `${name}, 축제 섬 도착!`; return '다 같이 탄 막차';
}
