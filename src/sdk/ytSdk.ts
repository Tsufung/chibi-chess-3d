import { EmpireKey } from '../data/empires';
import type { ChessSkinId } from '../data/skins';

export type ChessRewardPlacement =
  | 'extra_undo'
  | 'ai_hint'
  | 'revive_rewind'
  | 'double_rank_score'
  | 'protect_streak'
  | 'unlock_skin';

export interface ChessSaveData {
  rankScore: number;
  bestRankScore: number;
  rankLevel: number;
  winStreak: number;
  bestStreak: number;
  totalWins: number;
  playerEmpire: EmpireKey;
  coins: number;
  activeSkin: ChessSkinId;
  unlockedSkins: ChessSkinId[];
  skinAdProgress: Partial<Record<EmpireKey, number>>;
}

export const DEFAULT_CHESS_SAVE: ChessSaveData = {
  rankScore: 0,
  bestRankScore: 0,
  rankLevel: 1,
  winStreak: 0,
  bestStreak: 0,
  totalWins: 0,
  playerEmpire: 'japan',
  coins: 0,
  activeSkin: 'classic',
  unlockedSkins: ['classic'],
  skinAdProgress: {},
};

interface YTGameGlobal {
  IN_PLAYABLES_ENV?: boolean;
  game?: {
    firstFrameReady: () => void;
    gameReady: () => void;
    saveData: (data: string) => Promise<void>;
    loadData: () => Promise<string>;
  };
  engagement?: {
    sendScore: (score: { value: number }) => Promise<void>;
  };
  system?: {
    isAudioEnabled: () => boolean;
    onAudioEnabledChange: (cb: (enabled: boolean) => void) => () => void;
    onPause: (cb: () => void) => () => void;
    onResume: (cb: () => void) => () => void;
  };
  ads?: {
    requestInterstitialAd?: () => Promise<boolean | void>;
    requestRewardedAd?: (placementId?: string) => Promise<boolean | void>;
  };
}

declare global {
  interface Window {
    ytgame?: YTGameGlobal;
  }
}

const LOCAL_SAVE_KEY = 'chibi_chess_3d_ytp_v2';
const INTERSTITIAL_GRACE_MS = 120_000;
const INTERSTITIAL_COOLDOWN_MS = 75_000;

export class ChessYTSDK {
  public readonly isMock: boolean;
  private startTs = Date.now();
  private lastInterstitialTs = 0;
  private firstFrameSent = false;
  private gameReadySent = false;

  constructor() {
    this.isMock = !(typeof window !== 'undefined' && Boolean(window.ytgame?.IN_PLAYABLES_ENV));
  }

  public firstFrameReady(): void {
    if (this.firstFrameSent) return;
    this.firstFrameSent = true;
    try {
      window.ytgame?.game?.firstFrameReady();
    } catch {
      // Ignore mock/local failures
    }
  }

  public gameReady(): void {
    if (this.gameReadySent) return;
    this.gameReadySent = true;
    try {
      window.ytgame?.game?.gameReady();
    } catch {
      // Ignore mock/local failures
    }
  }

  public isAudioEnabled(): boolean {
    try {
      if (!this.isMock && window.ytgame?.system?.isAudioEnabled) {
        return window.ytgame.system.isAudioEnabled();
      }
    } catch {
      // Fallback
    }
    return true;
  }

  public subscribeLifecycle(handlers: {
    onAudioChange: (enabled: boolean) => void;
    onPause: () => void;
    onResume: () => void;
  }): void {
    try {
      window.ytgame?.system?.onAudioEnabledChange(handlers.onAudioChange);
      window.ytgame?.system?.onPause(handlers.onPause);
      window.ytgame?.system?.onResume(handlers.onResume);
    } catch {
      // Safe fallback in local mode
    }
  }

  public async loadSave(): Promise<ChessSaveData> {
    try {
      let raw = '';
      if (!this.isMock && window.ytgame?.game?.loadData) {
        raw = await window.ytgame.game.loadData();
      } else {
        raw = localStorage.getItem(LOCAL_SAVE_KEY) || '';
      }
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ChessSaveData>;
        return { ...DEFAULT_CHESS_SAVE, ...parsed };
      }
    } catch {
      // Return defaults
    }
    return { ...DEFAULT_CHESS_SAVE };
  }

  public async writeSave(data: ChessSaveData): Promise<void> {
    const serialized = JSON.stringify(data);
    try {
      if (!this.isMock && window.ytgame?.game?.saveData) {
        await window.ytgame.game.saveData(serialized);
      } else {
        localStorage.setItem(LOCAL_SAVE_KEY, serialized);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  public async sendScore(score: number): Promise<void> {
    const val = Math.max(0, Math.floor(score));
    try {
      if (!this.isMock && window.ytgame?.engagement?.sendScore) {
        await window.ytgame.engagement.sendScore({ value: val });
      }
    } catch {
      // Safe ignore outside YouTube
    }
  }

  public async showInterstitialIfEligible(): Promise<void> {
    const now = Date.now();
    if (now - this.startTs < INTERSTITIAL_GRACE_MS) return;
    if (now - this.lastInterstitialTs < INTERSTITIAL_COOLDOWN_MS) return;
    this.lastInterstitialTs = now;

    if (!this.isMock && window.ytgame?.ads?.requestInterstitialAd) {
      try {
        await window.ytgame.ads.requestInterstitialAd();
      } catch {
        // Ignore ad fill errors
      }
    }
  }

  public async showRewardedAd(placement: ChessRewardPlacement, rewardLabel: string): Promise<boolean> {
    if (!this.isMock && window.ytgame?.ads?.requestRewardedAd) {
      try {
        const res = await window.ytgame.ads.requestRewardedAd(placement);
        return res !== false;
      } catch {
        return false;
      }
    }
    // Clean, realistic simulated Rewarded Ad overlay for local / GitHub Pages testing
    return this.showSimulatedAdModal(rewardLabel);
  }

  private showSimulatedAdModal(rewardLabel: string): Promise<boolean> {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'ad-sim-backdrop';
      overlay.innerHTML = `
        <div class="ad-sim-card">
          <div class="ad-sim-badge">📺 QUẢNG CÁO THƯỞNG (REWARDED AD)</div>
          <div class="ad-sim-title">${rewardLabel}</div>
          <div class="ad-sim-sub">Đang phát quảng cáo ngắn để nhận quyền lợi...</div>
          <div class="ad-sim-bar"><div class="ad-sim-fill"></div></div>
          <div class="ad-sim-timer">Hoàn tất sau 1.5s...</div>
        </div>
      `;
      document.body.appendChild(overlay);

      const fill = overlay.querySelector<HTMLElement>('.ad-sim-fill')!;
      const timerEl = overlay.querySelector<HTMLElement>('.ad-sim-timer')!;
      const durationMs = 1500;
      const start = performance.now();

      const step = (now: number): void => {
        const elapsed = now - start;
        const pct = Math.min(100, (elapsed / durationMs) * 100);
        fill.style.width = `${pct}%`;
        const rem = Math.max(0, (durationMs - elapsed) / 1000).toFixed(1);
        timerEl.textContent = pct < 100 ? `Hoàn tất sau ${rem}s...` : '✅ Đã nhận thưởng!';
        if (elapsed < durationMs) {
          requestAnimationFrame(step);
        } else {
          setTimeout(() => {
            overlay.remove();
            resolve(true);
          }, 220);
        }
      };
      requestAnimationFrame(step);
    });
  }
}
