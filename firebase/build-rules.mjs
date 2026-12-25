// Firebase Realtime Database 보안 규칙을 만든다 (설계안 2-4 표).
// 규칙 글이 길고 같은 조각이 반복돼서, 조각을 이어 붙여 database.rules.json 을 만든다.
//   node firebase/build-rules.mjs   → firebase/database.rules.json 갱신
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const R = "root.child('rooms').child($code)";
const AUTH = 'auth != null';
// 「방 사람」: members/{내 uid} 가 가리키는 자리의 주인이 나
const M = `(${AUTH} && ${R}.child('members').child(auth.uid).isString() && ${R}.child('players').child(${R}.child('members').child(auth.uid).val()).child('uid').val() === auth.uid)`;
const REF = `(${AUTH} && ${R}.child('meta/ref/uid').val() === auth.uid)`;
const HOST = `(${AUTH} && ${R}.child('meta/host/uid').val() === auth.uid)`;
const DAY = 86400000;
// 「내 코드」에 쓰는 글자: 헷갈리는 0 O 1 I 는 뺐다 (app/src/profile/progress.ts 와 같아야 한다)
const CODE_CHARS = 'A-HJ-NP-Z2-9';

/** uid 표현식의 주인이 ms 넘게 자리를 비웠나 (끊김 · 화면 뒤로 보냄) */
const gone = (uidExpr, ms) => {
  const P = `${R}.child('presence').child(${uidExpr})`;
  return `(${P}.child('online').val() !== true || (${P}.child('awayAt').isNumber() && now - ${P}.child('awayAt').val() > ${ms}))`;
};

// players/$seat 에서 본 새 방 데이터 (방을 만드는 순간에는 root 에 아직 meta 가 없다)
const NR = 'newData.parent().parent()';

const seatCreate = `(!data.exists() && newData.child('uid').val() === auth.uid && newData.child('isNpc').val() !== true && (newData.child('role').val() === 'spectator' || (${NR}.child('meta/status').val() === 'lobby' && ${NR}.child('meta/approvalInLobby').val() !== true) || ${NR}.child('meta/host/uid').val() === auth.uid || ${R}.child('approvals').child(auth.uid).val() === true))`;
const seatSelf = `(data.child('uid').val() === auth.uid && (!newData.exists() || (newData.child('isNpc').val() === data.child('isNpc').val() && (newData.child('uid').val() !== auth.uid || newData.child('role').val() === data.child('role').val() || newData.child('role').val() === 'spectator'))))`;
const seatReclaim = `(data.exists() && data.child('isNpc').val() !== true && data.child('uid').val() !== auth.uid && newData.child('uid').val() === auth.uid && newData.child('role').val() === data.child('role').val() && newData.child('isNpc').val() === data.child('isNpc').val() && ${gone("data.child('uid').val()", 10000)})`;

// fx 한 줄이 던지기일 때: 보낸 자리가 내 자리이고, 받는 자리는 있는 남의 자리이며 던지기 금지가 아니다
const TO = "newData.child('to').val()";
const throwOk = `(newData.child('to').isString() && ${R}.child('players').child(newData.child('seat').val()).child('uid').val() === auth.uid && ${TO} !== newData.child('seat').val() && ${R}.child('players').child(${TO}).child('uid').exists() && ${R}.child('players').child(${TO}).child('noThrow').val() !== true)`;

const roleTakeover = (ms) =>
  `${AUTH} && data.parent().exists() && newData.child('uid').val() === auth.uid && (data.child('uid').val() === auth.uid || (${M} && ${gone("data.child('uid').val()", ms)}))`;

// 방장 넘겨주기: 지금 방장이 이 방에 앉은 사람(NPC · 관전 아님)에게만. 자리와 주인이 맞아야 한다
const NEW_SEAT = `${R}.child('players').child(newData.child('seat').val())`;
const hostHandoff = `${AUTH} && data.child('uid').val() === auth.uid && newData.child('seat').isString() && newData.child('uid').isString() && ${NEW_SEAT}.child('uid').val() === newData.child('uid').val() && ${NEW_SEAT}.child('isNpc').val() !== true && ${NEW_SEAT}.child('role').val() === 'player'`;

const rules = {
  rules: {
    // 업적 · 칭호 (설계안 7-1): 「내 코드」 하나에 한 사람 기록. 코드를 아는 사람만 읽고 쓴다.
    // profiles 전체는 아무도 못 읽는다 (코드 목록을 훔쳐볼 수 없게). 지우기도 못 한다.
    profiles: {
      $code: {
        '.read': `${AUTH} && $code.matches(/^[${CODE_CHARS}]{8}$/)`,
        '.write': `${AUTH} && newData.exists()`,
        '.validate': `$code.matches(/^[${CODE_CHARS}]{8}$/) && newData.hasChildren(['v', 'at'])`,
        v: { '.validate': 'newData.isNumber() && newData.val() >= 1 && newData.val() <= 100' },
        at: { '.validate': 'newData.isNumber() && newData.val() <= now + 60000' },
        title: { '.validate': "newData.isString() && newData.val().length <= 12 && newData.val().matches(/^[a-z0-9]*$/)" },
        c: {
          $k: { '.validate': `$k.matches(/^[a-z0-9]{1,12}$/) && newData.isNumber() && newData.val() >= 0 && newData.val() <= 1000000` },
        },
        got: {
          $k: { '.validate': `$k.matches(/^[a-z0-9]{1,12}$/) && newData.isNumber() && newData.val() <= now + 60000` },
        },
        $other: { '.validate': false },
      },
    },
    roomIndex: {
      '.read': AUTH,
      '.indexOn': ['.value'],
      $code: {
        '.write': `${AUTH} && (!data.exists() || now - data.val() > ${DAY} || root.child('rooms').child($code).child('meta/ref/uid').val() === auth.uid)`,
        '.validate': "$code.matches(/^[0-9]{4}$/) && newData.isNumber()",
      },
    },
    rooms: {
      $code: {
        // 24시간 넘게 아무도 안 쓴 방은 누구나 지울 수 있다 (방 청소)
        '.write': `${AUTH} && data.exists() && !newData.exists() && now - data.child('meta/lastActive').val() > ${DAY}`,
        meta: {
          '.read': AUTH,
          '.write': `${AUTH} && !data.exists() && newData.child('host/uid').val() === auth.uid && newData.child('ref/uid').val() === auth.uid`,
          ref: { '.write': roleTakeover(5000) },
          host: { '.write': `(${roleTakeover(30000)}) || (${hostHandoff})` },
          $other: { '.write': `data.parent().exists() && (${HOST} || ${REF})` },
        },
        presence: {
          '.read': AUTH,
          $uid: { '.write': `${AUTH} && auth.uid === $uid` },
        },
        players: {
          '.read': AUTH,
          $seat: {
            '.write': `${AUTH} && (${HOST} || ${REF} || ${seatCreate} || ${seatSelf} || ${seatReclaim})`,
            '.validate': "!newData.exists() || (newData.hasChildren(['uid', 'name', 'role']) && newData.child('name').isString() && newData.child('name').val().length <= 40 && (newData.child('role').val() === 'player' || newData.child('role').val() === 'spectator'))",
          },
        },
        members: {
          $uid: {
            '.read': `${AUTH} && auth.uid === $uid`,
            '.write': `${AUTH} && auth.uid === $uid && (!newData.exists() || newData.parent().parent().child('players').child(newData.val()).child('uid').val() === auth.uid)`,
            '.validate': '!newData.exists() || newData.isString()',
          },
        },
        approvals: {
          '.read': AUTH,
          $uid: { '.write': HOST },
        },
        requests: {
          '.read': `${HOST} || ${REF}`,
          $uid: {
            '.read': `${AUTH} && auth.uid === $uid`,
            '.write': `${AUTH} && (auth.uid === $uid || ${HOST})`,
          },
        },
        claims: {
          '.read': AUTH,
          $seat: {
            '.write': `${AUTH} && (newData.child('uid').val() === auth.uid || !newData.exists())`,
          },
        },
        settings: { '.read': M, '.write': HOST },
        chips: {
          '.read': M,
          '.write': REF,
          $seat: { '.validate': "newData.child('n').isNumber() && newData.child('debt').isNumber()" },
        },
        state: { '.read': M, '.write': REF },
        // 실시간 자리 (장보기 카트, 앱 net/live.ts): 게임 중에 제 자리 한 줄만 덮어쓴다. 짧은 글자만. 남의 줄은 못 고치고, 심판은 지우기만 한다
        live: {
          '.read': M,
          $seat: {
            '.write': `(${M} && ${R}.child('players').child($seat).child('uid').val() === auth.uid && ${R}.child('meta/status').val() === 'playing') || (${REF} && !newData.exists())`,
            '.validate': 'newData.isString() && newData.val().length <= 64 && newData.val().matches(/^[0-9a-z.-]+$/)',
          },
        },
        // 오늘의 기록 (설계안 7-3): 심판이 적고 방 사람이 본다
        record: { '.read': M, '.write': REF },
        private: {
          $seat: {
            '.read': `${AUTH} && ${R}.child('players').child($seat).child('uid').val() === auth.uid`,
            '.write': REF,
          },
        },
        secret: { '.read': REF, '.write': REF },
        actions: {
          '.read': REF,
          $id: {
            '.write': `(${REF} && !newData.exists()) || (!data.exists() && ${M} && newData.child('uid').val() === auth.uid && ${R}.child('players').child(newData.child('seat').val()).child('uid').val() === auth.uid)`,
          },
        },
        chat: {
          '.read': M,
          $id: {
            '.write': `(${REF} && !newData.exists()) || (!data.exists() && ${M} && newData.child('uid').val() === auth.uid)`,
            '.validate': "!newData.exists() || (newData.child('text').isString() && newData.child('text').val().length <= 30)",
          },
        },
        fx: {
          '.read': M,
          '.indexOn': ['at'],
          $id: {
            '.write': `(${REF} && !newData.exists()) || (!data.exists() && ${M} && newData.child('uid').val() === auth.uid)`,
            // 던지기(to 가 있음, 설계안 5-4): 내 자리에서, 남의 자리로, 「나한테 던지기 금지」가 아닌 사람에게만
            '.validate': `!newData.exists() || (newData.child('emoji').isString() && newData.child('emoji').val().length <= 16 && (!newData.child('to').exists() || ${throwOk}))`,
          },
        },
        errors: {
          $seat: {
            '.read': `${AUTH} && ${R}.child('players').child($seat).child('uid').val() === auth.uid`,
            '.write': `${REF} || (${AUTH} && ${R}.child('players').child($seat).child('uid').val() === auth.uid && !newData.exists())`,
          },
        },
      },
    },
  },
};

const out = fileURLToPath(new URL('./database.rules.json', import.meta.url));
writeFileSync(out, JSON.stringify(rules, null, 2) + '\n');
console.log('wrote', out);
