import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  ABILITIES,
  BOARD_X,
  BOARD_Y,
  COLS,
  ENEMIES,
  EVOLVED,
  EVOLVED_FOR,
  FUSION_COST,
  GAME_H,
  GAME_W,
  GLACIAL_DURATION,
  GLACIAL_SLOW,
  INTERMISSION,
  MAX_LIVES,
  METEOR_RADIUS,
  MUTANTS,
  OVERCHARGE_DURATION,
  OVERCHARGE_RATE_MUL,
  PANEL_X,
  ROWS,
  START_GOLD,
  SELL_RATIO,
  TILE,
  TOTAL_WAVES,
  TOWERS,
  buildWaveQueue,
  computePathTiles,
  endlessWaveScore,
  hpScale,
  isEvolved,
  kindDef,
  meteorDamage,
  pathPoints,
  speedScale,
  stackBonusMul,
  tileCenter,
  waveBonus,
  waveMutantIntel,
  type SpawnItem,
} from '../balance';
import { loadRecords, markEvolutionDiscovered, recordRunEnd } from '../records';
import { loadTheme } from '../theme';
import { LAYOUT_EVENT, currentLayout, setLayoutMode } from '../layout';
import {
  HUD_CMD_EVENT,
  HUD_NEED_STATE_EVENT,
  HUD_STATE_EVENT,
  type AbilityKey,
  type EnemyType,
  type EvolvedType,
  type GameMode,
  type HudCommand,
  type HudState,
  type MutantIntel,
  type MutantKind,
  type Phase,
  type Records,
  type SelectedTowerInfo,
  type TowerKind,
  type TowerLevelStats,
  type TowerType,
} from '../types';

interface Enemy {
  id: number;
  type: EnemyType;
  /** mutation kind, or null for a base enemy */
  mutant: MutantKind | null;
  /** splitter generation: 0 = spawned from the queue, 1 = split child (children never split) */
  gen: number;
  hp: number;
  maxHp: number;
  armor: number;
  speed: number;
  gold: number;
  score: number;
  livesCost: number;
  flying: boolean;
  radius: number;
  color: number;
  scale: number;
  x: number;
  y: number;
  wp: number;
  dist: number;
  slowUntil: number;
  slowPct: number;
  flashUntil: number;
  bob: number;
  sprite: Phaser.GameObjects.Image;
  /** cat theme: texture key of the frame currently shown (idle animation) */
  frame: string;
  /** cat theme: per-enemy random seed desynchronizing the idle-animation timers */
  seed: number;
  shadow: Phaser.GameObjects.Image | null;
  /** floating badge marking the mutation (mutants only) */
  badge: Phaser.GameObjects.Image | null;
  /** colored glow ring under the sprite so the mutation tint reads on any base */
  aura: Phaser.GameObjects.Image | null;
  dead: boolean;
}

interface Tower {
  id: number;
  type: TowerKind;
  level: number;
  col: number;
  row: number;
  x: number;
  y: number;
  base: Phaser.GameObjects.Image;
  turret: Phaser.GameObjects.Image;
  pips: Phaser.GameObjects.Image[];
  cooldown: number;
  invested: number;
  kills: number;
  angle: number;
  /** glacial: seconds until the next full-freeze pulse */
  pulse: number;
  /** evolved forms only: colored glow under the turret */
  glow?: Phaser.GameObjects.Image;
}

interface Projectile {
  kind: TowerKind;
  x: number;
  y: number;
  speed: number;
  damage: number;
  splash: number;
  slow: number;
  slowDur: number;
  targetId: number;
  lastTx: number;
  lastTy: number;
  source: Tower | null;
  sprite: Phaser.GameObjects.Image;
  dead: boolean;
  /** storm bow: flying fixed-direction pierce shot */
  dirX?: number;
  dirY?: number;
  pierce?: number;
  traveled?: number;
  maxTravel?: number;
  hitIds?: number[];
}

/** One live wave in a (possibly stacked) wave run: its own spawn timeline.
 *  Stacking pushes additional tracks while a wave is still active. */
interface WaveTrack {
  wave: number;
  queue: SpawnItem[];
  /** seconds since this track started spawning */
  time: number;
}

const DEPTH = {
  board: 0,
  deco: 1,
  shadow: 5,
  tower: 15,
  enemy: 20,
  projectile: 25,
  fx: 30,
  bars: 40,
  overlay: 45,
  ghost: 46,
  text: 60,
  banner: 70,
} as const;

/** Cat-theme tail pieces for the wave-clear banner (kept short so the banner
 *  stays on one line); the classic theme shows the plain label. */
const CAT_CLEAR_LINES = ['purrfect!', 'fluff-tastic', 'hissterical', 'so fluffy'];

export class GameScene extends Phaser.Scene {
  private mode: GameMode = 'campaign';
  private gold = START_GOLD;
  private lives = MAX_LIVES;
  private wave = 0;
  private score = 0;
  /** persisted personal bests (loaded at run start, refreshed at run end) */
  private records: Records = { bestWave: 0, bestScore: 0, bestStack: 0, bestEvolutions: 0, discovered: [] };
  /** personal-best lines earned by the finished run (for the end screen) */
  private recordLines: string[] = [];
  /** evolved forms discovered so far (persisted; updated on first fusion) */
  private discovered = new Set<EvolvedType>();
  /** deepest wave stack reached this run (1 = never stacked) */
  private maxStack = 1;
  /** evolutions fused this run (feeds the "most evolutions" record) */
  private evolutionsThisRun = 0;
  /** fusion mode: the chosen maxed source tower, awaiting its partner */
  private fusionSource: Tower | null = null;
  /** meteor aiming mode + the current aim point in world coordinates */
  private aiming = false;
  private aimX = -1;
  private aimY = -1;
  /** id of the touch pointer that owns the pending place/cast confirmation.
   *  Touch has no hover, so a touch-down only previews and the matching
   *  touch-up confirms it (place / cast at the release point). Tracking the
   *  owning pointer id gives single-touch semantics: a stray second finger
   *  can neither place a tower nor steal the confirmation. */
  private touchConfirmId: number | null = null;
  /** per-ability cooldowns in seconds (tick with game time; frozen by pause) */
  private abilityCd: Record<AbilityKey, number> = { meteor: 0, glacial: 0, overcharge: 0 };
  /** seconds of Overcharge burst window remaining */
  private overchargeLeft = 0;
  private phase: Phase = 'build';
  private autoCountdown: number | null = null;
  private speed = 1;
  private muted = false;
  /** pause state: game time is fully frozen while true (P key / pause button / auto-pause) */
  private paused = false;
  /** this.time.now when the current pause began; the raw clock keeps running
   *  while the clock is scaled to 0, so timers keyed to it are shifted back */
  private pauseAt = 0;

  private placing: TowerType | null = null;
  private selectedTower: Tower | null = null;
  /** bestiary overlay open state (B key); the game keeps running while open */
  private bestiaryOpen = false;
  /** in-game help ("How to Play") overlay open state (HUD ? button) */
  private helpOpen = false;

  private enemies: Enemy[] = [];
  private towers: Tower[] = [];
  private projectiles: Projectile[] = [];
  private towerGrid = new Map<string, Tower>();
  private pathTiles = computePathTiles();
  private points = pathPoints();

  private tracks: WaveTrack[] = [];
  private nextId = 1;
  /** cat theme active for this run: drives idle animation, poof deaths and
   *  the cat event sounds (classic keeps the original look and audio set) */
  private catTheme = false;
  /** decorative napping cat shown on the path during the build phase */
  private napCat: Phaser.GameObjects.Image | null = null;
  private napZ: Phaser.Time.TimerEvent | null = null;
  private hudAccum = 0;
  private intelCache: { key: string; value: MutantIntel[] } | null = null;

  private barGfx!: Phaser.GameObjects.Graphics;
  private overlayGfx!: Phaser.GameObjects.Graphics;
  private backdropGfx!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  private hoverC = -1;
  private hoverR = -1;
  private tmpWorld = new Phaser.Math.Vector2();

  constructor() {
    super('Game');
  }

  init(data: { mode?: GameMode } | undefined): void {
    this.mode = data?.mode === 'endless' ? 'endless' : 'campaign';
    setLayoutMode(this.mode);
  }

  // ---- lifecycle -----------------------------------------------------------

  create(): void {
    this.gold = START_GOLD;
    this.lives = MAX_LIVES;
    this.wave = 0;
    this.score = 0;
    this.records = loadRecords();
    this.recordLines = [];
    this.discovered = new Set(this.records.discovered);
    this.maxStack = 1;
    this.evolutionsThisRun = 0;
    this.fusionSource = null;
    this.aiming = false;
    this.aimX = -1;
    this.aimY = -1;
    this.abilityCd = { meteor: 0, glacial: 0, overcharge: 0 };
    this.overchargeLeft = 0;
    this.phase = 'build';
    this.autoCountdown = null;
    this.speed = 1;
    this.placing = null;
    this.selectedTower = null;
    this.bestiaryOpen = false;
    this.helpOpen = false;
    this.paused = false;
    this.touchConfirmId = null;
    // a scene restart reuses this instance: clear the hover/preview state so
    // the fresh run never shows the previous run's stale tile highlight
    this.hoverC = -1;
    this.hoverR = -1;
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.towerGrid.clear();
    this.tracks = [];
    this.intelCache = null;
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;
    this.catTheme = loadTheme() === 'cat';
    this.napCat = null;
    this.napZ = null;

    this.drawBoard();
    this.backdropGfx = this.add.graphics().setDepth(DEPTH.deco);

    this.barGfx = this.add.graphics().setDepth(DEPTH.bars);
    this.overlayGfx = this.add.graphics().setDepth(DEPTH.overlay);
    this.ghost = this.add
      .image(0, 0, 'turret-arrow')
      .setAlpha(0.55)
      .setDepth(DEPTH.ghost)
      .setVisible(false);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.game.canvas.addEventListener('contextmenu', this.onContextMenu);

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ONE', () => this.setPlacing('arrow'));
      kb.on('keydown-TWO', () => this.setPlacing('cannon'));
      kb.on('keydown-THREE', () => this.setPlacing('frost'));
      kb.on('keydown-FOUR', () => this.setPlacing('sniper'));
      kb.on('keydown-ESC', () => {
        if (this.helpOpen) this.toggleHelp();
        else if (this.bestiaryOpen) this.toggleBestiary();
        else this.cancelAll();
      });
      kb.on('keydown-SPACE', (ev: KeyboardEvent) => {
        // Browsers fire keydown repeatedly while a key is held; one physical
        // press should stack exactly one wave, so ignore auto-repeat.
        if (ev.repeat) return;
        this.startWave();
      });
      kb.on('keydown-F', () => this.toggleSpeed());
      kb.on('keydown-M', () => this.toggleMute());
      kb.on('keydown-U', () => this.upgradeSelected());
      kb.on('keydown-S', () => this.sellSelected());
      // E mirrors the panel's Fuse button; a silent no-op unless the selected
      // tower is max level with a valid partner (see enterFusion).
      kb.on('keydown-E', () => this.enterFusion(true));
      // B closes the help overlay when it is open, otherwise toggles the bestiary
      kb.on('keydown-B', () => {
        if (this.helpOpen) this.toggleHelp();
        else this.toggleBestiary();
      });
      kb.on('keydown-P', () => this.togglePause());
    }

    this.game.events.on(HUD_CMD_EVENT, this.onCommand, this);
    this.game.events.on(HUD_NEED_STATE_EVENT, this.emitHud, this);
    this.game.events.on(LAYOUT_EVENT, this.applyLayout, this);

    // auto-pause safety net: a hidden tab or an unfocused window means the
    // player got pulled away (call, emergency, bathroom break) — freeze the
    // game. Resuming is always manual, never automatic.
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onWindowBlur);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(HUD_CMD_EVENT, this.onCommand, this);
      this.game.events.off(HUD_NEED_STATE_EVENT, this.emitHud, this);
      this.game.events.off(LAYOUT_EVENT, this.applyLayout, this);
      this.game.canvas.removeEventListener('contextmenu', this.onContextMenu);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      window.removeEventListener('blur', this.onWindowBlur);
    });

    this.applyLayout();

    // cat theme: a cat is already sprawled asleep on the path before the
    // first wave — it wakes (hides) the moment the wave starts
    if (this.catTheme) this.showNapCat();

    if (!this.scene.isActive('HUD')) this.scene.launch('HUD');
    this.emitHud();
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.autoPause();
  };

  private onWindowBlur = (): void => {
    this.autoPause();
  };

  // ---- board rendering -----------------------------------------------------

  private drawBoard(): void {
    const g = this.add.graphics().setDepth(DEPTH.board);

    // grass checker
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const even = (c + r) % 2 === 0;
        g.fillStyle(even ? 0x79a865 : 0x71a05e, 1);
        g.fillRect(BOARD_X + c * TILE, BOARD_Y + r * TILE, TILE, TILE);
      }
    }

    // path
    for (const key of this.pathTiles) {
      const [c, r] = key.split(',').map(Number);
      const x = BOARD_X + c * TILE;
      const y = BOARD_Y + r * TILE;
      g.fillStyle(0xb08968, 1);
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle(0xa67c52, 1);
      g.fillRect(x + 4, y + 4, TILE - 8, TILE - 8);
      // subtle pebbles (deterministic)
      const h = (c * 73856093) ^ (r * 19349663);
      g.fillStyle(0x8d6e63, 1);
      g.fillCircle(x + 12 + (Math.abs(h) % 30), y + 14 + (Math.abs(h >> 3) % 28), 2.5);
      g.fillCircle(x + 14 + (Math.abs(h >> 5) % 28), y + 30 + (Math.abs(h >> 7) % 16), 2);
    }

    // board border
    g.lineStyle(3, 0x3e5a3a, 1);
    g.strokeRect(BOARD_X - 2, BOARD_Y - 2, COLS * TILE + 4, ROWS * TILE + 4);

    // cat theme: light paw-print accents scattered across the grass
    if (loadTheme() === 'cat') {
      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
          const key = `${c},${r}`;
          if (this.pathTiles.has(key)) continue;
          // deterministic scatter + jitter, same hash family as the pebbles
          const h = (c * 73856093) ^ (r * 19349663);
          if (Math.abs(h) % 7 !== 0) continue;
          const x =
            BOARD_X + c * TILE + TILE / 2 + ((Math.abs(h >> 3) % 9) - 4);
          const y =
            BOARD_Y + r * TILE + TILE / 2 + ((Math.abs(h >> 5) % 9) - 4);
          g.fillStyle(0x5f8c50, 0.55);
          g.fillEllipse(x, y + 1.5, 7, 5.5);
          g.fillCircle(x - 3.2, y - 2.4, 1.5);
          g.fillCircle(x, y - 3.4, 1.5);
          g.fillCircle(x + 3.2, y - 2.4, 1.5);
        }
      }
    }

    // decorations: bushes and rocks on a few non-path tiles
    const decoSpots: Array<[number, number]> = [
      [1, 0], [5, 1], [9, 0], [14, 1], [0, 7], [6, 7], [10, 11], [14, 6], [1, 11], [8, 3], [13, 11], [5, 10],
    ];
    for (const [c, r] of decoSpots) {
      if (this.pathTiles.has(`${c},${r}`)) continue;
      const { x, y } = { x: BOARD_X + c * TILE + TILE / 2, y: BOARD_Y + r * TILE + TILE / 2 };
      const isRock = (c + r) % 3 === 0;
      if (isRock) {
        g.fillStyle(0x9e9e9e, 1);
        g.fillEllipse(x, y + 4, 20, 14);
        g.fillStyle(0xbdbdbd, 1);
        g.fillEllipse(x - 3, y + 1, 12, 8);
      } else {
        g.fillStyle(0x4e7a45, 1);
        g.fillCircle(x - 6, y + 2, 8);
        g.fillCircle(x + 6, y + 2, 8);
        g.fillCircle(x, y - 4, 9);
        g.fillStyle(0x5c8a50, 1);
        g.fillCircle(x - 2, y - 2, 5);
      }
    }

    // entry marker (green chevrons) and exit marker (red pad)
    const entry = this.points[0];
    g.fillStyle(0x2e7d32, 1);
    for (let i = 0; i < 2; i++) {
      const ex = BOARD_X + 6 + i * 14;
      g.fillTriangle(ex, entry.y - 10, ex, entry.y + 10, ex + 10, entry.y);
    }
    const exit = this.points[this.points.length - 1];
    const exX = BOARD_X + COLS * TILE - 20;
    g.fillStyle(0xc62828, 1);
    g.fillRoundedRect(exX - 14, exit.y - 14, 28, 28, 6);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(exX - 5, exit.y - 6, exX - 5, exit.y + 6, exX + 6, exit.y);

  }

  // ---- adaptive layout --------------------------------------------------------

  /**
   * Fit the board camera and backdrop to the active layout. Portrait zooms the
   * board into the area above the bottom panel; landscape/desktop keeps the
   * default full-view camera (identical to the original rendering).
   */
  private applyLayout(): void {
    const layout = currentLayout();
    const cam = this.cameras.main;
    if (layout.mode === 'portrait') {
      cam.setZoom(layout.zoom);
      cam.centerOn(layout.focusX, layout.focusY);
      this.backdropGfx.clear();
    } else {
      cam.setZoom(1);
      cam.centerOn(GAME_W / 2, GAME_H / 2);
      this.drawBackdrop();
    }
  }

  private drawBackdrop(): void {
    const bg = this.backdropGfx;
    bg.clear();
    if (currentLayout().mode === 'portrait') return; // camera clear color covers it
    // panel-side backdrop so the area right of the board is not empty
    bg.fillStyle(0x0e1526, 1);
    bg.fillRect(BOARD_X + COLS * TILE + 2, 0, GAME_W - (BOARD_X + COLS * TILE + 2), GAME_H);
    bg.fillStyle(0x0b1020, 1);
    bg.fillRect(0, 0, BOARD_X, GAME_H);
    bg.fillRect(0, 0, GAME_W, BOARD_Y);
    bg.fillRect(0, BOARD_Y + ROWS * TILE + 2, GAME_W, GAME_H - (BOARD_Y + ROWS * TILE + 2));
  }

  /** Scale factor for in-world text so floaters/banners stay legible when the
   *  portrait camera zooms the board down (always 1 in landscape). */
  private uiScale(): number {
    const layout = currentLayout();
    return layout.mode === 'portrait' ? layout.uiK : 1;
  }

  private worldPoint(pointer: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    return this.cameras.main.getWorldPoint(pointer.x, pointer.y, this.tmpWorld);
  }

  // ---- input ---------------------------------------------------------------

  private tileAt(px: number, py: number): { c: number; r: number } | null {
    const c = Math.floor((px - BOARD_X) / TILE);
    const r = Math.floor((py - BOARD_Y) / TILE);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    return { c, r };
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    sfx.unlock();
    if (this.paused) return;
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (pointer.rightButtonDown()) {
      this.cancelAll();
      return;
    }
    const wp = this.worldPoint(pointer);
    if (wp.x >= PANEL_X || wp.y < BOARD_Y || wp.y > BOARD_Y + ROWS * TILE) return;
    const tile = this.tileAt(wp.x, wp.y);
    if (!tile) return;
    const key = `${tile.c},${tile.r}`;
    const existing = this.towerGrid.get(key);

    // meteor aiming: the next board tap is the impact point
    if (this.aiming) {
      if (pointer.wasTouch) {
        // touch: preview the impact area under the finger now, cast on lift
        if (this.touchConfirmId === null) this.touchConfirmId = pointer.id;
        this.aimX = wp.x;
        this.aimY = wp.y;
        this.refreshOverlay();
        return;
      }
      this.castMeteor(wp.x, wp.y);
      return;
    }

    // fusion mode: tapping a valid partner fuses; anything else cancels
    if (this.fusionSource) {
      const src = this.fusionSource;
      const maxLevel = TOWERS[src.type as TowerType].levels.length;
      if (
        existing &&
        existing.id !== src.id &&
        existing.type === src.type &&
        existing.level >= maxLevel
      ) {
        this.tryFuse(existing);
      } else {
        this.fusionSource = null;
        this.deselect();
        this.refreshOverlay();
        this.emitHud();
      }
      return;
    }

    if (this.placing) {
      if (existing) {
        this.selectTower(existing);
        return;
      }
      if (pointer.wasTouch) {
        // touch: preview the tile under the finger now, place on lift. The
        // preview can be dragged to another tile first, and releasing off the
        // board cancels the placement (see onPointerUp).
        if (this.touchConfirmId === null) this.touchConfirmId = pointer.id;
        this.hoverC = tile.c;
        this.hoverR = tile.r;
        this.refreshOverlay();
        this.updateGhost();
        return;
      }
      this.tryPlace(tile.c, tile.r);
      return;
    }
    if (existing) {
      this.selectTower(existing);
    } else {
      this.deselect();
    }
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.paused) return;
    // a drag that started on a HUD card never fires pointerdown in this
    // scene, so adopt the first touch pointer that reaches the board as the
    // one that will confirm the placement on lift
    if (pointer.wasTouch && this.touchConfirmId === null) {
      this.touchConfirmId = pointer.id;
    }
    const wp = this.worldPoint(pointer);
    // meteor aiming: the impact indicator follows the pointer continuously
    if (this.aiming) {
      this.aimX = wp.x;
      this.aimY = wp.y;
      this.refreshOverlay();
    }
    const tile = this.tileAt(wp.x, wp.y);
    const c = tile ? tile.c : -1;
    const r = tile ? tile.r : -1;
    if (c !== this.hoverC || r !== this.hoverR) {
      this.hoverC = c;
      this.hoverR = r;
      this.refreshOverlay();
    }
    this.updateGhost();
  }

  /** Touch confirmation: the place/cast previewed under the finger on
   *  touch-down commits on lift, at the tile the finger actually released
   *  over. Dragging the preview to another tile moves the placement; lifting
   *  off the board cancels it (placement/aiming mode stays armed). Mouse
   *  pointers keep their instant pointer-down behavior untouched. */
  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!pointer.wasTouch) return;
    // only the pointer that owns the pending confirmation may commit it
    if (this.touchConfirmId !== null && pointer.id !== this.touchConfirmId) return;
    this.touchConfirmId = null;
    if (this.paused) return;
    if (this.phase === 'won' || this.phase === 'lost') return;

    const wp = this.worldPoint(pointer);
    const inside = wp.x < PANEL_X && wp.y >= BOARD_Y && wp.y <= BOARD_Y + ROWS * TILE;

    if (this.aiming) {
      // release on the board: cast; off the board: keep aiming armed
      if (inside) this.castMeteor(wp.x, wp.y);
    } else if (this.placing && inside) {
      const tile = this.tileAt(wp.x, wp.y);
      if (tile) this.tryPlace(tile.c, tile.r);
    }

    // touch has no hover: never leave a stale ghost or tile highlight behind
    // after the finger lifts
    if (this.hoverC !== -1 || this.hoverR !== -1) {
      this.hoverC = -1;
      this.hoverR = -1;
      this.refreshOverlay();
    }
    this.updateGhost();
  }

  private onCommand(cmd: HudCommand): void {
    switch (cmd.cmd) {
      case 'selectType':
        sfx.unlock();
        this.setPlacing(cmd.tower);
        break;
      case 'upgrade':
        this.upgradeSelected();
        break;
      case 'sell':
        this.sellSelected();
        break;
      case 'fuse':
        this.enterFusion();
        break;
      case 'ability':
        sfx.unlock();
        this.useAbility(cmd.ability);
        break;
      case 'deselect':
        this.cancelAll();
        break;
      case 'startWave':
        sfx.unlock();
        this.startWave();
        break;
      case 'toggleSpeed':
        this.toggleSpeed();
        break;
      case 'toggleMute':
        this.toggleMute();
        break;
      case 'toggleBestiary':
        this.toggleBestiary();
        break;
      case 'toggleHelp':
        this.toggleHelp();
        break;
      case 'togglePause':
        this.togglePause();
        break;
      case 'restart':
        // keep the HUD scene alive across the restart; the fresh Game scene
        // re-emits full state, and stopping/restarting it here races with
        // Game.create's isActive check and leaves the HUD dead.
        this.scene.start('Game', { mode: this.mode });
        break;
      case 'menu':
        this.scene.stop('HUD');
        this.scene.start('Menu');
        break;
    }
  }

  // ---- placement / selection ------------------------------------------------

  private setPlacing(type: TowerType | null): void {
    if (this.paused) return;
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.fusionSource = null;
    this.aiming = false;
    this.deselect();
    this.placing = this.placing === type ? null : type;
    if (this.placing) {
      this.ghost.setTexture(`turret-${this.placing}`);
    }
    this.ghost.setVisible(false);
    this.refreshOverlay();
    this.updateGhost();
    this.emitHud();
  }

  private cancelAll(): void {
    this.placing = null;
    this.ghost.setVisible(false);
    this.fusionSource = null;
    this.aiming = false;
    this.deselect();
    this.refreshOverlay();
    this.emitHud();
  }

  private tryPlace(c: number, r: number): void {
    if (!this.placing) return;
    const def = TOWERS[this.placing];
    const cost = def.levels[0].cost;
    const key = `${c},${r}`;
    const center = {
      x: BOARD_X + c * TILE + TILE / 2,
      y: BOARD_Y + r * TILE + TILE / 2,
    };

    if (this.pathTiles.has(key) || this.towerGrid.has(key)) {
      sfx.deny();
      this.floatText(center.x, center.y - 10, 'Blocked!', '#ef5350');
      return;
    }
    if (this.gold < cost) {
      sfx.deny();
      this.floatText(center.x, center.y - 10, 'Need gold', '#ef5350');
      return;
    }

    this.gold -= cost;
    const base = this.add.image(center.x, center.y, 'tower-base').setDepth(DEPTH.tower);
    const turret = this.add
      .image(center.x, center.y, `turret-${this.placing}`)
      .setDepth(DEPTH.tower + 1);
    this.tweens.add({
      targets: [base, turret],
      scale: { from: 0.4, to: 1 },
      duration: 180,
      ease: 'Back.Out',
    });

    const tower: Tower = {
      id: this.nextId++,
      type: this.placing,
      level: 1,
      col: c,
      row: r,
      x: center.x,
      y: center.y,
      base,
      turret,
      pips: [],
      cooldown: 0,
      invested: cost,
      kills: 0,
      angle: -Math.PI / 2,
      pulse: 0,
    };
    this.updatePips(tower);
    this.towers.push(tower);
    this.towerGrid.set(key, tower);

    sfx.place();
    this.burst(center.x, center.y + 8, 0xd7ccc8, 10, 70);

    // stay in placing mode if we can still afford it, otherwise drop it
    if (this.gold < cost) this.placing = null;
    this.refreshOverlay();
    this.updateGhost();
    this.emitHud();
  }

  private selectTower(t: Tower): void {
    this.placing = null;
    this.ghost.setVisible(false);
    this.selectedTower = t;
    this.refreshOverlay();
    this.emitHud();
  }

  private deselect(): void {
    if (!this.selectedTower) return;
    this.selectedTower = null;
    this.refreshOverlay();
  }

  private selectedInfo(): SelectedTowerInfo | null {
    const t = this.selectedTower;
    if (!t) return null;
    const def = kindDef(t.type);
    const stats = def.levels[Math.min(t.level, def.levels.length) - 1];
    const evolved = isEvolved(t.type);
    const maxLevel = def.levels.length;
    const canFuse = !evolved && t.level >= TOWERS[t.type as TowerType].levels.length;
    return {
      id: t.id,
      type: t.type,
      name: def.name,
      level: t.level,
      maxLevel,
      evolved,
      damage: stats.damage,
      range: stats.range,
      rate: Math.round((1 / stats.rate) * 10) / 10,
      splash: stats.splash,
      slow: stats.slow,
      slowDur: stats.slowDur,
      special: evolved ? EVOLVED[t.type as EvolvedType].special : undefined,
      kills: t.kills,
      upgradeCost: t.level < maxLevel ? def.levels[t.level].cost : null,
      canFuse,
      fuseCost: canFuse ? FUSION_COST[t.type as TowerType] : null,
      hasFusePair: canFuse && this.hasFusePair(t),
      sellValue: Math.floor(t.invested * SELL_RATIO),
    };
  }

  // ---- tower fusion ------------------------------------------------------------

  /** Another max-level tower of the same type exists on the board. */
  private hasFusePair(t: Tower): boolean {
    const maxLevel = TOWERS[t.type as TowerType].levels.length;
    return this.towers.some(
      (o) => o !== t && o.type === t.type && o.level >= maxLevel,
    );
  }

  /** Panel-driven fusion flow step 1: a maxed tower is chosen as the fusion
   *  source; the player then taps a second maxed tower of the same type. */
  /**
   * Enter fusion mode for the selected tower. `viaKey` is the E shortcut:
   * with no valid partner the key path stays completely silent, while the
   * panel Fuse button keeps its deny feedback (it is only enabled when a
   * partner exists, so the deny never fires in normal button use).
   */
  private enterFusion(viaKey = false): void {
    if (this.paused) return;
    const t = this.selectedTower;
    if (!t || isEvolved(t.type)) return;
    const maxLevel = TOWERS[t.type as TowerType].levels.length;
    if (t.level < maxLevel) return;
    if (!this.hasFusePair(t)) {
      if (!viaKey) sfx.deny();
      return;
    }
    this.fusionSource = t;
    sfx.click();
    this.refreshOverlay();
    this.emitHud();
  }

  /** Fusion flow step 2: charge the gold, consume both halves, and raise the
   *  evolved form at the partner's position (the source's tile is freed). */
  private tryFuse(partner: Tower): void {
    const src = this.fusionSource;
    if (!src) return;
    const baseType = src.type as TowerType;
    const kind = EVOLVED_FOR[baseType];
    const cost = FUSION_COST[baseType];
    if (this.gold < cost) {
      sfx.deny();
      this.floatText(partner.x, partner.y - 24, 'Need gold', '#ef5350');
      return;
    }
    this.gold -= cost;
    const invested = src.invested + partner.invested + cost;
    const col = partner.col;
    const row = partner.row;
    this.removeTower(src);
    this.removeTower(partner);
    const t = this.addEvolvedTower(kind, col, row, invested);
    this.fusionSource = null;
    this.evolutionsThisRun += 1;
    if (!this.discovered.has(kind) && markEvolutionDiscovered(kind)) {
      this.discovered.add(kind);
      // keep the in-memory records in sync so the HUD/bestiary show the new
      // discovery live, without waiting for the run to end
      this.records.discovered.push(kind);
      this.floatText(t.x, t.y - 30, `${EVOLVED[kind].name} discovered!`, '#ffd54f');
    }
    sfx.fuse();
    // cat theme: a contented purr over the fusion fanfare
    if (this.catTheme) sfx.purr(1.3);
    this.ringFx(t.x, t.y, EVOLVED[kind].color, 74);
    this.ringFx(t.x, t.y, 0xffd54f, 46);
    this.burst(t.x, t.y, EVOLVED[kind].color, 20, 150);
    this.cameras.main.shake(140, 0.005);
    this.selectedTower = t;
    this.refreshOverlay();
    this.emitHud();
  }

  /** Tear a tower down: free its tile, destroy its display objects. */
  private removeTower(t: Tower): void {
    this.towerGrid.delete(`${t.col},${t.row}`);
    this.towers = this.towers.filter((x) => x !== t);
    t.base.destroy();
    t.turret.destroy();
    t.glow?.destroy();
    for (const p of t.pips) p.destroy();
    if (this.selectedTower === t) this.selectedTower = null;
    if (this.fusionSource === t) this.fusionSource = null;
  }

  /** Raise an evolved tower at (c, r): distinct generated art + glow, no pips,
   *  no further upgrades. */
  private addEvolvedTower(kind: EvolvedType, c: number, r: number, invested: number): Tower {
    const center = {
      x: BOARD_X + c * TILE + TILE / 2,
      y: BOARD_Y + r * TILE + TILE / 2,
    };
    const def = EVOLVED[kind];
    const glow = this.add
      .image(center.x, center.y, 'soft')
      .setTint(def.color)
      .setAlpha(0)
      .setScale(2.4)
      .setDepth(DEPTH.tower - 1);
    const base = this.add.image(center.x, center.y, 'tower-base').setDepth(DEPTH.tower);
    const turret = this.add
      .image(center.x, center.y, `turret-${kind}`)
      .setDepth(DEPTH.tower + 1)
      .setScale(1.15);
    this.tweens.add({
      targets: base,
      scale: { from: 0.4, to: 1 },
      duration: 220,
      ease: 'Back.Out',
    });
    this.tweens.add({ targets: glow, alpha: 0.3, duration: 400 });
    this.tweens.add({
      targets: turret,
      scale: { from: 0.4, to: 1.15 },
      duration: 240,
      ease: 'Back.Out',
    });

    const tower: Tower = {
      id: this.nextId++,
      type: kind,
      level: 1,
      col: c,
      row: r,
      x: center.x,
      y: center.y,
      base,
      turret,
      pips: [],
      cooldown: 0,
      invested,
      kills: 0,
      angle: -Math.PI / 2,
      pulse: 3,
      glow,
    };
    this.towers.push(tower);
    this.towerGrid.set(`${c},${r}`, tower);
    return tower;
  }

  private upgradeSelected(): void {
    if (this.paused) return;
    if (this.fusionSource) return; // fusion mode owns the panel
    const t = this.selectedTower;
    if (!t) return;
    const def = kindDef(t.type);
    if (t.level >= def.levels.length) return;
    const cost = def.levels[t.level].cost;
    if (this.gold < cost) {
      sfx.deny();
      this.floatText(t.x, t.y - 24, 'Need gold', '#ef5350');
      return;
    }
    this.gold -= cost;
    t.invested += cost;
    t.level += 1;
    this.updatePips(t);
    this.tweens.add({
      targets: t.turret,
      scale: { from: t.turret.scale * 0.85, to: 1 + 0.09 * (t.level - 1) },
      duration: 220,
      ease: 'Back.Out',
    });
    sfx.upgrade();
    // cat theme: an approving purr under the upgrade chime
    if (this.catTheme) sfx.purr(0.9);
    this.burst(t.x, t.y, 0xffd54f, 14, 90);
    this.ringFx(t.x, t.y, 0xffd54f, 40);
    this.refreshOverlay();
    this.emitHud();
  }

  private sellSelected(): void {
    if (this.paused) return;
    if (this.fusionSource) return; // fusion mode owns the panel
    const t = this.selectedTower;
    if (!t) return;
    const refund = Math.floor(t.invested * SELL_RATIO);
    this.gold += refund;
    this.removeTower(t);
    sfx.sell();
    this.floatText(t.x, t.y - 16, `+${refund}`, '#ffd54f');
    this.burst(t.x, t.y, 0xbdbdbd, 10, 70);
    this.refreshOverlay();
    this.emitHud();
  }

  private updatePips(t: Tower): void {
    for (const p of t.pips) p.destroy();
    t.pips = [];
    for (let i = 1; i < t.level; i++) {
      const pip = this.add
        .image(t.x - 12 + i * 12, t.y + 20, 'pip')
        .setDepth(DEPTH.tower + 2);
      t.pips.push(pip);
    }
    if (!isEvolved(t.type)) t.turret.setScale(1 + 0.09 * (t.level - 1));
  }

  // ---- waves ---------------------------------------------------------------

  /** Start the next wave — or, while a wave is still live, stack it in
   *  parallel: both waves spawn and fight at once for a scaling gold/score
   *  bonus. Depth is uncapped but the bonus diminishes past depth 20; the
   *  risk is the extra pressure. */
  startWave(): void {
    if (this.paused) return;
    if (this.phase !== 'build' && this.phase !== 'wave') return;
    if (this.mode === 'campaign' && this.wave >= TOTAL_WAVES) return;
    const stacking = this.phase === 'wave';
    this.wave += 1;
    this.phase = 'wave';
    this.autoCountdown = null;
    // the napping cat is done for now: back to work when the wave clears
    this.hideNapCat();
    const queue = buildWaveQueue(this.wave, this.mode);
    this.tracks.push({ wave: this.wave, queue, time: 0 });
    this.maxStack = Math.max(this.maxStack, this.tracks.length);
    sfx.waveStart();
    if (stacking) {
      const pct = Math.round((stackBonusMul(this.tracks.length) - 1) * 100);
      this.banner(`WAVE ${this.wave} STACKED · +${pct}% GOLD`);
    } else {
      const mutants = queue.some((item) => item.mutant !== null);
      this.banner(mutants ? `WAVE ${this.wave} · MUTANTS` : `WAVE ${this.wave}`);
    }
    this.emitHud();
  }

  /** Every stacked wave has finished spawning and the field is clean: award
   *  each cleared wave's bonus, scaled by the stack depth it cleared at. */
  private waveCleared(): void {
    const depth = this.tracks.length;
    const mul = stackBonusMul(depth);
    let bonus = 0;
    let waveScore = 0;
    for (const tr of this.tracks) {
      bonus += Math.round(waveBonus(tr.wave) * mul);
      if (this.mode === 'endless') waveScore += Math.round(endlessWaveScore(tr.wave) * mul);
    }
    this.tracks = [];
    this.gold += bonus;
    sfx.coin();
    // cat theme: the wave-clear line gets a cat-flavored tail (kept short so
    // the banner stays on one line)
    const catTail = this.catTheme
      ? ` · ${CAT_CLEAR_LINES[Math.floor(Math.random() * CAT_CLEAR_LINES.length)]}`
      : '';
    const label =
      (depth > 1 ? `WAVES CLEARED  +${bonus}g` : `WAVE CLEARED  +${bonus}g`) + catTail;
    if (this.mode === 'endless') {
      // no win state: the waves simply keep coming
      this.score += waveScore;
      this.banner(label, 0x81c784);
      this.phase = 'build';
      this.autoCountdown = INTERMISSION;
      this.showNapCat();
      this.emitHud();
      return;
    }
    if (this.wave >= TOTAL_WAVES) {
      this.phase = 'won';
      this.finishRun();
      sfx.win();
      this.banner('VICTORY!', 0xffd54f);
      this.emitHud();
      return;
    }
    this.banner(label, 0x81c784);
    this.phase = 'build';
    this.autoCountdown = INTERMISSION;
    this.showNapCat();
    this.emitHud();
  }

  private lose(): void {
    this.phase = 'lost';
    this.hideNapCat();
    this.finishRun();
    sfx.lose();
    this.banner('DEFEATED', 0xef5350);
    this.emitHud();
  }

  /** Persist the run's records and celebrate any new personal best with
   *  generated confetti effects (no assets). */
  private finishRun(): void {
    const out = recordRunEnd({
      mode: this.mode,
      wave: this.wave,
      score: this.score,
      maxStack: this.maxStack,
      evolutions: this.evolutionsThisRun,
    });
    this.records = out.records;
    this.recordLines = out.newBests;
    if (out.newBests.length > 0) {
      sfx.record();
      const confetti = [0xffd54f, 0x4dd0e1, 0xef5350, 0x66bb6a, 0xb388ff];
      for (let i = 0; i < 7; i++) {
        this.time.delayedCall(180 * i, () => {
          const x = BOARD_X + 60 + Math.random() * (COLS * TILE - 120);
          const y = BOARD_Y + 60 + Math.random() * (ROWS * TILE - 120);
          this.burst(x, y, confetti[i % confetti.length], 16, 150);
        });
      }
    }
  }

  private spawnEnemy(type: EnemyType, mutant: MutantKind | null, wave: number): void {
    const def = ENEMIES[type];
    // cat theme: the boss arrives to a grumpy hiss
    if (this.catTheme && type === 'boss') sfx.hiss();
    const mul = mutant ? MUTANTS[mutant] : null;
    const hp = Math.round(def.hp * (mul ? mul.hpMul : 1) * hpScale(wave));
    const speed =
      def.speed *
      (mul ? mul.speedMul : 1) *
      (this.mode === 'endless' ? speedScale(wave) : 1);
    const start = this.points[0];
    this.addEnemy({
      type,
      mutant,
      gen: 0,
      hp,
      speed,
      gold: def.gold,
      score: def.score,
      livesCost: def.livesCost,
      armor: def.armor + (mul ? mul.armorAdd : 0),
      flying: !!def.flying,
      radius: def.radius,
      color: def.color,
      scale: def.scale,
      x: start.x,
      y: start.y,
      wp: 1,
      dist: 0,
    });
  }

  /** A dead splitter bursts into two smaller, weakened copies of itself.
   *  Copies never split again (gen 1), keeping the recursion bounded. */
  private spawnSplitChildren(e: Enemy): void {
    const def = ENEMIES[e.type];
    const { splitHpFrac, splitScale } = MUTANTS.splitter;
    for (let i = 0; i < 2; i++) {
      this.addEnemy({
        type: e.type,
        mutant: 'splitter',
        gen: 1,
        hp: Math.max(1, Math.round(e.maxHp * splitHpFrac)),
        speed: e.speed * 0.9,
        gold: Math.max(1, Math.round(e.gold * 0.3)),
        score: Math.max(1, Math.round(e.score * 0.3)),
        livesCost: e.type === 'boss' ? 2 : 1,
        armor: e.armor,
        flying: e.flying,
        radius: Math.max(8, Math.round(e.radius * splitScale)),
        color: def.color,
        scale: e.scale * splitScale,
        x: e.x + (i === 0 ? -10 : 10),
        y: e.y,
        wp: e.wp,
        dist: e.dist,
      });
    }
  }

  /** Create an enemy's display objects (sprite, shadow, mutant badge/aura)
   *  and register it in the live list. */
  private addEnemy(init: {
    type: EnemyType;
    mutant: MutantKind | null;
    gen: number;
    hp: number;
    speed: number;
    gold: number;
    score: number;
    livesCost: number;
    armor: number;
    flying: boolean;
    radius: number;
    color: number;
    scale: number;
    x: number;
    y: number;
    wp: number;
    dist: number;
  }): Enemy {
    const def = ENEMIES[init.type];
    const sprite = this.add.image(init.x, init.y, def.texture).setDepth(DEPTH.enemy);
    sprite.setScale(init.scale);
    if (init.mutant) sprite.setTint(MUTANTS[init.mutant].tint);
    let shadow: Phaser.GameObjects.Image | null = null;
    if (init.flying) {
      shadow = this.add.image(init.x, init.y + 14, 'shadow').setDepth(DEPTH.shadow);
    }
    // the badge is always visible, so every mutant is instantly identifiable
    let badge: Phaser.GameObjects.Image | null = null;
    let aura: Phaser.GameObjects.Image | null = null;
    if (init.mutant) {
      badge = this.add
        .image(init.x, init.y - init.radius - 22, `badge-${init.mutant}`)
        .setDepth(DEPTH.bars + 1)
        .setScale(Math.max(0.75, init.scale));
      aura = this.add
        .image(init.x, init.y, 'ring')
        .setTint(MUTANTS[init.mutant].tint)
        .setAlpha(0.55)
        .setScale((init.radius + 5) / 27)
        .setDepth(DEPTH.enemy - 1);
    }
    const e: Enemy = {
      id: this.nextId++,
      type: init.type,
      mutant: init.mutant,
      gen: init.gen,
      hp: init.hp,
      maxHp: init.hp,
      armor: init.armor,
      speed: init.speed,
      gold: init.gold,
      score: init.score,
      livesCost: init.livesCost,
      flying: init.flying,
      radius: init.radius,
      color: init.color,
      scale: init.scale,
      x: init.x,
      y: init.y,
      wp: init.wp,
      dist: init.dist,
      slowUntil: 0,
      slowPct: 0,
      flashUntil: 0,
      bob: Math.random() * Math.PI * 2,
      sprite,
      frame: def.texture,
      seed: Math.random(),
      shadow,
      badge,
      aura,
      dead: false,
    };
    this.enemies.push(e);
    return e;
  }

  // ---- combat ----------------------------------------------------------------

  private findTarget(t: Tower, range: number, canHitFlying: boolean): Enemy | null {
    let best: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.flying && !canHitFlying) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > (range + e.radius) * (range + e.radius)) continue;
      if (!best || e.dist > best.dist) best = e;
    }
    return best;
  }

  private fire(t: Tower, target: Enemy): void {
    const def = kindDef(t.type);
    const stats = def.levels[0];
    t.cooldown = stats.rate;

    const muzzleX = t.x + Math.cos(t.angle) * 20;
    const muzzleY = t.y + Math.sin(t.angle) * 20;
    this.burst(muzzleX, muzzleY, def.color, 4, 60);
    sfx.shoot(t.type);

    if (t.type === 'sniper' || t.type === 'railgun') {
      this.fireBeam(t, target, stats);
      return;
    }

    let texKey: string;
    if (t.type === 'arrow' || t.type === 'storm') texKey = 'proj-arrow';
    else if (t.type === 'cannon' || t.type === 'demolisher') texKey = 'proj-shell';
    else texKey = 'proj-frost';
    if (t.type === 'storm') texKey = 'proj-bolt';
    if (t.type === 'demolisher') texKey = 'proj-cluster';
    const sprite = this.add.image(muzzleX, muzzleY, texKey).setDepth(DEPTH.projectile);
    if (t.type === 'arrow' || t.type === 'storm') sprite.setRotation(t.angle);
    const proj: Projectile = {
      kind: t.type,
      x: muzzleX,
      y: muzzleY,
      speed: def.projectileSpeed,
      damage: stats.damage,
      splash: stats.splash ?? 0,
      slow: stats.slow ?? 0,
      slowDur: stats.slowDur ?? 0,
      targetId: target.id,
      lastTx: target.x,
      lastTy: target.y,
      source: t,
      sprite,
      dead: false,
    };
    if (t.type === 'storm') {
      // storm arrows fly straight through the line, piercing up to 3 enemies
      const d = Math.hypot(target.x - t.x, target.y - t.y) || 1;
      proj.dirX = (target.x - t.x) / d;
      proj.dirY = (target.y - t.y) / d;
      proj.pierce = EVOLVED.storm.pierce ?? 3;
      proj.traveled = 0;
      proj.maxTravel = stats.range + 60;
      proj.hitIds = [];
    }
    this.projectiles.push(proj);
  }

  /** Hitscan beam: the sniper's single-target shot, or the railgun's piercing
   *  line that damages everything along its path. */
  private fireBeam(t: Tower, target: Enemy, stats: TowerLevelStats): void {
    const beam = this.add.graphics().setDepth(DEPTH.fx);
    const recoil = (): void => {
      this.tweens.add({
        targets: t.turret,
        x: t.x - Math.cos(t.angle) * 4,
        y: t.y - Math.sin(t.angle) * 4,
        duration: 60,
        yoyo: true,
      });
    };
    if (t.type === 'railgun') {
      const ex = t.x + Math.cos(t.angle) * stats.range;
      const ey = t.y + Math.sin(t.angle) * stats.range;
      beam.lineStyle(8, 0x7c4dff, 0.3);
      beam.beginPath();
      beam.moveTo(t.x, t.y);
      beam.lineTo(ex, ey);
      beam.strokePath();
      beam.lineStyle(2.5, 0xd1c4e9, 0.95);
      beam.beginPath();
      beam.moveTo(t.x, t.y);
      beam.lineTo(ex, ey);
      beam.strokePath();
      this.tweens.add({ targets: beam, alpha: 0, duration: 160, onComplete: () => beam.destroy() });
      recoil();
      // damage every enemy within the beam's corridor
      const dx = ex - t.x;
      const dy = ey - t.y;
      const len2 = dx * dx + dy * dy || 1;
      for (const e of [...this.enemies]) {
        if (e.dead) continue;
        let u = ((e.x - t.x) * dx + (e.y - t.y) * dy) / len2;
        u = Math.max(0, Math.min(1, u));
        const px = t.x + u * dx;
        const py = t.y + u * dy;
        const ddx = e.x - px;
        const ddy = e.y - py;
        const rr = 10 + e.radius;
        if (ddx * ddx + ddy * ddy <= rr * rr) {
          this.damageEnemy(e, stats.damage, t);
          this.burst(e.x, e.y, 0xb388ff, 6, 100);
        }
      }
      return;
    }
    // sniper: single-target beam
    beam.lineStyle(4, 0xfff176, 0.35);
    beam.beginPath();
    beam.moveTo(t.x + Math.cos(t.angle) * 20, t.y + Math.sin(t.angle) * 20);
    beam.lineTo(target.x, target.y);
    beam.strokePath();
    beam.lineStyle(1.5, 0xffffb3, 0.9);
    beam.beginPath();
    beam.moveTo(t.x + Math.cos(t.angle) * 20, t.y + Math.sin(t.angle) * 20);
    beam.lineTo(target.x, target.y);
    beam.strokePath();
    this.tweens.add({ targets: beam, alpha: 0, duration: 110, onComplete: () => beam.destroy() });
    recoil();
    this.damageEnemy(target, stats.damage, t);
    this.burst(target.x, target.y, 0xfff176, 8, 110);
  }

  private damageEnemy(e: Enemy, amount: number, source: Tower | null): void {
    if (e.dead) return;
    const dmg = Math.max(1, amount - e.armor);
    e.hp -= dmg;
    e.flashUntil = this.time.now + 70;
    if (e.hp <= 0) {
      this.killEnemy(e, source);
    } else {
      sfx.hit();
    }
  }

  private killEnemy(e: Enemy, source: Tower | null): void {
    if (e.dead) return;
    e.dead = true;
    // stacked waves pay a scaling bonus on every kill (gold in both modes,
    // score in endless); depth 1 (no stacking) pays the base reward
    const mul = stackBonusMul(Math.max(1, this.tracks.length));
    const gold = Math.round(e.gold * mul);
    this.gold += gold;
    if (this.mode === 'endless') this.score += Math.round(e.score * mul);
    if (source) source.kills += 1;
    const fxColor = e.mutant ? MUTANTS[e.mutant].tint : e.color;
    const bigBoss = e.type === 'boss' && e.gen === 0;
    if (this.catTheme) {
      // cat theme: a kitten meow (pitch/size-varied) and a fluffy poof burst
      sfx.kittenMeow(e.type === 'boss' || e.type === 'tank');
      this.poofFx(e.x, e.y, bigBoss, fxColor);
    } else {
      sfx.death();
      this.burst(e.x, e.y, fxColor, bigBoss ? 26 : 10, bigBoss ? 170 : 100);
    }
    sfx.coin();
    this.floatText(e.x, e.y - e.radius - 6, `+${gold}`, '#ffd54f');
    if (bigBoss) {
      this.ringFx(e.x, e.y, 0xff7043, 90);
      this.cameras.main.shake(160, 0.006);
    }
    if (e.mutant === 'splitter' && e.gen === 0) {
      this.spawnSplitChildren(e);
    }
    this.removeEnemy(e);
    this.emitHud();
  }

  private leakEnemy(e: Enemy): void {
    if (e.dead) return;
    e.dead = true;
    this.lives = Math.max(0, this.lives - e.livesCost);
    sfx.leak();
    this.cameras.main.shake(150, 0.01);
    const exit = this.points[this.points.length - 1];
    this.floatText(exit.x - 40, exit.y - 20, `-${e.livesCost} lives`, '#ef5350');
    this.removeEnemy(e);
    if (this.lives <= 0) this.lose();
    this.emitHud();
  }

  private removeEnemy(e: Enemy): void {
    e.sprite.destroy();
    e.shadow?.destroy();
    e.badge?.destroy();
    e.aura?.destroy();
    this.enemies = this.enemies.filter((x) => x !== e);
  }

  private explode(
    x: number,
    y: number,
    radius: number,
    damage: number,
    source: Tower | null,
    shake = true,
  ): void {
    sfx.explosion();
    if (shake) this.cameras.main.shake(90, 0.004);
    this.ringFx(x, y, 0xffab40, radius);
    this.burst(x, y, 0xff7043, 16, 150);
    this.burst(x, y, 0x9e9e9e, 8, 90);
    for (const e of [...this.enemies]) {
      if (e.dead || e.flying) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= (radius + e.radius) * (radius + e.radius)) {
        this.damageEnemy(e, damage, source);
      }
    }
  }

  // ---- fx helpers --------------------------------------------------------------

  private burst(x: number, y: number, color: number, count: number, speed: number): void {
    const emitter = this.add.particles(x, y, 'spark', {
      speed: { min: speed * 0.4, max: speed },
      scale: { start: 0.9, end: 0 },
      lifespan: { min: 180, max: 420 },
      tint: color,
      blendMode: 'ADD',
      emitting: false,
    });
    emitter.setDepth(DEPTH.fx);
    emitter.explode(count, x, y);
    this.time.delayedCall(700, () => emitter.destroy());
  }

  /** Cat theme: a fluffy "poof" burst when an enemy goes down — soft white
   *  puffs with a few flecks of the enemy's own color. Classic keeps the
   *  colored spark burst. */
  private poofFx(x: number, y: number, big: boolean, color: number): void {
    const puff = this.add.particles(x, y, 'soft', {
      speed: { min: 15, max: big ? 120 : 75 },
      scale: { start: big ? 1.7 : 1.05, end: 0.15 },
      alpha: { start: 0.95, end: 0 },
      lifespan: { min: 260, max: big ? 560 : 460 },
      tint: [0xffffff, 0xfff3e0, 0xffe0b2, color],
      emitting: false,
    });
    puff.setDepth(DEPTH.fx);
    // particle positions are emitter-local: the emitter sits at (x, y), so
    // explode() without coordinates puffs exactly there (passing x, y again
    // would double the offset and land the poof at 2x the enemy position)
    puff.explode(big ? 20 : 10);
    this.time.delayedCall(750, () => puff.destroy());
  }

  private ringFx(x: number, y: number, color: number, radius: number): void {
    const ring = this.add.image(x, y, 'ring').setTint(color).setDepth(DEPTH.fx);
    ring.setScale(0.25);
    this.tweens.add({
      targets: ring,
      scale: Math.max(0.3, radius / 27),
      alpha: 0,
      duration: 280,
      ease: 'Quad.Out',
      onComplete: () => ring.destroy(),
    });
  }

  // ---- cat-theme decoration: the napping cat ---------------------------------

  /** Cat theme: sprawl a sleeping cat on the path during the build phase —
   *  the photos' pancake pose, breathing slowly, with the occasional drifting
   *  "z". It hides the moment a wave starts. */
  private showNapCat(): void {
    if (!this.catTheme || this.napCat) return;
    const spot = tileCenter(14, 9);
    const cat = this.add
      .image(spot.x, spot.y, 'cat-nap')
      .setDepth(DEPTH.deco + 1)
      .setAlpha(0);
    this.tweens.add({ targets: cat, alpha: 1, duration: 400 });
    // slow breathing while it naps
    this.tweens.add({
      targets: cat,
      scale: 1.06,
      duration: 1300,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });
    this.napCat = cat;
    this.napZ = this.time.addEvent({
      delay: 1600,
      loop: true,
      callback: () => {
        if (!this.napCat) return;
        this.floatText(spot.x + 18, spot.y - 12, 'z', '#cfd8dc');
      },
    });
  }

  private hideNapCat(): void {
    this.napZ?.remove();
    this.napZ = null;
    if (this.napCat) {
      this.tweens.killTweensOf(this.napCat);
      this.napCat.destroy();
      this.napCat = null;
    }
  }

  private floatText(x: number, y: number, str: string, color: string): void {
    const k = this.uiScale();
    const t = this.add
      .text(x, y, str, {
        fontFamily: 'Verdana, Geneva, sans-serif',
        fontSize: `${Math.round(14 * k)}px`,
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.text);
    this.tweens.add({
      targets: t,
      y: y - 26 * k,
      alpha: 0,
      duration: 750,
      ease: 'Quad.Out',
      onComplete: () => t.destroy(),
    });
  }

  private banner(str: string, color = 0xffffff): void {
    const k = this.uiScale();
    const hex = `#${color.toString(16).padStart(6, '0')}`;
    const t = this.add
      .text(BOARD_X + (COLS * TILE) / 2, BOARD_Y + (ROWS * TILE) / 2 - 40 * k, str, {
        fontFamily: 'Verdana, Geneva, sans-serif',
        fontSize: `${Math.round(44 * k)}px`,
        fontStyle: 'bold',
        color: hex,
        stroke: '#000000',
        strokeThickness: Math.round(6 * k),
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.banner)
      .setScale(0.6)
      .setAlpha(0);
    this.tweens.add({
      targets: t,
      scale: 1,
      alpha: 1,
      duration: 220,
      ease: 'Back.Out',
      onComplete: () => {
        this.tweens.add({
          targets: t,
          alpha: 0,
          y: t.y - 20 * k,
          delay: 700,
          duration: 400,
          onComplete: () => t.destroy(),
        });
      },
    });
  }

  // ---- overlay / ghost -----------------------------------------------------------

  private refreshOverlay(): void {
    const g = this.overlayGfx;
    g.clear();
    if (this.phase === 'won' || this.phase === 'lost') return;

    if (this.selectedTower) {
      const t = this.selectedTower;
      const def = kindDef(t.type);
      const stats = def.levels[Math.min(t.level, def.levels.length) - 1];
      g.lineStyle(2, 0xffd54f, 0.75);
      g.strokeCircle(t.x, t.y, stats.range);
      g.fillStyle(0xffd54f, 0.07);
      g.fillCircle(t.x, t.y, stats.range);
      g.lineStyle(2, 0xffd54f, 0.9);
      g.strokeRect(
        BOARD_X + t.col * TILE + 2,
        BOARD_Y + t.row * TILE + 2,
        TILE - 4,
        TILE - 4,
      );
    }

    if (this.placing && this.hoverC >= 0) {
      const key = `${this.hoverC},${this.hoverR}`;
      const ok = !this.pathTiles.has(key) && !this.towerGrid.has(key);
      const cx = BOARD_X + this.hoverC * TILE + TILE / 2;
      const cy = BOARD_Y + this.hoverR * TILE + TILE / 2;
      const def = TOWERS[this.placing];
      if (ok) {
        g.lineStyle(2, 0xffffff, 0.55);
        g.strokeCircle(cx, cy, def.levels[0].range);
        g.fillStyle(0xffffff, 0.06);
        g.fillCircle(cx, cy, def.levels[0].range);
      }
      g.fillStyle(ok ? 0x66bb6a : 0xef5350, 0.3);
      g.fillRect(BOARD_X + this.hoverC * TILE + 2, BOARD_Y + this.hoverR * TILE + 2, TILE - 4, TILE - 4);
      g.lineStyle(2, ok ? 0x66bb6a : 0xef5350, 0.9);
      g.strokeRect(BOARD_X + this.hoverC * TILE + 2, BOARD_Y + this.hoverR * TILE + 2, TILE - 4, TILE - 4);
    }

    // fusion mode: mark the source and every valid partner on the board
    if (this.fusionSource) {
      const src = this.fusionSource;
      const maxLevel = TOWERS[src.type as TowerType].levels.length;
      g.lineStyle(2.5, 0xffd54f, 0.95);
      g.strokeRect(
        BOARD_X + src.col * TILE + 2,
        BOARD_Y + src.row * TILE + 2,
        TILE - 4,
        TILE - 4,
      );
      for (const t of this.towers) {
        if (t === src || t.type !== src.type || t.level < maxLevel) continue;
        g.fillStyle(0x66bb6a, 0.14);
        g.fillRect(
          BOARD_X + t.col * TILE + 2,
          BOARD_Y + t.row * TILE + 2,
          TILE - 4,
          TILE - 4,
        );
        g.lineStyle(3, 0x66bb6a, 0.95);
        g.strokeRect(
          BOARD_X + t.col * TILE + 2,
          BOARD_Y + t.row * TILE + 2,
          TILE - 4,
          TILE - 4,
        );
      }
    }

    // meteor aiming: the impact-area indicator follows the pointer
    if (this.aiming && this.aimX >= 0) {
      g.lineStyle(2.5, 0xff7043, 0.95);
      g.strokeCircle(this.aimX, this.aimY, METEOR_RADIUS);
      g.fillStyle(0xff7043, 0.12);
      g.fillCircle(this.aimX, this.aimY, METEOR_RADIUS);
      g.lineStyle(1.5, 0xffd54f, 0.9);
      g.lineBetween(this.aimX - 14, this.aimY, this.aimX + 14, this.aimY);
      g.lineBetween(this.aimX, this.aimY - 14, this.aimX, this.aimY + 14);
    }
  }

  private updateGhost(): void {
    if (!this.placing || this.hoverC < 0) {
      this.ghost.setVisible(false);
      return;
    }
    const key = `${this.hoverC},${this.hoverR}`;
    const ok = !this.pathTiles.has(key) && !this.towerGrid.has(key);
    this.ghost
      .setVisible(ok)
      .setPosition(
        BOARD_X + this.hoverC * TILE + TILE / 2,
        BOARD_Y + this.hoverR * TILE + TILE / 2,
      );
  }

  // ---- toggles ----------------------------------------------------------------------

  private toggleSpeed(): void {
    if (this.paused) return;
    this.speed = this.speed === 1 ? 2 : 1;
    this.time.timeScale = this.speed;
    this.tweens.timeScale = this.speed;
    sfx.click();
    this.emitHud();
  }

  private toggleMute(): void {
    this.muted = !this.muted;
    sfx.muted = this.muted;
    if (!this.muted) {
      sfx.unlock();
      sfx.click();
    }
    this.emitHud();
  }

  /** Toggle the bestiary overlay (B key). Purely informational: the game
   *  keeps running while it is open (and stays readable on top of the pause
   *  screen when paused). */
  private toggleBestiary(): void {
    this.bestiaryOpen = !this.bestiaryOpen;
    sfx.click();
    this.emitHud();
  }

  /** Toggle the in-game help ("How to Play") overlay (HUD ? button). Like the
   *  bestiary it is purely informational: the fight keeps running while open,
   *  and × / Esc / B close it. */
  private toggleHelp(): void {
    this.helpOpen = !this.helpOpen;
    sfx.click();
    this.emitHud();
  }

  // ---- active abilities ---------------------------------------------------------

  /** Ability bar tap: Meteor enters aiming mode (the next board tap is the
   *  impact), Glacial Call and Overcharge fire immediately. Gold cost +
   *  cooldown gate every use; re-tapping Meteor (or Esc / right-click)
   *  cancels the aim. */
  private useAbility(key: AbilityKey): void {
    if (this.paused) return;
    if (this.phase === 'won' || this.phase === 'lost') return;
    // re-tap the meteor button while aiming: cancel
    if (this.aiming && key === 'meteor') {
      this.aiming = false;
      this.refreshOverlay();
      this.emitHud();
      return;
    }
    const def = ABILITIES[key];
    const cx = BOARD_X + (COLS * TILE) / 2;
    const cy = BOARD_Y + (ROWS * TILE) / 2;
    if (this.abilityCd[key] > 0) {
      sfx.deny();
      this.floatText(cx, cy, 'Not ready yet', '#ef5350');
      return;
    }
    if (this.gold < def.cost) {
      sfx.deny();
      this.floatText(cx, cy, 'Need gold', '#ef5350');
      return;
    }
    if (key === 'meteor') {
      // clear any placement/fusion context, then enter aiming mode
      this.placing = null;
      this.ghost.setVisible(false);
      this.fusionSource = null;
      this.deselect();
      this.aiming = true;
      this.aimX = -1;
      this.aimY = -1;
      sfx.click();
      this.refreshOverlay();
      this.emitHud();
      return;
    }
    this.gold -= def.cost;
    this.abilityCd[key] = def.cooldown;
    sfx.ability();
    if (key === 'glacial') {
      const now = this.time.now;
      for (const e of this.enemies) {
        e.slowUntil = Math.max(e.slowUntil, now + GLACIAL_DURATION * 1000);
        e.slowPct = Math.max(e.slowPct, GLACIAL_SLOW);
      }
      this.ringFx(cx, cy, 0x81d4fa, 220);
      this.ringFx(cx, cy, 0xe1f5fe, 130);
      this.banner('GLACIAL CALL', 0x81d4fa);
    }
    if (key === 'overcharge') {
      this.overchargeLeft = OVERCHARGE_DURATION;
      for (const t of this.towers) {
        t.turret.setTint(0xffe082);
        this.ringFx(t.x, t.y, 0xffd54f, 36);
      }
      this.banner('OVERCHARGE!', 0xffd54f);
    }
    this.refreshOverlay();
    this.emitHud();
  }

  /** Meteor impact: wave-scaled area damage at the aimed point (hits flying
   *  enemies too — it is called down from orbit). */
  private castMeteor(x: number, y: number): void {
    const def = ABILITIES.meteor;
    this.gold -= def.cost;
    this.abilityCd.meteor = def.cooldown;
    this.aiming = false;
    const dmg = meteorDamage(this.wave);
    sfx.explosion();
    this.cameras.main.shake(220, 0.012);
    this.ringFx(x, y, 0xff7043, METEOR_RADIUS);
    this.ringFx(x, y, 0xffd54f, METEOR_RADIUS * 0.6);
    this.burst(x, y, 0xff7043, 26, 190);
    this.burst(x, y, 0x9e9e9e, 12, 120);
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const rr = METEOR_RADIUS + e.radius;
      if (dx * dx + dy * dy <= rr * rr) {
        this.damageEnemy(e, dmg, null);
      }
    }
    this.floatText(x, y - 30, `-${dmg}`, '#ff8a65');
    this.refreshOverlay();
    this.emitHud();
  }

  /** Glacial Prison's periodic freeze pulse: everything in range stops solid
   *  for a brief moment — bosses resist, slowed but not fully locked down. */
  private glacialPulse(t: Tower, range: number): void {
    this.ringFx(t.x, t.y, 0x40c4ff, range);
    const dur = (EVOLVED.glacial.pulseDur ?? 1.2) * 1000;
    const now = this.time.now;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > (range + e.radius) * (range + e.radius)) continue;
      e.slowUntil = Math.max(e.slowUntil, now + dur);
      // Bosses stay scary: a reduced slow instead of the full freeze.
      e.slowPct = e.type === 'boss' ? 0.5 : 1;
      this.burst(e.x, e.y, 0x81d4fa, 4, 60);
    }
  }

  // ---- pause ---------------------------------------------------------------------

  /** Freeze or resume the whole battle. While paused, game time is fully
   *  frozen: no enemy movement, spawning, wave/stack timers, attack
   *  cooldowns, intermission countdown or gold accrual. Everything is
   *  preserved exactly — stacked waves, the speed setting, score, gold and
   *  bestiary state — and resuming restores the prior speed. */
  private setPaused(v: boolean, silent = false): void {
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (v === this.paused) return;
    this.paused = v;
    if (v) {
      this.pauseAt = this.time.now;
      // scale the clock and tweens to zero (timer events and tweens stop)
      // and let update() below short-circuit, so the sim is fully frozen
      this.time.timeScale = 0;
      this.tweens.timeScale = 0;
      this.cameras.main.resetFX();
    } else {
      // this.time.now keeps advancing on the raw RAF clock even while the
      // clock is scaled to 0, so frost-slow / hit-flash timers keyed to it
      // would expire during a pause: shift them by the paused duration
      const elapsed = this.time.now - this.pauseAt;
      if (elapsed > 0) {
        for (const e of this.enemies) {
          e.slowUntil += elapsed;
          e.flashUntil += elapsed;
        }
      }
      this.time.timeScale = this.speed;
      this.tweens.timeScale = this.speed;
    }
    if (!silent) sfx.click();
    this.emitHud();
  }

  /** P key / pause button / Resume button: toggle pause during active play. */
  private togglePause(): void {
    this.setPaused(!this.paused);
  }

  /** Safety net for players pulled away unexpectedly (tab hidden, window
   *  unfocused): pause automatically, silently. Never auto-resumes — the
   *  player always resumes manually, so they never return mid-wave to
   *  something they didn't see. */
  private autoPause(): void {
    this.setPaused(true, true);
  }

  // ---- HUD sync ------------------------------------------------------------------------

  /** Mutant kinds queued for the upcoming wave (build-phase intel). The spawn
   *  queue is deterministic, so this is cached per (mode, wave, phase). */
  private nextWaveIntel(): MutantIntel[] {
    const key = `${this.mode}:${this.wave}:${this.phase}`;
    if (this.intelCache && this.intelCache.key === key) return this.intelCache.value;
    const next = this.wave + 1;
    let value: MutantIntel[] = [];
    if (this.phase === 'build' && (this.mode === 'endless' || next <= TOTAL_WAVES)) {
      value = waveMutantIntel(next, this.mode);
    }
    this.intelCache = { key, value };
    return value;
  }

  private emitHud(): void {
    const state: HudState = {
      gold: this.gold,
      lives: this.lives,
      maxLives: MAX_LIVES,
      wave: this.wave,
      totalWaves: TOTAL_WAVES,
      mode: this.mode,
      score: this.score,
      records: this.records,
      recordLines: this.recordLines,
      phase: this.phase,
      bestiary: this.bestiaryOpen,
      help: this.helpOpen,
      activeWaves: this.tracks.length,
      stackBonusPct: Math.round((stackBonusMul(Math.max(1, this.tracks.length)) - 1) * 100),
      nextMutants: this.nextWaveIntel(),
      countdown: this.autoCountdown === null ? null : Math.ceil(this.autoCountdown),
      speed: this.speed,
      muted: this.muted,
      paused: this.paused,
      placing: this.placing,
      selected: this.selectedInfo(),
      fusion: this.fusionSource
        ? {
            type: this.fusionSource.type as TowerType,
            name: TOWERS[this.fusionSource.type as TowerType].name,
            cost: FUSION_COST[this.fusionSource.type as TowerType],
          }
        : null,
      abilities: {
        meteor: {
          cost: ABILITIES.meteor.cost,
          cooldownLeft: this.abilityCd.meteor,
          cooldownTotal: ABILITIES.meteor.cooldown,
          active: false,
        },
        glacial: {
          cost: ABILITIES.glacial.cost,
          cooldownLeft: this.abilityCd.glacial,
          cooldownTotal: ABILITIES.glacial.cooldown,
          active: false,
        },
        overcharge: {
          cost: ABILITIES.overcharge.cost,
          cooldownLeft: this.abilityCd.overcharge,
          cooldownTotal: ABILITIES.overcharge.cooldown,
          active: this.overchargeLeft > 0,
        },
      },
      aiming: this.aiming,
    };
    this.game.events.emit(HUD_STATE_EVENT, state);
  }

  // ---- main loop -------------------------------------------------------------------------

  update(_time: number, delta: number): void {
    // paused: the whole simulation is frozen — no movement, spawning, wave
    // timers, cooldowns, countdown or HUD churn; the last state stays on screen
    if (this.paused) return;
    const dt = (Math.min(delta, 50) / 1000) * this.speed;

    // periodic HUD refresh (countdown text, affordability)
    this.hudAccum += delta;
    if (this.hudAccum >= 250) {
      this.hudAccum = 0;
      this.emitHud();
    }

    if (this.phase === 'won' || this.phase === 'lost') {
      this.barGfx.clear();
      return;
    }

    // ability cooldowns + Overcharge burst window tick with game time
    // (frozen while paused, exactly like every other timer)
    this.abilityCd.meteor = Math.max(0, this.abilityCd.meteor - dt);
    this.abilityCd.glacial = Math.max(0, this.abilityCd.glacial - dt);
    this.abilityCd.overcharge = Math.max(0, this.abilityCd.overcharge - dt);
    if (this.overchargeLeft > 0) {
      this.overchargeLeft = Math.max(0, this.overchargeLeft - dt);
      if (this.overchargeLeft === 0) {
        for (const t of this.towers) t.turret.clearTint();
      }
    }

    // intermission countdown
    if (this.phase === 'build' && this.autoCountdown !== null) {
      this.autoCountdown -= dt;
      if (this.autoCountdown <= 0) {
        this.autoCountdown = null;
        this.startWave();
      }
    }

    // spawning (every stacked wave runs its own timeline in parallel)
    if (this.phase === 'wave') {
      for (const tr of this.tracks) {
        tr.time += dt;
        while (tr.queue.length > 0 && tr.queue[0].t <= tr.time) {
          const item = tr.queue.shift()!;
          this.spawnEnemy(item.type, item.mutant, tr.wave);
        }
      }
    }

    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.drawBars();

    // wave cleared? (only once every stacked wave has finished spawning
    // and the field is completely clean)
    if (
      this.phase === 'wave' &&
      this.enemies.length === 0 &&
      this.tracks.every((tr) => tr.queue.length === 0)
    ) {
      this.waveCleared();
    }
  }

  private updateEnemies(dt: number): void {
    const now = this.time.now;
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      const slowed = now < e.slowUntil;
      const step = e.speed * (slowed ? 1 - e.slowPct : 1) * dt;
      let remaining = step;
      while (remaining > 0 && e.wp < this.points.length) {
        const target = this.points[e.wp];
        const dx = target.x - e.x;
        const dy = target.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d <= remaining) {
          e.x = target.x;
          e.y = target.y;
          e.dist += d;
          remaining -= d;
          e.wp += 1;
        } else {
          e.x += (dx / d) * remaining;
          e.y += (dy / d) * remaining;
          e.dist += remaining;
          remaining = 0;
        }
      }
      if (e.wp >= this.points.length) {
        this.leakEnemy(e);
        continue;
      }

      // visuals
      let drawY = e.y;
      if (e.flying) {
        drawY = e.y - 14 + Math.sin(now * 0.006 + e.bob) * 3;
        e.shadow?.setPosition(e.x, e.y + 12);
      }
      e.sprite.setPosition(e.x, drawY);
      if (now < e.flashUntil) {
        e.sprite.setTintFill(0xffffff);
      } else if (e.mutant) {
        // mutant identity wins over the frost-slow tint: always identifiable
        e.sprite.setTint(MUTANTS[e.mutant].tint);
      } else if (slowed) {
        e.sprite.setTint(0x90caf9);
      } else {
        e.sprite.clearTint();
      }
      if (e.badge) e.badge.setPosition(e.x, drawY - e.radius - 22);
      if (e.aura) e.aura.setPosition(e.x, drawY);
      // cat theme: idle motion (tail swish, ear twitch, blink) via frame swaps
      if (this.catTheme) this.animateCatEnemy(e, now);
    }
  }

  /** Cat theme idle motion: swap the enemy sprite between the base frame and
   *  the tail-swish / blink / ear-twitch variants on per-enemy timers, each
   *  phase-offset by its random seed so a litter never animates in sync. All
   *  frames share one texture size, so swapping never shifts the footprint. */
  private animateCatEnemy(e: Enemy, now: number): void {
    const t = now * 0.001;
    const s = e.seed;
    const base = ENEMIES[e.type].texture;
    let frame = base;
    // tail swish: a short flick every couple of seconds
    const tailEvery = 1.8 + s * 1.4;
    if ((t + s * 13.7) % tailEvery < 0.34) frame = `${base}-tail`;
    // ear twitch: rarer, a touch longer
    const twitchEvery = 5.2 + s * 4.1;
    if ((t + s * 7.9) % twitchEvery < 0.18) frame = `${base}-twitch`;
    // blink wins over everything while it lasts
    const blinkEvery = 3.6 + s * 2.8;
    if ((t + s * 5.3) % blinkEvery < 0.14) frame = `${base}-blink`;
    if (frame !== e.frame) {
      e.frame = frame;
      e.sprite.setTexture(frame);
    }
  }

  private updateTowers(dt: number): void {
    // Overcharge burst: every tower fires at double speed while it lasts
    const rateMul = this.overchargeLeft > 0 ? OVERCHARGE_RATE_MUL : 1;
    for (const t of this.towers) {
      t.cooldown -= dt * rateMul;
      const def = kindDef(t.type);
      const stats = def.levels[Math.min(t.level, def.levels.length) - 1];
      // Glacial Prison: periodic full-freeze pulse
      if (t.type === 'glacial') {
        t.pulse -= dt;
        if (t.pulse <= 0) {
          t.pulse = EVOLVED.glacial.pulseEvery ?? 6;
          this.glacialPulse(t, stats.range);
        }
      }
      const target = this.findTarget(t, stats.range, def.canHitFlying);
      if (target) {
        const desired = Math.atan2(target.y - t.y, target.x - t.x);
        const diff = Phaser.Math.Angle.Wrap(desired - t.angle);
        t.angle += diff * Math.min(1, dt * 12);
        t.turret.setRotation(t.angle);
        if (t.cooldown <= 0) {
          this.fire(t, target);
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (p.dead) continue;

      // storm arrows fly a fixed direction, piercing every enemy they touch
      if (p.pierce !== undefined && p.dirX !== undefined && p.dirY !== undefined) {
        p.x += p.dirX * p.speed * dt;
        p.y += p.dirY * p.speed * dt;
        p.traveled = (p.traveled ?? 0) + p.speed * dt;
        p.sprite.setPosition(p.x, p.y);
        p.sprite.setRotation(Math.atan2(p.dirY, p.dirX));
        for (const e of this.enemies) {
          if (e.dead || p.hitIds!.includes(e.id)) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const rr = e.radius + 10;
          if (dx * dx + dy * dy > rr * rr) continue;
          p.hitIds!.push(e.id);
          this.damageEnemy(e, p.damage, p.source);
          this.burst(p.x, p.y, 0x80deea, 5, 80);
          p.pierce -= 1;
          if (p.pierce <= 0) break;
        }
        if ((p.pierce ?? 0) <= 0 || (p.traveled ?? 0) >= (p.maxTravel ?? 0)) {
          p.dead = true;
          p.sprite.destroy();
        }
        continue;
      }

      const target = this.enemies.find((e) => e.id === p.targetId && !e.dead);
      if (target) {
        p.lastTx = target.x;
        p.lastTy = target.y - (target.flying ? 14 : 0);
      }
      const dx = p.lastTx - p.x;
      const dy = p.lastTy - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;
      if (d <= Math.max(step, 8)) {
        // impact
        p.dead = true;
        p.sprite.destroy();
        if (p.kind === 'cannon') {
          this.explode(p.lastTx, p.lastTy, p.splash, p.damage, p.source);
        } else if (p.kind === 'demolisher') {
          // cluster shell: the big blast plus scattered bomblets
          this.explode(p.lastTx, p.lastTy, p.splash, p.damage, p.source, false);
          const n = EVOLVED.demolisher.bomblets ?? 4;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const rr = p.splash * (0.35 + Math.random() * 0.45);
            const bx = p.lastTx + Math.cos(a) * rr;
            const by = p.lastTy + Math.sin(a) * rr;
            this.time.delayedCall(90 + i * 80, () =>
              this.explode(bx, by, 44, Math.max(1, Math.round(p.damage * 0.35)), p.source, false),
            );
          }
        } else if (target) {
          if (p.slow > 0) {
            target.slowUntil = this.time.now + p.slowDur * 1000;
            target.slowPct = p.slow;
            this.burst(target.x, target.y, 0x81d4fa, 6, 70);
          }
          this.damageEnemy(target, p.damage, p.source);
          this.burst(
            p.lastTx,
            p.lastTy,
            p.kind === 'frost' || p.kind === 'glacial' ? 0x81d4fa : 0xffcc80,
            5,
            80,
          );
        } else {
          // target died mid-flight: fizzle out
          this.burst(p.x, p.y, 0xb0bec5, 4, 50);
          p.sprite.destroy();
        }
        continue;
      }
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
      p.sprite.setPosition(p.x, p.y);
      if (p.kind === 'arrow') p.sprite.setRotation(Math.atan2(dy, dx));
      if (p.kind === 'frost' || p.kind === 'glacial') p.sprite.rotation += dt * 6;
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  private drawBars(): void {
    const g = this.barGfx;
    g.clear();
    for (const e of this.enemies) {
      if (e.dead || e.hp >= e.maxHp) continue;
      const w = Math.max(24, e.radius * 2);
      const h = 4;
      const x = e.x - w / 2;
      const y = e.y - e.radius - (e.flying ? 20 : 12);
      const ratio = Math.max(0, e.hp / e.maxHp);
      g.fillStyle(0x000000, 0.55);
      g.fillRect(x - 1, y - 1, w + 2, h + 2);
      g.fillStyle(ratio > 0.6 ? 0x66bb6a : ratio > 0.3 ? 0xffca28 : 0xef5350, 1);
      g.fillRect(x, y, w * ratio, h);
    }
  }
}