import type { EmpireKey } from './empires';

export type ChessSkinId = 'classic' | EmpireKey;

export interface ChessSkinInfo {
  id: ChessSkinId;
  name: string;
  icon: string;
  desc: string;
  unlockLevel: number;
  coinCost: number;
  adCost: number;
}

export const CHESS_SKIN_CATALOG: ChessSkinInfo[] = [
  {
    id: 'classic',
    name: 'Quân Cờ Cổ Điển (Mặc Định)',
    icon: '♟️',
    desc: 'Quân Staunton gỗ tiện truyền thống',
    unlockLevel: 1,
    coinCost: 0,
    adCost: 0,
  },
  {
    id: 'egypt',
    name: 'Chibi Ai Cập Saladin',
    icon: '🇪🇬',
    desc: 'Mamluk & Sultan sa mạc',
    unlockLevel: 4,
    coinCost: 120,
    adCost: 1,
  },
  {
    id: 'rome',
    name: 'Chibi Đế Chế La Mã',
    icon: '🇮🇹',
    desc: 'Lê Dương & Hoàng Đế Caesar',
    unlockLevel: 7,
    coinCost: 200,
    adCost: 2,
  },
  {
    id: 'england',
    name: 'Chibi Thập Tự Chinh Anh',
    icon: '🇬🇧',
    desc: 'Hiệp sĩ & Vua Sư Tử Tâm',
    unlockLevel: 10,
    coinCost: 300,
    adCost: 2,
  },
  {
    id: 'china',
    name: 'Chibi Hoàng Triều Đại Minh',
    icon: '🇨🇳',
    desc: 'Thiết kỵ & Hoàng Đế Thiên Tử',
    unlockLevel: 11,
    coinCost: 400,
    adCost: 3,
  },
  {
    id: 'japan',
    name: 'Chibi Samurai Chiến Quốc',
    icon: '🇯🇵',
    desc: 'Samurai & Tướng Quân Shōgun',
    unlockLevel: 13,
    coinCost: 500,
    adCost: 3,
  },
];

export function getSkinInfo(id: ChessSkinId): ChessSkinInfo {
  return CHESS_SKIN_CATALOG.find((s) => s.id === id) ?? CHESS_SKIN_CATALOG[0];
}

export const COIN_REWARDS = { win: 50, bossWin: 80, other: 15 };
