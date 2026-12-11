import './styles.css';
import { EMPIRES, EMPIRE_LIST, EmpireKey, PieceType } from './data/empires';
import {
  calculateRankedVictoryScore,
  getRankedStageConfig,
  getTierForLevel,
  RankedStageConfig,
  ScoreBreakdown,
} from './data/ranking';
import { ChessEngine, ChessMove, MoveResult, SquareCoord } from './engine/chessEngine';
import { SoundEngine } from './audio/soundEngine';
import { CameraPreset, ChessSceneController } from './scene/sceneController';
import { PieceUserData } from './scene/chibiBuilder';
import { ChessSaveData, ChessYTSDK, DEFAULT_CHESS_SAVE } from './sdk/ytSdk';

type GameMode = 'ranked' | 'ai' | 'pvp';
type AppScreen = 'lobby' | 'playing';

const PIECE_OPTIONS: { type: PieceType; label: string }[] = [
  { type: 'k', label: '♔ Vua (Đại Tướng)' },
  { type: 'q', label: '♕ Hậu (Nữ Tướng / Hoàng Hậu)' },
  { type: 'r', label: '♖ Xe / Pháo Đài' },
  { type: 'n', label: '♘ Mã (Kỵ Binh Chibi)' },
  { type: 'b', label: '♗ Tượng (Pháp Sư / Quân Sư)' },
  { type: 'p', label: '♙ Tốt (Bộ Binh Chibi)' },
];

const CAMERA_CYCLE: { preset: CameraPreset; label: string }[] = [
  { preset: 'white', label: '🎥 Góc Trắng' },
  { preset: 'black', label: '🎥 Góc Đen' },
  { preset: 'top', label: '🦅 Toàn Cảnh' },
];

class ChibiChessApp {
  private engine = new ChessEngine();
  private sound = new SoundEngine();
  private sdk = new ChessYTSDK();
  private sceneCtrl: ChessSceneController;

  private save: ChessSaveData = { ...DEFAULT_CHESS_SAVE };
  private screen: AppScreen = 'lobby';
  private gameMode: GameMode = 'ranked';
  private whiteEmpire: EmpireKey = 'japan';
  private blackEmpire: EmpireKey = 'egypt';
  private manualAiDepth = 2;
  private autoRotate = false;
  private camCycleIdx = 0;

  // Active match runtime state
  private activeRankedStage: RankedStageConfig | null = null;
  private freeUndosLeft = 2;
  private usedUndosCount = 0;
  private freeHintsLeft = 1;
  private lastRoundScore: ScoreBreakdown | null = null;
  private doubledCurrentScore = false;
  private protectedCurrentStreak = false;
  private streakBeforeDefeat = 0;

  private selectedSq: SquareCoord | null = null;
  private selectedMoves: ChessMove[] = [];
  private isBusy = false;
  private isGameOver = false;
  private pendingPromoMove: ChessMove | null = null;

  // Screen & Modal roots
  private lobbyScreen!: HTMLElement;
  private gameHud!: HTMLElement;
  private pauseModal!: HTMLElement;
  private promoModal!: HTMLElement;
  private resultModal!: HTMLElement;
  private previewModal!: HTMLElement;
  private tooltip!: HTMLElement;

  // Lobby controls
  private rankedBanner!: HTMLElement;
  private diffSection!: HTMLElement;
  private blackPickerWrap!: HTMLElement;
  private vsBadge!: HTMLElement;
  private selWhite!: HTMLSelectElement;
  private selBlack!: HTMLSelectElement;
  private btnStartMatch!: HTMLButtonElement;
  private btnLobbySound!: HTMLButtonElement;

  // In-game HUD controls
  private hudRankTag!: HTMLElement;
  private chipWhite!: HTMLElement;
  private chipBlack!: HTMLElement;
  private chipWhiteLabel!: HTMLElement;
  private chipBlackLabel!: HTMLElement;
  private statusPill!: HTMLElement;
  private moveLog!: HTMLElement;
  private logCount!: HTMLElement;
  private historyDrawer!: HTMLElement;
  private btnHudSound!: HTMLButtonElement;
  private btnUndo!: HTMLButtonElement;
  private btnHint!: HTMLButtonElement;
  private btnCamCycle!: HTMLButtonElement;
  private btnCamLock!: HTMLButtonElement;
  private btnAutoRotate!: HTMLButtonElement;

  constructor() {
    this.mountUI();

    const container = document.getElementById('canvas-container')!;
    this.sceneCtrl = new ChessSceneController(container, this.sound, {
      onClickSquare: (r, c) => void this.handleSquareClick(r, c),
      onHoverPiece: (data, x, y) => this.updateTooltip(data, x, y),
    });

    // Notify YouTube Playables SDK immediately after initial render frame
    requestAnimationFrame(() => {
      this.sdk.firstFrameReady();
      this.sdk.gameReady();
    });

    // Bind YouTube Playables system audio & pause/resume lifecycle
    this.sound.enabled = this.sdk.isAudioEnabled();
    this.syncSoundButtons();
    this.sdk.subscribeLifecycle({
      onAudioChange: (enabled) => {
        this.sound.enabled = enabled;
        this.syncSoundButtons();
      },
      onPause: () => {
        if (this.screen === 'playing' && !this.isGameOver) {
          this.pauseModal.classList.add('open');
        }
      },
      onResume: () => {
        // Player can dismiss pause modal when ready
      },
    });

    void this.initSaveAndLobby();
  }

  private async initSaveAndLobby(): Promise<void> {
    this.save = await this.sdk.loadSave();
    this.whiteEmpire = this.save.playerEmpire;
    this.selWhite.value = this.whiteEmpire;
    this.updateLobbyUI();
    this.enterLobby();
  }

  private empireOptionsHTML(selected: EmpireKey): string {
    return EMPIRE_LIST.map(
      (emp) =>
        `<option value="${emp.key}" ${emp.key === selected ? 'selected' : ''}>${emp.flag} ${emp.shortName}</option>`
    ).join('');
  }

  private pieceOptionsHTML(selected: PieceType): string {
    return PIECE_OPTIONS.map(
      (opt) =>
        `<option value="${opt.type}" ${opt.type === selected ? 'selected' : ''}>${opt.label}</option>`
    ).join('');
  }

  private mountUI(): void {
    const uiRoot = document.getElementById('ui-root')!;
    uiRoot.innerHTML = `
      <!-- ==================== SCREEN 1: MAIN LOBBY ==================== -->
      <section id="lobby-screen">
        <div class="lobby-header">
          <div class="lobby-badge">YOUTUBE PLAYABLES • 3D CHIBI</div>
          <h1 class="lobby-title">⚔️ CỜ VUA CHIBI 3D</h1>
          <div class="lobby-subtitle">Vạn Quốc Chinh Đồ • Xếp Hạng 5 Đế Chế</div>
        </div>

        <div class="lobby-card">
          <div class="section-label">1. Chọn Chế Độ Chơi</div>
          <div class="mode-grid">
            <button class="mode-card active" data-mode="ranked">
              <span class="mode-icon">🏆</span>
              <span class="mode-name">Xếp Hạng</span>
              <span class="mode-desc">AI tăng theo Lv</span>
            </button>
            <button class="mode-card" data-mode="ai">
              <span class="mode-icon">🤖</span>
              <span class="mode-name">Đấu Tự Do</span>
              <span class="mode-desc">Tự chọn độ khó</span>
            </button>
            <button class="mode-card" data-mode="pvp">
              <span class="mode-icon">👥</span>
              <span class="mode-name">2 Người</span>
              <span class="mode-desc">Chơi cùng máy</span>
            </button>
          </div>

          <!-- Ranked Ladder Live Summary (Visible in Ranked Mode) -->
          <div id="ranked-banner" class="ranked-banner">
            <div class="ranked-top">
              <span id="lobby-rank-pill" class="rank-pill">🥉 Đồng • Vòng 1</span>
              <span id="lobby-score-pill" class="rank-score-pill">⭐ 0 điểm</span>
            </div>
            <div id="lobby-ranked-next" class="ranked-next"></div>
          </div>

          <!-- Manual AI Difficulty (Visible ONLY in Quick Play AI Mode) -->
          <div id="diff-section" class="hidden">
            <div class="section-label">2. Cấp Độ AI (Tự Do)</div>
            <div class="diff-pills">
              <button class="diff-pill" data-depth="1">🛡️ Tân Binh</button>
              <button class="diff-pill active" data-depth="2">⚔️ Tướng Quân</button>
              <button class="diff-pill" data-depth="3">👑 Đại Đế</button>
            </div>
          </div>

          <div class="section-label">Chọn Đế Chế Xuất Quân</div>
          <div class="versus-row">
            <div class="side-box">
              <label for="sel-white">⚪ Đế Chế Của Bạn (Trắng)</label>
              <select id="sel-white" class="hud-select">${this.empireOptionsHTML(this.whiteEmpire)}</select>
            </div>
            <div id="vs-badge" class="vs-badge hidden">VS</div>
            <div id="black-picker-wrap" class="side-box hidden">
              <label for="sel-black">⚫ Đế Chế Đối Thủ (Đen)</label>
              <select id="sel-black" class="hud-select">${this.empireOptionsHTML(this.blackEmpire)}</select>
            </div>
          </div>

          <button id="btn-start-match" class="play-cta">⚔️ KHAI CHIẾN VÒNG 1</button>

          <div class="lobby-footer">
            <button id="btn-random-empires" class="util-btn">🎲 Đổi Đế Chế</button>
            <button id="btn-open-studio" class="util-btn">🎬 Phòng Tập Trận</button>
            <button id="btn-lobby-sound" class="util-btn">🔊 Âm: Bật</button>
          </div>
        </div>
      </section>

      <!-- ==================== SCREEN 2: CLEAN IN-GAME HUD ==================== -->
      <section id="game-hud" class="hidden">
        <div class="hud-top-left">
          <button id="btn-pause" class="icon-btn" title="Menu Trận Đấu">⏸️</button>
          <button id="btn-hud-sound" class="icon-btn" title="Bật/Tắt Âm Thanh">🔊</button>
        </div>

        <div class="hud-top-center glass-pill">
          <span id="hud-rank-tag" class="hud-rank-tag">🥉 Lv 1</span>
          <div id="chip-white" class="player-chip active">
            <span class="chip-dot"></span>
            <span id="chip-white-label" class="chip-name">🇯🇵 Nhật Bản</span>
          </div>
          <div id="status-pill" class="match-status-pill">Lượt Phe Trắng</div>
          <div id="chip-black" class="player-chip">
            <span class="chip-dot black"></span>
            <span id="chip-black-label" class="chip-name">🇪🇬 Ai Cập</span>
          </div>
        </div>

        <div class="hud-top-right">
          <button id="btn-toggle-log" class="icon-btn" title="Nhật Ký Nước Đi">
            📜 <span id="log-count" class="log-badge">0</span>
          </button>
          <div id="history-drawer" class="history-drawer hidden">
            <div class="drawer-header">
              <span>📜 Nhật Ký Nước Đi</span>
              <span style="opacity:0.65;font-size:10px">SAN</span>
            </div>
            <div id="move-log" class="move-log">
              <div class="move-empty">Chưa có nước đi nào.</div>
            </div>
          </div>
        </div>

        <div class="hud-bottom-bar glass-pill">
          <button id="btn-undo" class="action-btn">↩️ Đi Lại (2)</button>
          <button id="btn-hint" class="action-btn">💡 Gợi Ý (1)</button>
          <button id="btn-cam-cycle" class="action-btn">🎥 Góc Trắng</button>
          <button id="btn-cam-lock" class="action-btn active-toggle" title="Khóa cố định góc nhìn để chạm bàn cờ không bị xoay">🔒 Cố Định Góc</button>
          <button id="btn-auto-rotate" class="action-btn hidden">🔄 Xoay Tự Động</button>
        </div>
      </section>

      <!-- ==================== PIECE TOOLTIP ==================== -->
      <div id="piece-tooltip">
        <div class="tt-name"></div>
        <div class="tt-role"></div>
        <div class="tt-empire"></div>
      </div>

      <!-- ==================== PAUSE MENU MODAL ==================== -->
      <div id="pause-modal" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">⏸️ Tạm Dừng Trận Đấu</div>
          <div class="modal-desc">Bạn muốn tiếp tục chiến đấu hay quay về sảnh chọn chế độ?</div>
          <div class="modal-stack">
            <button id="btn-resume" class="hud-btn">▶️ Tiếp Tục Trận Đấu</button>
            <button id="btn-restart-match" class="hud-btn secondary">🔄 Đấu Lại Ván Này</button>
            <button id="btn-back-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
          </div>
        </div>
      </div>

      <!-- ==================== PAWN PROMOTION MODAL ==================== -->
      <div id="promo-modal" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">👑 Phong Cấp Binh Chủng</div>
          <div class="modal-desc">Chiến binh Chibi đã tiến tới cuối chiến tuyến! Chọn cấp bậc phong tặng:</div>
          <div class="promo-grid">
            <button class="promo-card" data-promo="q">
              <div class="promo-icon">👑</div>
              <div class="promo-label">Hậu (Queen)</div>
            </button>
            <button class="promo-card" data-promo="r">
              <div class="promo-icon">🏰</div>
              <div class="promo-label">Xe / Pháo Đài</div>
            </button>
            <button class="promo-card" data-promo="b">
              <div class="promo-icon">🔮</div>
              <div class="promo-label">Tượng (Pháp Sư)</div>
            </button>
            <button class="promo-card" data-promo="n">
              <div class="promo-icon">🐎</div>
              <div class="promo-label">Mã (Kỵ Binh)</div>
            </button>
          </div>
        </div>
      </div>

      <!-- ==================== MATCH RESULT MODAL ==================== -->
      <div id="result-modal" class="modal-backdrop">
        <div class="modal-card">
          <div id="result-trophy" class="result-trophy">🏆</div>
          <div id="result-title" class="modal-title">CHIẾN THẮNG!</div>
          <div id="result-desc" class="modal-desc"></div>
          <div id="rank-up-banner" class="rank-up-banner hidden"></div>
          <div id="score-breakdown" class="score-breakdown hidden"></div>
          <div id="result-stats" class="result-stats"></div>
          <div id="result-actions" class="modal-stack"></div>
        </div>
      </div>

      <!-- ==================== 3D STUDIO MODAL (LOBBY ONLY) ==================== -->
      <div id="preview-modal" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">🎬 Phòng Tập Trận 3D</div>
          <div class="modal-desc">Xem cận cảnh 6 tuyệt chiêu riêng của từng quân Chibi và hoạt ảnh Vua quỳ gối.</div>

          <div class="studio-grid">
            <div>
              <label for="prev-att-emp">Đế Chế Tấn Công</label>
              <select id="prev-att-emp" class="hud-select">${this.empireOptionsHTML('japan')}</select>
            </div>
            <div>
              <label for="prev-att-type">Quân Tấn Công</label>
              <select id="prev-att-type" class="hud-select">${this.pieceOptionsHTML('r')}</select>
            </div>
            <div>
              <label for="prev-def-emp">Đế Chế Phòng Thủ</label>
              <select id="prev-def-emp" class="hud-select">${this.empireOptionsHTML('england')}</select>
            </div>
            <div>
              <label for="prev-def-type">Quân Phòng Thủ</label>
              <select id="prev-def-type" class="hud-select">${this.pieceOptionsHTML('p')}</select>
            </div>
          </div>

          <div class="btn-row">
            <button id="btn-run-combat" class="hud-btn">⚔️ Diễn Tập Giao Tranh</button>
          </div>

          <div class="studio-divider"></div>

          <div class="studio-single">
            <label for="prev-king-emp">Vua Quỳ Gối (Chiếu Hết)</label>
            <select id="prev-king-emp" class="hud-select">${this.empireOptionsHTML('rome')}</select>
          </div>

          <div class="btn-row">
            <button id="btn-run-mate" class="hud-btn studio">👑 Xem Vua Quỳ Gối</button>
            <button id="btn-close-studio" class="hud-btn secondary">Đóng</button>
          </div>
        </div>
      </div>
    `;

    // Bind element refs
    this.lobbyScreen = document.getElementById('lobby-screen')!;
    this.gameHud = document.getElementById('game-hud')!;
    this.pauseModal = document.getElementById('pause-modal')!;
    this.promoModal = document.getElementById('promo-modal')!;
    this.resultModal = document.getElementById('result-modal')!;
    this.previewModal = document.getElementById('preview-modal')!;
    this.tooltip = document.getElementById('piece-tooltip')!;

    this.rankedBanner = document.getElementById('ranked-banner')!;
    this.diffSection = document.getElementById('diff-section')!;
    this.blackPickerWrap = document.getElementById('black-picker-wrap')!;
    this.vsBadge = document.getElementById('vs-badge')!;
    this.selWhite = document.getElementById('sel-white') as HTMLSelectElement;
    this.selBlack = document.getElementById('sel-black') as HTMLSelectElement;
    this.btnStartMatch = document.getElementById('btn-start-match') as HTMLButtonElement;
    this.btnLobbySound = document.getElementById('btn-lobby-sound') as HTMLButtonElement;

    this.hudRankTag = document.getElementById('hud-rank-tag')!;
    this.chipWhite = document.getElementById('chip-white')!;
    this.chipBlack = document.getElementById('chip-black')!;
    this.chipWhiteLabel = document.getElementById('chip-white-label')!;
    this.chipBlackLabel = document.getElementById('chip-black-label')!;
    this.statusPill = document.getElementById('status-pill')!;
    this.moveLog = document.getElementById('move-log')!;
    this.logCount = document.getElementById('log-count')!;
    this.historyDrawer = document.getElementById('history-drawer')!;
    this.btnHudSound = document.getElementById('btn-hud-sound') as HTMLButtonElement;
    this.btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
    this.btnHint = document.getElementById('btn-hint') as HTMLButtonElement;
    this.btnCamCycle = document.getElementById('btn-cam-cycle') as HTMLButtonElement;
    this.btnCamLock = document.getElementById('btn-cam-lock') as HTMLButtonElement;
    this.btnAutoRotate = document.getElementById('btn-auto-rotate') as HTMLButtonElement;

    this.bindUIEvents();
  }

  private syncSoundButtons(): void {
    this.btnLobbySound.textContent = this.sound.enabled ? '🔊 Âm: Bật' : '🔇 Âm: Tắt';
    this.btnHudSound.textContent = this.sound.enabled ? '🔊' : '🔇';
  }

  private updateLobbyUI(): void {
    const isRanked = this.gameMode === 'ranked';
    const isQuickAI = this.gameMode === 'ai';

    this.rankedBanner.classList.toggle('hidden', !isRanked);
    this.diffSection.classList.toggle('hidden', !isQuickAI);
    this.blackPickerWrap.classList.toggle('hidden', isRanked);
    this.vsBadge.classList.toggle('hidden', isRanked);

    const stage = getRankedStageConfig(this.save.rankLevel, this.whiteEmpire);
    if (isRanked) {
      this.blackEmpire = stage.opponentEmpire;
      const oppEmp = EMPIRES[stage.opponentEmpire];
      document.getElementById('lobby-rank-pill')!.textContent =
        `${stage.tier.badge} Rank ${stage.tier.name} • Vòng ${stage.level}`;
      document.getElementById('lobby-score-pill')!.textContent =
        `⭐ ${this.save.rankScore.toLocaleString()} điểm`;

      const streakHtml = this.save.winStreak > 0 ? `🔥 Chuỗi thắng: ${this.save.winStreak}` : '⚔️ AI tự tăng độ khó';
      const oppHtml = stage.isBoss
        ? `<span class="boss-tag">👹 ${stage.opponentTitle} (x1.5 điểm!)</span>`
        : `Đối thủ: ${oppEmp.flag} ${oppEmp.shortName}`;
      document.getElementById('lobby-ranked-next')!.innerHTML = `<span>${oppHtml}</span><span>${streakHtml}</span>`;

      this.btnStartMatch.textContent = stage.isBoss
        ? `👹 ĐẤU BOSS VÒNG ${stage.level}`
        : `⚔️ KHAI CHIẾN VÒNG ${stage.level}`;
    } else {
      this.blackEmpire = this.selBlack.value as EmpireKey;
      this.btnStartMatch.textContent =
        this.gameMode === 'ai' ? '⚔️ KHAI CHIẾN VỚI AI' : '👥 BẮT ĐẦU 2 NGƯỜI CHƠI';
    }

    // Live update 3D armies orbiting behind the Lobby
    this.sceneCtrl.syncBoard(this.engine.board, this.whiteEmpire, this.blackEmpire);
  }

  private bindUIEvents(): void {
    this.lobbyScreen.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playSelect();
        this.gameMode = btn.dataset.mode as GameMode;
        this.lobbyScreen.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateLobbyUI();
      });
    });

    this.lobbyScreen.querySelectorAll<HTMLButtonElement>('[data-depth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playSelect();
        this.manualAiDepth = Number(btn.dataset.depth) || 2;
        this.lobbyScreen.querySelectorAll('[data-depth]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    this.selWhite.addEventListener('change', () => {
      this.whiteEmpire = this.selWhite.value as EmpireKey;
      this.save.playerEmpire = this.whiteEmpire;
      void this.sdk.writeSave(this.save);
      this.updateLobbyUI();
    });

    this.selBlack.addEventListener('change', () => {
      this.blackEmpire = this.selBlack.value as EmpireKey;
      this.updateLobbyUI();
    });

    document.getElementById('btn-random-empires')!.addEventListener('click', () => {
      this.sound.playSelect();
      const keys = EMPIRE_LIST.map((e) => e.key);
      const wIdx = Math.floor(Math.random() * keys.length);
      let bIdx = Math.floor(Math.random() * keys.length);
      if (bIdx === wIdx) bIdx = (wIdx + 1) % keys.length;
      this.whiteEmpire = keys[wIdx];
      this.selWhite.value = this.whiteEmpire;
      this.selBlack.value = keys[bIdx];
      this.save.playerEmpire = this.whiteEmpire;
      void this.sdk.writeSave(this.save);
      this.updateLobbyUI();
    });

    this.btnStartMatch.addEventListener('click', () => {
      this.sound.playSelect();
      this.startMatch();
    });

    const toggleSound = (): void => {
      this.sound.enabled = !this.sound.enabled;
      this.syncSoundButtons();
    };
    this.btnLobbySound.addEventListener('click', toggleSound);
    this.btnHudSound.addEventListener('click', toggleSound);

    // Studio modal (ONLY in Lobby)
    document.getElementById('btn-open-studio')!.addEventListener('click', () => {
      if (this.isBusy) return;
      this.previewModal.classList.add('open');
    });
    document.getElementById('btn-close-studio')!.addEventListener('click', () => {
      this.previewModal.classList.remove('open');
    });
    document.getElementById('btn-run-combat')!.addEventListener('click', async () => {
      if (this.isBusy) return;
      const attEmp = (document.getElementById('prev-att-emp') as HTMLSelectElement).value as EmpireKey;
      const attType = (document.getElementById('prev-att-type') as HTMLSelectElement).value as PieceType;
      const defEmp = (document.getElementById('prev-def-emp') as HTMLSelectElement).value as EmpireKey;
      const defType = (document.getElementById('prev-def-type') as HTMLSelectElement).value as PieceType;
      this.previewModal.classList.remove('open');
      this.lobbyScreen.classList.add('hidden');
      this.isBusy = true;
      await this.sceneCtrl.playCombatPreview(attEmp, attType, defEmp, defType);
      this.isBusy = false;
      this.lobbyScreen.classList.remove('hidden');
      this.previewModal.classList.add('open');
    });
    document.getElementById('btn-run-mate')!.addEventListener('click', async () => {
      if (this.isBusy) return;
      const loserEmp = (document.getElementById('prev-king-emp') as HTMLSelectElement).value as EmpireKey;
      this.previewModal.classList.remove('open');
      this.lobbyScreen.classList.add('hidden');
      this.isBusy = true;
      await this.sceneCtrl.playCheckmatePreview(loserEmp);
      this.isBusy = false;
      this.lobbyScreen.classList.remove('hidden');
      this.previewModal.classList.add('open');
    });

    // Pause menu
    document.getElementById('btn-pause')!.addEventListener('click', () => {
      this.pauseModal.classList.add('open');
    });
    document.getElementById('btn-resume')!.addEventListener('click', () => {
      this.pauseModal.classList.remove('open');
    });
    document.getElementById('btn-restart-match')!.addEventListener('click', () => {
      this.pauseModal.classList.remove('open');
      this.startMatch();
    });
    document.getElementById('btn-back-lobby')!.addEventListener('click', () => {
      this.pauseModal.classList.remove('open');
      this.enterLobby();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.screen === 'playing' && !this.isGameOver) {
        this.pauseModal.classList.toggle('open');
      }
    });

    // Collapsible Move History
    document.getElementById('btn-toggle-log')!.addEventListener('click', () => {
      this.historyDrawer.classList.toggle('hidden');
    });

    // Undo button with 2-free limit -> Rewarded AD for +2 Undos!
    this.btnUndo.addEventListener('click', () => {
      if (this.isBusy || this.isGameOver) return;
      void this.handleUndoRequest();
    });

    // AI Hint button with 1-free limit -> Rewarded AD for +2 Hints!
    this.btnHint.addEventListener('click', () => {
      if (this.isBusy || this.isGameOver) return;
      void this.handleHintRequest();
    });

    this.btnCamCycle.addEventListener('click', () => {
      this.camCycleIdx = (this.camCycleIdx + 1) % CAMERA_CYCLE.length;
      const item = CAMERA_CYCLE[this.camCycleIdx];
      this.btnCamCycle.textContent = item.label;
      this.sceneCtrl.setCameraView(item.preset);
    });

    this.btnCamLock.addEventListener('click', () => {
      this.sound.playSelect();
      const nextLocked = !this.sceneCtrl.isCameraLocked();
      this.sceneCtrl.setCameraLocked(nextLocked);
      this.btnCamLock.classList.toggle('active-toggle', nextLocked);
      this.btnCamLock.textContent = nextLocked ? '🔒 Cố Định Góc' : '🔓 Xoay Tự Do';
    });

    this.btnAutoRotate.addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      this.btnAutoRotate.classList.toggle('active-toggle', this.autoRotate);
      this.btnAutoRotate.textContent = this.autoRotate ? '🔄 Xoay Tự Động: Bật' : '🔄 Xoay Tự Động';
    });

    this.promoModal.querySelectorAll<HTMLButtonElement>('[data-promo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.promo as PieceType;
        const move = this.pendingPromoMove;
        this.pendingPromoMove = null;
        this.promoModal.classList.remove('open');
        if (move) void this.executeMove(move, choice);
      });
    });
  }

  private enterLobby(): void {
    this.screen = 'lobby';
    this.isGameOver = false;
    this.isBusy = false;
    this.pendingPromoMove = null;
    this.engine.reset();
    this.updateLobbyUI();
    this.sceneCtrl.setMenuMode(true);

    this.gameHud.classList.add('hidden');
    this.historyDrawer.classList.add('hidden');
    this.pauseModal.classList.remove('open');
    this.resultModal.classList.remove('open');
    this.promoModal.classList.remove('open');
    this.tooltip.style.display = 'none';
    this.lobbyScreen.classList.remove('hidden');
  }

  private startMatch(): void {
    this.screen = 'playing';
    this.engine.reset();
    this.selectedSq = null;
    this.selectedMoves = [];
    this.isGameOver = false;
    this.isBusy = false;
    this.pendingPromoMove = null;
    this.lastRoundScore = null;
    this.doubledCurrentScore = false;
    this.protectedCurrentStreak = false;
    this.usedUndosCount = 0;
    this.camCycleIdx = 0;
    this.btnCamCycle.textContent = CAMERA_CYCLE[0].label;

    if (this.gameMode === 'ranked') {
      this.activeRankedStage = getRankedStageConfig(this.save.rankLevel, this.whiteEmpire);
      this.blackEmpire = this.activeRankedStage.opponentEmpire;
      this.freeUndosLeft = this.activeRankedStage.tier.freeUndos;
      this.freeHintsLeft = this.activeRankedStage.tier.freeHints;
      this.hudRankTag.classList.remove('hidden');
      this.hudRankTag.textContent = this.activeRankedStage.isBoss
        ? `👹 BOSS Lv ${this.activeRankedStage.level}`
        : `${this.activeRankedStage.tier.badge} Lv ${this.activeRankedStage.level}`;
    } else {
      this.activeRankedStage = null;
      this.blackEmpire = this.selBlack.value as EmpireKey;
      this.freeUndosLeft = 2;
      this.freeHintsLeft = 1;
      this.hudRankTag.classList.toggle('hidden', true);
    }

    this.btnAutoRotate.classList.toggle('hidden', this.gameMode !== 'pvp');
    this.btnHint.classList.toggle('hidden', this.gameMode === 'pvp');

    this.lobbyScreen.classList.add('hidden');
    this.historyDrawer.classList.add('hidden');
    this.resultModal.classList.remove('open');
    this.gameHud.classList.remove('hidden');

    const wEmp = EMPIRES[this.whiteEmpire];
    const bEmp = EMPIRES[this.blackEmpire];
    this.chipWhiteLabel.textContent = `${wEmp.flag} ${wEmp.shortName}`;
    this.chipBlackLabel.textContent = `${bEmp.flag} ${bEmp.shortName}`;

    this.sceneCtrl.syncBoard(this.engine.board, this.whiteEmpire, this.blackEmpire);
    this.sceneCtrl.setMenuMode(false);
    this.refreshPerkButtons();
    this.refreshHUD('Lượt Phe Trắng', false);
  }

  private refreshPerkButtons(): void {
    if (this.freeUndosLeft > 0) {
      this.btnUndo.textContent = `↩️ Đi Lại (${this.freeUndosLeft})`;
      this.btnUndo.classList.remove('ad-perk');
    } else {
      this.btnUndo.textContent = '📺 Đi Lại (+2 AD)';
      this.btnUndo.classList.add('ad-perk');
    }

    if (this.freeHintsLeft > 0) {
      this.btnHint.textContent = `💡 Gợi Ý (${this.freeHintsLeft})`;
      this.btnHint.classList.remove('ad-perk');
    } else {
      this.btnHint.textContent = '📺 Gợi Ý (+2 AD)';
      this.btnHint.classList.add('ad-perk');
    }
  }

  private async handleUndoRequest(): Promise<void> {
    if (this.engine.historyLength === 0) return;

    // Out of free undos -> Watch Rewarded AD to unlock +2 Undos!
    if (this.freeUndosLeft <= 0) {
      this.isBusy = true;
      const rewarded = await this.sdk.showRewardedAd(
        'extra_undo',
        '↩️ Nhận +2 lượt Đi Lại (Undo)'
      );
      this.isBusy = false;
      if (!rewarded) return;
      this.freeUndosLeft += 2;
    }

    this.freeUndosLeft = Math.max(0, this.freeUndosLeft - 1);
    this.usedUndosCount += 1;
    this.performUndoSteps(this.gameMode !== 'pvp' && this.engine.turn === 'w' ? 2 : 1);
    this.refreshPerkButtons();
  }

  private performUndoSteps(steps: number): void {
    for (let i = 0; i < steps; i++) {
      if (this.engine.historyLength === 0) break;
      this.engine.undo();
    }
    this.isGameOver = false;
    this.resultModal.classList.remove('open');
    this.selectedSq = null;
    this.selectedMoves = [];
    this.sceneCtrl.syncBoard(this.engine.board, this.whiteEmpire, this.blackEmpire);
    this.updateCheckHalo();
    this.refreshHUD(this.engine.turn === 'w' ? 'Lượt Phe Trắng' : 'Lượt Phe Đen', false);
  }

  private async handleHintRequest(): Promise<void> {
    if (this.gameMode === 'pvp') return;
    if (this.engine.turn !== 'w') return;

    if (this.freeHintsLeft <= 0) {
      this.isBusy = true;
      const rewarded = await this.sdk.showRewardedAd(
        'ai_hint',
        '💡 Nhận +2 lượt Gợi Ý Nước Đi Vàng'
      );
      this.isBusy = false;
      if (!rewarded) return;
      this.freeHintsLeft += 2;
    }

    this.freeHintsLeft = Math.max(0, this.freeHintsLeft - 1);
    this.refreshPerkButtons();

    this.sound.playSelect();
    const best = this.engine.getBestAIMove(2, 'w', 0);
    if (best) {
      this.sceneCtrl.setHintMove(best.from, best.to);
      this.refreshHUD('💡 Đã hiện ô Gợi Ý (Xanh → Vàng)!', false);
    }
  }

  private async handleSquareClick(r: number, c: number): Promise<void> {
    if (this.screen !== 'playing' || this.isBusy || this.isGameOver || this.pendingPromoMove) return;
    if (this.gameMode !== 'pvp' && this.engine.turn === 'b') return;

    if (this.selectedSq) {
      const targetMove = this.selectedMoves.find((m) => m.to.r === r && m.to.c === c);
      if (targetMove) {
        if (targetMove.isPromo) {
          this.pendingPromoMove = targetMove;
          this.promoModal.classList.add('open');
          return;
        }
        await this.executeMove(targetMove, 'q');
        return;
      }
    }

    const cell = this.engine.board[r][c];
    if (cell && cell.color === this.engine.turn) {
      this.sound.playSelect();
      const allLegal = this.engine.getLegalMoves(this.engine.turn);
      this.selectedSq = { r, c };
      this.selectedMoves = allLegal.filter((m) => m.from.r === r && m.from.c === c);
      this.sceneCtrl.setSelection(this.selectedSq, this.selectedMoves);
    } else {
      this.selectedSq = null;
      this.selectedMoves = [];
      this.sceneCtrl.setSelection(null, []);
    }
  }

  private async executeMove(move: ChessMove, promoChoice: PieceType): Promise<void> {
    this.isBusy = true;
    this.selectedSq = null;
    this.selectedMoves = [];
    this.sceneCtrl.setHintMove(null, null);

    const result: MoveResult = this.engine.makeMove(move, promoChoice);

    await this.sceneCtrl.animateMoveAndCombat(
      move,
      result.piece,
      result.captured,
      promoChoice,
      this.whiteEmpire,
      this.blackEmpire
    );

    if (this.screen !== 'playing') {
      this.isBusy = false;
      return;
    }

    this.updateCheckHalo();

    if (result.isCheckmate) {
      this.isGameOver = true;
      const kingCoord = this.engine.findKing(this.engine.turn);
      if (kingCoord) {
        await this.sceneCtrl.animateKingCheckmate(kingCoord);
      }
      const whiteWon = result.piece.color === 'w';
      this.refreshHUD('🏆 CHIẾU HẾT!', true);
      await this.handleMatchEnd(whiteWon ? 'win' : 'lose');
      this.isBusy = false;
      return;
    }

    if (result.isStalemate) {
      this.isGameOver = true;
      this.refreshHUD('🤝 HÒA CỜ!', false);
      await this.handleMatchEnd('draw');
      this.isBusy = false;
      return;
    }

    if (result.inCheck) {
      this.sound.playCheck();
      this.refreshHUD('⚠️ CHIẾU TƯỚNG!', true);
    } else {
      this.refreshHUD(this.engine.turn === 'w' ? 'Lượt Phe Trắng' : 'Lượt Phe Đen', false);
    }

    if (this.autoRotate && this.gameMode === 'pvp') {
      const targetPreset: CameraPreset = this.engine.turn === 'w' ? 'white' : 'black';
      this.camCycleIdx = targetPreset === 'white' ? 0 : 1;
      this.btnCamCycle.textContent = CAMERA_CYCLE[this.camCycleIdx].label;
      this.sceneCtrl.setCameraView(targetPreset);
    }

    this.isBusy = false;

    if (this.gameMode !== 'pvp' && this.engine.turn === 'b' && !this.isGameOver) {
      void this.triggerAITurn();
    }
  }

  private async handleMatchEnd(outcome: 'win' | 'lose' | 'draw'): Promise<void> {
    const trophyEl = document.getElementById('result-trophy')!;
    const titleEl = document.getElementById('result-title')!;
    const descEl = document.getElementById('result-desc')!;
    const rankUpEl = document.getElementById('rank-up-banner')!;
    const breakdownEl = document.getElementById('score-breakdown')!;
    const statsEl = document.getElementById('result-stats')!;
    const actionsEl = document.getElementById('result-actions')!;

    rankUpEl.classList.add('hidden');
    breakdownEl.classList.add('hidden');

    if (this.gameMode === 'ranked' && this.activeRankedStage) {
      const stage = this.activeRankedStage;
      if (outcome === 'win') {
        const oldTier = getTierForLevel(this.save.rankLevel);
        this.save.winStreak += 1;
        this.save.bestStreak = Math.max(this.save.bestStreak, this.save.winStreak);
        this.save.totalWins += 1;

        const breakdown = calculateRankedVictoryScore({
          level: stage.level,
          isBoss: stage.isBoss,
          totalMoves: this.engine.moveListSAN.length,
          armyBonus: this.engine.countSurvivingBonus('w'),
          usedUndos: this.usedUndosCount,
          newStreak: this.save.winStreak,
        });
        this.lastRoundScore = breakdown;
        this.save.rankScore += breakdown.total;
        this.save.bestRankScore = Math.max(this.save.bestRankScore, this.save.rankScore);
        this.save.rankLevel += 1;

        const newTier = getTierForLevel(this.save.rankLevel);
        await this.sdk.writeSave(this.save);
        await this.sdk.sendScore(this.save.rankScore);

        trophyEl.textContent = stage.isBoss ? '👑' : '🏆';
        titleEl.textContent = stage.isBoss ? `HẠ GỤC BOSS VÒNG ${stage.level}!` : `VƯỢT VÒNG ${stage.level}!`;
        descEl.textContent = `Tổng điểm Rank hiện tại: ${this.save.rankScore.toLocaleString()} điểm`;

        if (newTier.id !== oldTier.id) {
          rankUpEl.textContent = `🎉 THĂNG HẠNG RANK UP! ${oldTier.badge} ${oldTier.name} ➔ ${newTier.badge} ${newTier.name}`;
          rankUpEl.classList.remove('hidden');
        }

        this.renderScoreBreakdown(breakdownEl, breakdown, false);
        breakdownEl.classList.remove('hidden');
        statsEl.textContent = `🔥 Chuỗi thắng: ${this.save.winStreak} • Tổng nước đi: ${this.engine.moveListSAN.length}`;

        actionsEl.innerHTML = `
          <button id="btn-ad-double" class="hud-btn ad-btn">📺 x2 Điểm Vòng Này (+${breakdown.total.toLocaleString()} điểm)</button>
          <button id="btn-next-level" class="hud-btn">⚔️ Sang Vòng ${this.save.rankLevel}</button>
          <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
        `;

        document.getElementById('btn-ad-double')!.addEventListener('click', async () => {
          if (this.doubledCurrentScore || !this.lastRoundScore) return;
          const ok = await this.sdk.showRewardedAd(
            'double_rank_score',
            `⚡ Nhân đôi +${this.lastRoundScore.total.toLocaleString()} điểm Rank!`
          );
          if (!ok) return;
          this.doubledCurrentScore = true;
          this.save.rankScore += this.lastRoundScore.total;
          this.save.bestRankScore = Math.max(this.save.bestRankScore, this.save.rankScore);
          await this.sdk.writeSave(this.save);
          await this.sdk.sendScore(this.save.rankScore);
          descEl.textContent = `Tổng điểm Rank hiện tại: ${this.save.rankScore.toLocaleString()} điểm (ĐÃ x2!)`;
          this.renderScoreBreakdown(breakdownEl, this.lastRoundScore, true);
          const btn = document.getElementById('btn-ad-double') as HTMLButtonElement;
          btn.disabled = true;
          btn.textContent = '✅ Đã Nhận x2 Điểm Rank!';
        });

        document.getElementById('btn-next-level')!.addEventListener('click', async () => {
          this.resultModal.classList.remove('open');
          await this.sdk.showInterstitialIfEligible();
          this.startMatch();
        });
      } else if (outcome === 'lose') {
        this.streakBeforeDefeat = this.save.winStreak;
        this.save.winStreak = 0;
        const penalty = stage.tier.losePenalty;
        if (penalty > 0) {
          this.save.rankScore = Math.max(0, this.save.rankScore - penalty);
        }
        await this.sdk.writeSave(this.save);

        trophyEl.textContent = '💀';
        titleEl.textContent = `THẤT BẠI VÒNG ${stage.level}!`;
        descEl.textContent =
          penalty > 0
            ? `Vua đã bị chiếu hết (-${penalty} điểm Rank). Xem quảng cáo để lùi 2 nước cứu ván ngay!`
            : `Vua đã bị chiếu hết (Rank ${stage.tier.name} được bảo hộ không trừ điểm).`;
        statsEl.textContent = `Tổng nước đi: ${this.engine.moveListSAN.length} • Điểm Rank: ${this.save.rankScore.toLocaleString()}`;

        const streakBtnHtml =
          this.streakBeforeDefeat > 0
            ? `<button id="btn-ad-streak" class="hud-btn secondary">📺 Giữ Lại Chuỗi Thắng 🔥${this.streakBeforeDefeat} (AD)</button>`
            : '';

        actionsEl.innerHTML = `
          <button id="btn-ad-revive" class="hud-btn ad-btn">📺 Hồi Sinh Lùi 2 Nước Cứu Ván (AD)</button>
          ${streakBtnHtml}
          <button id="btn-rematch" class="hud-btn">🔄 Đấu Lại Vòng ${stage.level}</button>
          <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
        `;

        document.getElementById('btn-ad-revive')!.addEventListener('click', async () => {
          const ok = await this.sdk.showRewardedAd(
            'revive_rewind',
            '🛡️ Hồi Sinh • Lùi 2 nước cờ cuối cùng!'
          );
          if (!ok) return;
          // Restore penalty & streak since player revived the match!
          if (penalty > 0) this.save.rankScore += penalty;
          this.save.winStreak = this.streakBeforeDefeat;
          await this.sdk.writeSave(this.save);
          this.resultModal.classList.remove('open');
          this.performUndoSteps(2);
          this.refreshHUD('🛡️ Đã Hồi Sinh! Phản công ngay!', false);
        });

        document.getElementById('btn-ad-streak')?.addEventListener('click', async () => {
          if (this.protectedCurrentStreak) return;
          const ok = await this.sdk.showRewardedAd(
            'protect_streak',
            `🔥 Khôi phục chuỗi thắng ${this.streakBeforeDefeat} ván!`
          );
          if (!ok) return;
          this.protectedCurrentStreak = true;
          this.save.winStreak = this.streakBeforeDefeat;
          await this.sdk.writeSave(this.save);
          const btn = document.getElementById('btn-ad-streak') as HTMLButtonElement;
          btn.disabled = true;
          btn.textContent = `✅ Đã Bảo Vệ Chuỗi 🔥${this.streakBeforeDefeat}`;
        });

        document.getElementById('btn-rematch')!.addEventListener('click', async () => {
          this.resultModal.classList.remove('open');
          await this.sdk.showInterstitialIfEligible();
          this.startMatch();
        });
      } else {
        trophyEl.textContent = '🤝';
        titleEl.textContent = 'HÒA CỜ!';
        descEl.textContent = 'Hai bên bất phân thắng bại. Chuỗi thắng & điểm Rank được giữ nguyên!';
        statsEl.textContent = `Tổng nước đi: ${this.engine.moveListSAN.length}`;
        actionsEl.innerHTML = `
          <button id="btn-rematch" class="hud-btn">⚔️ Đấu Lại Vòng ${stage.level}</button>
          <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
        `;
        document.getElementById('btn-rematch')!.addEventListener('click', () => {
          this.resultModal.classList.remove('open');
          this.startMatch();
        });
      }
    } else {
      // Quick Play AI / 2-Player PvP result
      const whiteWon = outcome === 'win';
      const wEmp = EMPIRES[this.whiteEmpire];
      const bEmp = EMPIRES[this.blackEmpire];
      trophyEl.textContent = outcome === 'draw' ? '🤝' : this.gameMode === 'ai' && !whiteWon ? '💀' : '🏆';
      titleEl.textContent =
        outcome === 'draw'
          ? 'HÒA CỜ!'
          : this.gameMode === 'ai'
            ? whiteWon
              ? 'CHIẾN THẮNG!'
              : 'THẤT BẠI!'
            : `${whiteWon ? 'PHE TRẮNG' : 'PHE ĐEN'} THẮNG!`;
      descEl.textContent =
        outcome === 'draw'
          ? 'Hết nước đi hợp lệ (Stalemate).'
          : `${whiteWon ? wEmp.flag + ' ' + wEmp.name : bEmp.flag + ' ' + bEmp.name} đã chiếu hết đối thủ!`;
      statsEl.textContent = `Tổng số nước đi: ${this.engine.moveListSAN.length}`;

      const reviveBtn =
        this.gameMode === 'ai' && outcome === 'lose'
          ? `<button id="btn-ad-revive-quick" class="hud-btn ad-btn">📺 Hồi Sinh Lùi 2 Nước (AD)</button>`
          : '';
      actionsEl.innerHTML = `
        ${reviveBtn}
        <button id="btn-rematch" class="hud-btn">⚔️ Tái Đấu Ngay</button>
        <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
      `;
      document.getElementById('btn-ad-revive-quick')?.addEventListener('click', async () => {
        const ok = await this.sdk.showRewardedAd('revive_rewind', '🛡️ Hồi Sinh Lùi 2 Nước!');
        if (!ok) return;
        this.resultModal.classList.remove('open');
        this.performUndoSteps(2);
      });
      document.getElementById('btn-rematch')!.addEventListener('click', () => {
        this.resultModal.classList.remove('open');
        this.startMatch();
      });
    }

    document.getElementById('btn-result-lobby')?.addEventListener('click', () => {
      this.resultModal.classList.remove('open');
      this.enterLobby();
    });

    this.resultModal.classList.add('open');
  }

  private renderScoreBreakdown(el: HTMLElement, b: ScoreBreakdown, doubled: boolean): void {
    const finalPts = doubled ? b.total * 2 : b.total;
    el.innerHTML = `
      <div class="sb-row"><span>Điểm qua vòng cơ bản</span><span>+${b.baseScore}</span></div>
      ${b.bossBonus > 0 ? `<div class="sb-row"><span>👹 Thưởng hạ Boss (x1.5)</span><span>+${b.bossBonus}</span></div>` : ''}
      ${b.speedBonus > 0 ? `<div class="sb-row"><span>⚡ Thưởng thắng nhanh</span><span>+${b.speedBonus}</span></div>` : ''}
      <div class="sb-row"><span>🛡️ Thưởng quân sống sót</span><span>+${b.armyBonus}</span></div>
      ${b.noUndoBonus > 0 ? `<div class="sb-row"><span>🎖️ Thưởng không đi lại</span><span>+${b.noUndoBonus}</span></div>` : ''}
      <div class="sb-row"><span>🔥 Hệ số chuỗi thắng</span><span>x${b.streakMult.toFixed(1)}</span></div>
      <div class="sb-row total"><span>TỔNG ĐIỂM VÒNG ${doubled ? '(ĐÃ x2 AD)' : ''}</span><span>+${finalPts.toLocaleString()}</span></div>
    `;
  }

  private async triggerAITurn(): Promise<void> {
    this.isBusy = true;
    this.refreshHUD('🤖 AI đang tính...', false);

    await new Promise((resolve) => setTimeout(resolve, 260));
    if (this.screen !== 'playing') {
      this.isBusy = false;
      return;
    }

    const depth = this.activeRankedStage ? this.activeRankedStage.tier.aiDepth : this.manualAiDepth;
    const blunder = this.activeRankedStage ? this.activeRankedStage.tier.blunderChance : 0;

    const bestMove = this.engine.getBestAIMove(depth, 'b', blunder);
    this.isBusy = false;
    if (bestMove && !this.isGameOver && this.screen === 'playing') {
      await this.executeMove(bestMove, 'q');
    }
  }

  private updateCheckHalo(): void {
    if (this.engine.isInCheck(this.engine.turn)) {
      const kCoord = this.engine.findKing(this.engine.turn);
      this.sceneCtrl.setCheckSquare(kCoord);
    } else {
      this.sceneCtrl.setCheckSquare(null);
    }
  }

  private refreshHUD(statusText: string, isDanger: boolean): void {
    const isWhite = this.engine.turn === 'w';
    this.chipWhite.classList.toggle('active', isWhite);
    this.chipBlack.classList.toggle('active', !isWhite);

    this.statusPill.textContent = statusText;
    this.statusPill.classList.toggle('danger', isDanger);

    const list = this.engine.moveListSAN;
    this.logCount.textContent = String(list.length);

    if (list.length === 0) {
      this.moveLog.innerHTML = '<div class="move-empty">Chưa có nước đi nào.</div>';
    } else {
      let html = '';
      for (let i = 0; i < list.length; i += 2) {
        const num = Math.floor(i / 2) + 1;
        const wMove = list[i] ?? '';
        const bMove = list[i + 1] ?? '';
        html += `<div class="move-row"><span class="move-num">${num}.</span><span>${wMove}</span><span>${bMove}</span></div>`;
      }
      this.moveLog.innerHTML = html;
      this.moveLog.scrollTop = this.moveLog.scrollHeight;
    }
  }

  private updateTooltip(data: PieceUserData | null, clientX: number, clientY: number): void {
    if (!data || this.screen !== 'playing') {
      this.tooltip.style.display = 'none';
      return;
    }
    const emp = EMPIRES[data.empireKey];
    const meta = emp.units[data.type];
    const side = data.color === 'w' ? 'Phe Trắng' : 'Phe Đen';

    this.tooltip.querySelector('.tt-name')!.textContent = meta.name;
    this.tooltip.querySelector('.tt-role')!.textContent = meta.role;
    this.tooltip.querySelector('.tt-empire')!.textContent = `${emp.flag} ${emp.name} (${side})`;

    this.tooltip.style.display = 'block';
    const left = Math.min(window.innerWidth - 220, clientX + 16);
    const top = Math.min(window.innerHeight - 95, clientY + 14);
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
  }
}

new ChibiChessApp();
