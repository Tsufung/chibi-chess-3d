import { EmpireKey } from './empires';

export interface RankTierInfo {
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'legend';
  name: string;
  badge: string;
  color: string;
  minLevel: number;
  aiDepth: number;
  blunderChance: number;
  freeUndos: number;
  freeHints: number;
  losePenalty: number;
}

export interface RankedStageConfig {
  level: number;
  tier: RankTierInfo;
  opponentEmpire: EmpireKey;
  opponentTitle: string;
  isBoss: boolean;
}

export interface ScoreBreakdown {
  baseScore: number;
  bossBonus: number;
  speedBonus: number;
  armyBonus: number;
  noUndoBonus: number;
  streakMult: number;
  total: number;
}

export const RANK_TIERS: RankTierInfo[] = [
  {
    id: 'bronze',
    name: 'Đồng',
    badge: '🥉',
    color: '#cd7f32',
    minLevel: 1,
    aiDepth: 1,
    blunderChance: 0.34,
    freeUndos: 2,
    freeHints: 1,
    losePenalty: 0,
  },
  {
    id: 'silver',
    name: 'Bạc',
    badge: '🥈',
    color: '#cbd5e1',
    minLevel: 4,
    aiDepth: 1,
    blunderChance: 0.14,
    freeUndos: 2,
    freeHints: 1,
    losePenalty: 0,
  },
  {
    id: 'gold',
    name: 'Vàng',
    badge: '🥇',
    color: '#facc15',
    minLevel: 7,
    aiDepth: 2,
    blunderChance: 0.06,
    freeUndos: 2,
    freeHints: 1,
    losePenalty: 120,
  },
  {
    id: 'platinum',
    name: 'Bạch Kim',
    badge: '💎',
    color: '#38bdf8',
    minLevel: 10,
    aiDepth: 2,
    blunderChance: 0,
    freeUndos: 1,
    freeHints: 1,
    losePenalty: 180,
  },
  {
    id: 'legend',
    name: 'Huyền Thoại',
    badge: '👑',
    color: '#f472b6',
    minLevel: 13,
    aiDepth: 3,
    blunderChance: 0,
    freeUndos: 0,
    freeHints: 0,
    losePenalty: 250,
  },
];

const TIER_EMPIRE_ORDER: EmpireKey[] = ['egypt', 'rome', 'england', 'china', 'japan'];

const BOSS_TITLES: Record<EmpireKey, string> = {
  egypt: 'BOSS • Sultan Saladin Bất Bại',
  rome: 'BOSS • Hoàng Đế Caesar',
  england: 'BOSS • Vua Richard Sư Tử Tâm',
  china: 'BOSS • Hoàng Đế Thiên Tử',
  japan: 'BOSS • Đại Tướng Shōgun',
};

export function getTierForLevel(level: number): RankTierInfo {
  let chosen = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (level >= tier.minLevel) chosen = tier;
  }
  return chosen;
}

export function getRankedStageConfig(level: number, playerEmpire: EmpireKey): RankedStageConfig {
  const tier = getTierForLevel(level);
  const tierIdx = RANK_TIERS.findIndex((t) => t.id === tier.id);
  const isBoss = level % 3 === 0;

  let oppEmpire: EmpireKey;
  if (level <= 12) {
    oppEmpire = TIER_EMPIRE_ORDER[tierIdx];
  } else {
    oppEmpire = TIER_EMPIRE_ORDER[(level - 1) % TIER_EMPIRE_ORDER.length];
  }

  // Avoid mirror matchup if player picked the same empire
  if (oppEmpire === playerEmpire) {
    const altIdx = (TIER_EMPIRE_ORDER.indexOf(oppEmpire) + 1) % TIER_EMPIRE_ORDER.length;
    oppEmpire = TIER_EMPIRE_ORDER[altIdx];
  }

  const opponentTitle = isBoss
    ? BOSS_TITLES[oppEmpire]
    : `Vòng ${level} • Quân Đoàn ${tier.name}`;

  return {
    level,
    tier,
    opponentEmpire: oppEmpire,
    opponentTitle,
    isBoss,
  };
}

export function calculateRankedVictoryScore(params: {
  level: number;
  isBoss: boolean;
  totalMoves: number;
  armyBonus: number;
  usedUndos: number;
  newStreak: number;
}): ScoreBreakdown {
  const baseScore = 500 + params.level * 150;
  const bossBonus = params.isBoss ? Math.round(baseScore * 0.5) : 0;
  const speedBonus = params.totalMoves <= 25 ? 400 : params.totalMoves <= 40 ? 200 : 0;
  const armyBonus = params.armyBonus;
  const noUndoBonus = params.usedUndos === 0 ? 250 : 0;
  const streakMult =
    params.newStreak >= 5 ? 2.0 : params.newStreak >= 3 ? 1.5 : params.newStreak >= 2 ? 1.2 : 1.0;

  const subtotal = baseScore + bossBonus + speedBonus + armyBonus + noUndoBonus;
  const total = Math.round(subtotal * streakMult);

  return {
    baseScore,
    bossBonus,
    speedBonus,
    armyBonus,
    noUndoBonus,
    streakMult,
    total,
  };
}
