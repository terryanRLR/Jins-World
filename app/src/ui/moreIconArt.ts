// 손으로 그린 게임 아이콘. gameIconArt.ts 는 Design 저장소에서 자동으로 만드는 파일이라, 거기에 아직 없는 새 게임의 그림을 여기에 둔다.
// Design 저장소의 아이콘.mjs 에 옮겨 그리면 여기서 지운다 (GameIcon.tsx 가 둘을 합쳐 본다).
const LINE = 'stroke="#2b1d33" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const petal = (x: number, y: number, c: string) => `<circle cx="${x}" cy="${y}" r="9.5" fill="${c}" ${LINE}/>`;
export const MORE_ICON_ART: Record<string, string> = {
  bloom: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c9f08a"/><stop offset="1" stop-color="#58b04a"/></linearGradient><clipPath id="c"><rect x="2" y="2" width="92" height="86" rx="24"/></clipPath></defs><rect x="2" y="6" width="92" height="88" rx="24" fill="#2b6e2a"/><rect x="2" y="2" width="92" height="86" rx="24" fill="url(#b)"/>'
    + '<g clip-path="url(#c)"><path d="M0 34H96V58H0Z" fill="#ff9dbf"/><path d="M36 0H60V96H36Z" fill="#ff9dbf"/><path d="M0 40H96V52H0Z" fill="#fff3d6"/><path d="M42 0H54V96H42Z" fill="#fff3d6"/></g><path d="M8 25Q9 8 26 7.5H70Q87 8 88 25" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" stroke-linecap="round"/>'
    + `<path d="M48 74Q22 74 20 56Q38 54 48 74Q58 54 76 56Q74 74 48 74Z" fill="#37b24d" ${LINE}/>${petal(48, 26, '#f0407c')}${petal(64, 38, '#f0407c')}${petal(58, 56, '#f0407c')}${petal(38, 56, '#f0407c')}${petal(32, 38, '#f0407c')}<circle cx="48" cy="43" r="11" fill="#ffd43b" ${LINE}/><circle cx="44" cy="42" r="2" fill="#2b1d33"/><circle cx="52" cy="42" r="2" fill="#2b1d33"/><path d="M44.5 46.5Q48 50 51.5 46.5" fill="none" stroke="#2b1d33" stroke-width="2.4" stroke-linecap="round"/></svg>`,
};
