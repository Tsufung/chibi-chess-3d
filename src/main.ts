import './styles.css';
import { EMPIRES, EMPIRE_LIST, EmpireKey, PieceType } from './data/empires';
import { ChessEngine, ChessMove, MoveResult, SquareCoord } from './engine/chessEngine';
import { SoundEngine } from './audio/soundEngine';
import { CameraPreset, ChessSceneController } from './scene/sceneController';
import { PieceUserData } from './scene/chibiBuilder';

type GameMode = 'ai' | 'pvp';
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
  private sceneCtrl: ChessSceneController;

  private screen: AppScreen = 'lobby';
  private whiteEmpire: EmpireKey = 'japan';
  private blackEmpire: EmpireKey = 'england';
  private gameMode: GameMode = 'ai';
  private aiDepth = 2;
  private autoRotate = false;
  private camCycleIdx = 0;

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
  private selWhite!: HTMLSelectElement;
  private selBlack!: HTMLSelectElement;
  private diffSection!: HTMLElement;
  private btnLobbySound!: HTMLButtonElement;

  // In-game HUD controls
  private chipWhite!: HTMLElement;
  private chipBlack!: HTMLElement;
  private chipWhiteLabel!: HTMLElement;
  private chipBlackLabel!: HTMLElement;
  private statusPill!: HTMLElement;
  private moveLog!: HTMLElement;
  private logCount!: HTMLElement;
  private historyDrawer!: HTMLElement;
  private btnHudSound!: HTMLButtonElement;
  private btnCamCycle!: HTMLButtonElement;
  private btnAutoRotate!: HTMLButtonElement;

  constructor() {
    this.mountUI();

    const container = document.getElementById('canvas-container')!;
    this.sceneCtrl = new ChessSceneController(container, this.sound, {
      onClickSquare: (r, c) => void this.handleSquareClick(r, c),
      onHoverPiece: (data, x, y) => this.updateTooltip(data, x, y),
    });

    // Render live orbiting 3D chessboard behind the Lobby!
    this.engine.reset();
    this.sceneCtrl.syncBoard(this.engine.board, this.whiteEmpire, this.blackEmpire);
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
          <div class="lobby-badge">3D CHIBI STRATEGY</div>
          <h1 class="lobby-title">⚔️ CỜ VUA CHIBI 3D</h1>
          <div class="lobby-subtitle">Đại Chiến 5 Đế Chế Lịch Sử • Tuyệt Chiêu Riêng Từng Quân</div>
        </div>

        <div class="lobby-card">
          <div class="section-label">1. Chọn Chế Độ Chơi</div>
          <div class="mode-grid">
            <button class="mode-card active" data-mode="ai">
              <span class="mode-icon">🤖</span>
              <span class="mode-name">Đấu Với Máy</span>
              <span class="mode-desc">Chinh phục AI chiến thuật</span>
            </button>
            <button class="mode-card" data-mode="pvp">
              <span class="mode-icon">👥</span>
              <span class="mode-name">2 Người Chơi</span>
              <span class="mode-desc">Đối kháng trực tiếp</span>
            </button>
          </div>

          <div id="diff-section">
            <div class="section-label">2. Cấp Độ AI</div>
            <div class="diff-pills">
              <button class="diff-pill" data-depth="1">🛡️ Tân Binh</button>
              <button class="diff-pill active" data-depth="2">⚔️ Tướng Quân</button>
              <button class="diff-pill" data-depth="3">👑 Đại Đế</button>
            </div>
          </div>

          <div class="section-label">3. Chọn Đế Chế Xuất Quân</div>
          <div class="versus-row">
            <div class="side-box">
              <label for="sel-white">⚪ Phe Trắng (Đi Trước)</label>
              <select id="sel-white" class="hud-select">${this.empireOptionsHTML(this.whiteEmpire)}</select>
            </div>
            <div class="vs-badge">VS</div>
            <div class="side-box">
              <label for="sel-black">⚫ Phe Đen</label>
              <select id="sel-black" class="hud-select">${this.empireOptionsHTML(this.blackEmpire)}</select>
            </div>
          </div>

          <button id="btn-start-match" class="play-cta">⚔️ KHAI CHIẾN</button>

          <div class="lobby-footer">
            <button id="btn-random-empires" class="util-btn">🎲 Đế Chế Ngẫu Nhiên</button>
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
          <div id="chip-white" class="player-chip active">
            <span class="chip-dot"></span>
            <span id="chip-white-label" class="chip-name">🇯🇵 Nhật Bản</span>
          </div>
          <div id="status-pill" class="match-status-pill">Lượt Phe Trắng</div>
          <div id="chip-black" class="player-chip">
            <span class="chip-dot black"></span>
            <span id="chip-black-label" class="chip-name">🇬🇧 Anh Quốc</span>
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
          <button id="btn-undo" class="action-btn">↩️ Đi Lại</button>
          <button id="btn-cam-cycle" class="action-btn">🎥 Góc Trắng</button>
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
          <div class="modal-desc">Bạn muốn tiếp tục chiến đấu hay quay về sảnh đổi chế độ chơi?</div>
          <div class="modal-stack">
            <button id="btn-resume" class="hud-btn">▶️ Tiếp Tục Trận Đấu</button>
            <button id="btn-restart-match" class="hud-btn secondary">🔄 Đấu Lại Ván Này</button>
            <button id="btn-back-lobby" class="hud-btn secondary">🏠 Về Sảnh Chọn Chế Độ</button>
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
          <div id="result-desc" class="modal-desc">Phe Trắng đã chiếu hết đối thủ!</div>
          <div id="result-stats" class="result-stats">Tổng số nước đi: 0</div>
          <div class="modal-stack">
            <button id="btn-rematch" class="hud-btn">⚔️ Tái Đấu Ngay</button>
            <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
          </div>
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

    this.selWhite = document.getElementById('sel-white') as HTMLSelectElement;
    this.selBlack = document.getElementById('sel-black') as HTMLSelectElement;
    this.diffSection = document.getElementById('diff-section')!;
    this.btnLobbySound = document.getElementById('btn-lobby-sound') as HTMLButtonElement;

    this.chipWhite = document.getElementById('chip-white')!;
    this.chipBlack = document.getElementById('chip-black')!;
    this.chipWhiteLabel = document.getElementById('chip-white-label')!;
    this.chipBlackLabel = document.getElementById('chip-black-label')!;
    this.statusPill = document.getElementById('status-pill')!;
    this.moveLog = document.getElementById('move-log')!;
    this.logCount = document.getElementById('log-count')!;
    this.historyDrawer = document.getElementById('history-drawer')!;
    this.btnHudSound = document.getElementById('btn-hud-sound') as HTMLButtonElement;
    this.btnCamCycle = document.getElementById('btn-cam-cycle') as HTMLButtonElement;
    this.btnAutoRotate = document.getElementById('btn-auto-rotate') as HTMLButtonElement;

    this.bindUIEvents();
  }

  private bindUIEvents(): void {
    // Mode card toggle in Lobby
    this.lobbyScreen.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playSelect();
        this.gameMode = btn.dataset.mode as GameMode;
        this.lobbyScreen.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.diffSection.classList.toggle('hidden', this.gameMode !== 'ai');
      });
    });

    // AI difficulty pills
    this.lobbyScreen.querySelectorAll<HTMLButtonElement>('[data-depth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playSelect();
        this.aiDepth = Number(btn.dataset.depth) || 2;
        this.lobbyScreen.querySelectorAll('[data-depth]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Live 3D Empire preview right behind the Lobby!
    const syncLobbyPreview = (): void => {
      this.whiteEmpire = this.selWhite.value as EmpireKey;
      this.blackEmpire = this.selBlack.value as EmpireKey;
      this.sceneCtrl.syncBoard(this.engine.board, this.whiteEmpire, this.blackEmpire);
    };
    this.selWhite.addEventListener('change', syncLobbyPreview);
    this.selBlack.addEventListener('change', syncLobbyPreview);

    // Random empires button
    document.getElementById('btn-random-empires')!.addEventListener('click', () => {
      this.sound.playSelect();
      const keys = EMPIRE_LIST.map((e) => e.key);
      const wIdx = Math.floor(Math.random() * keys.length);
      let bIdx = Math.floor(Math.random() * keys.length);
      if (bIdx === wIdx) bIdx = (wIdx + 1) % keys.length;
      this.selWhite.value = keys[wIdx];
      this.selBlack.value = keys[bIdx];
      syncLobbyPreview();
    });

    // Start Match CTA
    document.getElementById('btn-start-match')!.addEventListener('click', () => {
      this.sound.playSelect();
      this.startMatch();
    });

    // Sound toggle synced between Lobby & HUD
    const toggleSound = (): void => {
      this.sound.enabled = !this.sound.enabled;
      this.btnLobbySound.textContent = this.sound.enabled ? '🔊 Âm: Bật' : '🔇 Âm: Tắt';
      this.btnHudSound.textContent = this.sound.enabled ? '🔊' : '🔇';
    };
    this.btnLobbySound.addEventListener('click', toggleSound);
    this.btnHudSound.addEventListener('click', toggleSound);

    // Studio modal (ONLY from Lobby!)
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

    // In-Game Pause Menu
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

    // Escape key toggles Pause menu during active match
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.screen === 'playing' && !this.isGameOver) {
        this.pauseModal.classList.toggle('open');
      }
    });

    // Collapsible Move History Drawer
    document.getElementById('btn-toggle-log')!.addEventListener('click', () => {
      this.historyDrawer.classList.toggle('hidden');
    });

    // Undo button
    document.getElementById('btn-undo')!.addEventListener('click', () => {
      if (this.isBusy) return;
      this.handleUndo();
    });

    // Smart single Camera Cycle button
    this.btnCamCycle.addEventListener('click', () => {
      this.camCycleIdx = (this.camCycleIdx + 1) % CAMERA_CYCLE.length;
      const item = CAMERA_CYCLE[this.camCycleIdx];
      this.btnCamCycle.textContent = item.label;
      this.sceneCtrl.setCameraView(item.preset);
    });

    // Auto-Rotate toggle (PvP only)
    this.btnAutoRotate.addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      this.btnAutoRotate.classList.toggle('active-toggle', this.autoRotate);
      this.btnAutoRotate.textContent = this.autoRotate ? '🔄 Xoay Tự Động: Bật' : '🔄 Xoay Tự Động';
    });

    // Promotion modal
    this.promoModal.querySelectorAll<HTMLButtonElement>('[data-promo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.promo as PieceType;
        const move = this.pendingPromoMove;
        this.pendingPromoMove = null;
        this.promoModal.classList.remove('open');
        if (move) void this.executeMove(move, choice);
      });
    });

    // Match Result Modal
    document.getElementById('btn-rematch')!.addEventListener('click', () => {
      this.resultModal.classList.remove('open');
      this.startMatch();
    });
    document.getElementById('btn-result-lobby')!.addEventListener('click', () => {
      this.resultModal.classList.remove('open');
      this.enterLobby();
    });
  }

  private enterLobby(): void {
    this.screen = 'lobby';
    this.isGameOver = false;
    this.isBusy = false;
    this.pendingPromoMove = null;
    this.engine.reset();
    this.sceneCtrl.syncBoard(this.engine.board, this.whiteEmpire, this.blackEmpire);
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
    this.camCycleIdx = 0;
    this.btnCamCycle.textContent = CAMERA_CYCLE[0].label;

    // Show Auto-Rotate ONLY in 2-Player PvP mode
    this.btnAutoRotate.classList.toggle('hidden', this.gameMode !== 'pvp');

    // Hide Lobby & unnecessary setup UI, reveal clean In-Game HUD!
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
    this.refreshHUD('Lượt Phe Trắng', false);
  }

  private handleUndo(): void {
    if (this.engine.historyLength === 0) return;
    this.engine.undo();
    if (this.gameMode === 'ai' && this.engine.turn === 'b' && this.engine.historyLength > 0) {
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

  private async handleSquareClick(r: number, c: number): Promise<void> {
    if (this.screen !== 'playing' || this.isBusy || this.isGameOver || this.pendingPromoMove) return;
    if (this.gameMode === 'ai' && this.engine.turn === 'b') return;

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

    const result: MoveResult = this.engine.makeMove(move, promoChoice);

    await this.sceneCtrl.animateMoveAndCombat(
      move,
      result.piece,
      result.captured,
      promoChoice,
      this.whiteEmpire,
      this.blackEmpire
    );

    // Guard in case player went back to lobby mid-animation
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
      const winnerEmp = whiteWon ? EMPIRES[this.whiteEmpire] : EMPIRES[this.blackEmpire];
      this.refreshHUD('🏆 CHIẾU HẾT!', true);
      this.showMatchResult(
        this.gameMode === 'ai' && !whiteWon ? '💀' : '🏆',
        this.gameMode === 'ai' ? (whiteWon ? 'CHIẾN THẮNG!' : 'THẤT BẠI!') : `${whiteWon ? 'PHE TRẮNG' : 'PHE ĐEN'} THẮNG!`,
        `${winnerEmp.flag} ${winnerEmp.name} đã khuất phục đối thủ bằng đòn chiếu hết!`
      );
      this.isBusy = false;
      return;
    }

    if (result.isStalemate) {
      this.isGameOver = true;
      this.refreshHUD('🤝 HÒA CỜ!', false);
      this.showMatchResult('🤝', 'HÒA CỜ!', 'Cả hai đế chế bất phân thắng bại (hết nước đi hợp lệ).');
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

    if (this.gameMode === 'ai' && this.engine.turn === 'b' && !this.isGameOver) {
      void this.triggerAITurn();
    }
  }

  private showMatchResult(icon: string, title: string, desc: string): void {
    document.getElementById('result-trophy')!.textContent = icon;
    document.getElementById('result-title')!.textContent = title;
    document.getElementById('result-desc')!.textContent = desc;
    document.getElementById('result-stats')!.textContent = `Tổng số nước đi: ${this.engine.moveListSAN.length}`;
    this.resultModal.classList.add('open');
  }

  private async triggerAITurn(): Promise<void> {
    this.isBusy = true;
    this.refreshHUD('🤖 AI đang tính...', false);

    await new Promise((resolve) => setTimeout(resolve, 260));
    if (this.screen !== 'playing') {
      this.isBusy = false;
      return;
    }

    const bestMove = this.engine.getBestAIMove(this.aiDepth);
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
