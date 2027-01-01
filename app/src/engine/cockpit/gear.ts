// 시끌벅적 조종실의 단추들: 이름 · 다루는 법 · 외칠 말. 모두 집안 살림에서 새로 지었다.
// 지킬 것: 소리쳐 전하는 게임이라 ① 짧고 ② 아이도 어르신도 아는 말이고 ③ 이름끼리 비슷하게 들리지 않아야 한다 (cockpit.test.ts 가 자모로 잰다).
// 명령에는 늘 단추에 적힌 이름이 그대로 들어간다. 그림글자는 옛 폰에도 있는 것(2019년까지)만 쓴다.

/** tap 한 번 톡 · beat 여러 번 · flip 두 쪽 가운데 하나 · dial 하나부터 넷 · pick 셋 가운데 하나 · hold 꾹 누르기 */
export type Kind = 'tap' | 'beat' | 'flip' | 'dial' | 'pick' | 'hold';
export interface Gear { id: string; name: string; e: string; k: Kind; /** 외칠 말. beat · dial · pick 은 이름 뒤에 값이 붙는다 */ say?: string; opts?: string[]; /** 소리 (sound/shipSound.ts) */ snd: string }

const tap = (id: string, name: string, e: string, say: string, snd: string): Gear => ({ id, name, e, k: 'tap', say, snd });
const beat = (id: string, name: string, e: string, snd: string): Gear => ({ id, name, e, k: 'beat', snd });
/** opts[0] 은 끈 쪽, opts[1] 은 켠 쪽 */
const flip = (id: string, name: string, e: string, opts: [string, string], snd = 'flip'): Gear => ({ id, name, e, k: 'flip', opts, snd });
const dial = (id: string, name: string, e: string, snd = 'dial'): Gear => ({ id, name, e, k: 'dial', opts: ['1', '2', '3', '4'], snd });
const pick = (id: string, name: string, e: string, opts: [string, string, string], snd = 'pick'): Gear => ({ id, name, e, k: 'pick', opts, snd });
const hold = (id: string, name: string, e: string, say: string, snd: string): Gear => ({ id, name, e, k: 'hold', say, snd });

/** 차례가 번호다 (방에 번호로 적는다). 새것은 맨 뒤에 */
export const GEAR: Gear[] = [
  tap('horn', '방귀 나팔', '📯', '방귀 나팔 뿡!', 'fart'), tap('oil', '참기름', '🍶', '참기름 한 방울!', 'drip'), tap('ketchup', '케첩', '🍅', '케첩 듬뿍!', 'splat'), tap('sneeze', '재채기', '🤧', '재채기 에취!', 'sneeze'),
  tap('bee', '꿀벌', '🐝', '꿀벌 출동!', 'bee'), tap('soap', '비눗방울', '🧼', '비눗방울 뽀그르르!', 'bubble'), tap('rooster', '수탉', '🐓', '수탉 꼬끼오!', 'rooster'), tap('whistle', '휘파람', '😗', '휘파람 휘익!', 'whistle'),
  tap('camera', '사진기', '📷', '사진기 찰칵!', 'click'), tap('confetti', '꽃가루', '🎊', '꽃가루 펑!', 'pop'), tap('frog', '개구리', '🐸', '개구리 폴짝!', 'frog'), tap('toilet', '변기', '🚽', '변기 물 내려!', 'flush'), tap('kiss', '뽀뽀', '💋', '뽀뽀 쪽!', 'kiss'),
  beat('whale', '고래 종', '🐳', 'bell'), beat('drum', '큰북', '🥁', 'drum'), beat('mallet', '떡메', '🔨', 'thud'), beat('scratch', '효자손', '🖐️', 'scratch'), beat('mole', '두더지', '🐹', 'boing'), beat('popcorn', '뻥튀기', '🍿', 'pop'), beat('monkey', '원숭이 박수', '🐵', 'clap'), beat('pump', '펌프', '⛽', 'pump'),
  flip('lid', '솥뚜껑', '🍲', ['닫아', '열어'], 'lid'), flip('laundry', '빨래', '👕', ['걷어', '널어']), flip('lamp', '등불', '🏮', ['꺼', '켜']), flip('umbrella', '우산', '☂️', ['접어', '펴'], 'brolly'), flip('glasses', '선글라스', '🕶️', ['벗어', '써']), flip('dog', '강아지', '🐶', ['앉아', '일어나'], 'dog'),
  flip('glove', '털장갑', '🧤', ['벗어', '껴'], 'boing'), flip('tv', '텔레비전', '📺', ['꺼', '켜'], 'click'), flip('blanket', '이불', '🛏️', ['걷어차', '덮어']), flip('gate', '대문', '🚪', ['잠가', '열어'], 'knock'), flip('anchor', '닻', '⚓', ['내려', '올려'], 'chain'),
  dial('fire', '아궁이', '🔥', 'fire'), dial('mill', '물레방아', '🎡', 'splash'), dial('fridge', '냉장고', '❄️'), dial('salt', '소금', '🧂'), dial('radio', '라디오', '📻', 'radio'), dial('thermo', '온도계', '🌡️'), dial('cell', '건전지', '🔋', 'zap'), dial('rocket', '로켓', '🚀', 'rocket'), dial('scale', '저울', '⚖️'), dial('fan', '선풍기', '🌀', 'whoosh'),
  pick('flag', '깃발', '🚩', ['호랑이', '토끼', '거북이']), pick('wheel', '운전대', '🚢', ['왼쪽', '가운데', '오른쪽'], 'wheel'), pick('snack', '간식', '🍡', ['떡', '김밥', '수박'], 'munch'), pick('hat', '모자', '🎩', ['빨강', '노랑', '파랑']), pick('song', '노래', '🎤', ['트로트', '자장가', '동요'], 'song'),
  pick('sock', '양말', '🧦', ['줄무늬', '땡땡이', '꽃그림']), pick('mask', '가면', '🎭', ['도깨비', '각시', '사자']), pick('scope', '망원경', '🔭', ['하늘', '바다', '땅']), pick('fish', '어항', '🐠', ['문어', '새우', '고등어'], 'splash'), pick('stew', '찌개', '🥘', ['김치', '된장', '두부'], 'bubble'),
  hold('bellows', '풀무', '🌬️', '풀무 푸우우!', 'whoosh'), hold('kettle', '주전자', '☕', '주전자 끓여!', 'kettle'), hold('cat', '고양이', '🐱', '고양이 쓰담쓰담!', 'purr'), hold('iron', '다리미', '👔', '다리미 쭈우욱!', 'steam'), hold('spring', '태엽', '⏰', '태엽 끝까지!', 'wind'), hold('broom', '빗자루', '🧹', '빗자루 쓱쓱!', 'scratch'),
  hold('stone', '맷돌', '⚙️', '맷돌 드르륵!', 'grind'), hold('balloon', '풍선', '🎈', '풍선 빵빵하게!', 'inflate'), hold('chair', '안마 의자', '💺', '안마 의자 덜덜덜!', 'buzz'),
];
export const COUNT = ['', '한', '두', '세', '네', '다섯']; export const NUMBER = ['하나', '둘', '셋', '넷'];
/** 값이 남아 있는 단추인가 (한 번 누르고 마는 것이 아니라) */
export const keeps = (g: Gear): boolean => g.k === 'flip' || g.k === 'dial' || g.k === 'pick';
/** 외칠 말 */
export function orderText(c: number, v: number): string { const g = GEAR[c]; if (!g) return ''; switch (g.k) { case 'tap': case 'hold': return g.say!; case 'beat': return `${g.name} ${COUNT[v] ?? v} 번!`; case 'dial': return `${g.name} ${NUMBER[v] ?? v + 1}!`; default: return `${g.name} ${g.opts![v]}!`; } }
/** 이 단추에 넣을 수 있는 값인가 */
export const fits = (c: number, v: number): boolean => { const g = GEAR[c]; if (!g || !Number.isInteger(v)) return false; return keeps(g) ? v >= 0 && v < g.opts!.length : g.k === 'beat' ? v >= 1 && v <= 9 : v === 1; };

/** 자모로 푼 소리 (비슷하게 들리는 이름을 걸러 내려고) */
export function jamo(t: string): number[] { const out: number[] = []; for (const ch of t.replace(/\s/g, '')) { const n = ch.charCodeAt(0) - 0xac00; if (n < 0 || n > 11171) continue; out.push(Math.floor(n / 588), 100 + Math.floor((n % 588) / 28)); if (n % 28) out.push(200 + (n % 28)); } return out; }
/** 두 소리가 얼마나 다른가: 0 같다 → 1 하나도 안 겹친다 */
export function unlike(a: string, b: string): number { const [x, y] = [jamo(a), jamo(b)]; let row = y.map((_, i) => i + 1); row.unshift(0); for (let i = 0; i < x.length; i++) { const next = [i + 1]; for (let j = 0; j < y.length; j++) next.push(Math.min(row[j] + (x[i] === y[j] ? 0 : 1), row[j + 1] + 1, next[j] + 1)); row = next; } return row[y.length] / Math.max(1, x.length, y.length); }
