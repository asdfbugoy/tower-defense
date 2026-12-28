import Phaser from 'phaser';
import { sfx } from './audio';

const FONT = 'Verdana, Geneva, sans-serif';

/** One section of the in-game "How to Play" screen: a colored header plus
 *  short, scannable lines (adapted from the README, not a verbatim dump). */
export interface HelpSection {
  title: string;
  color: string;
  lines: string[];
}

/** The help content, shared by the menu and the in-run HUD overlay. */
export const HELP_SECTIONS: HelpSection[] = [
  {
    title: 'CONTROLS',
    color: '#7986cb',
    lines: [
      '1-4 pick a tower  ·  Space start / stack wave',
      'U upgrade  ·  S sell  ·  E fuse  (selected tower)',
      'B bestiary  ·  F 2x speed  ·  M mute  ·  P pause',
      'Esc or right-click cancels placement / aiming',
      'Tap or drag cards onto the board — touch-playable.',
    ],
  },
  {
    title: 'CORE LOOP',
    color: '#7986cb',
    lines: [
      'Build towers on grass tiles beside the path.',
      'Start waves, earn gold, upgrade or sell towers.',
      'Campaign: survive all 20 waves (bosses on 10/15/20).',
      'Endless: waves scale forever — chase your best score.',
      'Some enemies arrive mutated: Swift, Bulwark, Splitter.',
    ],
  },
  {
    title: 'STACKED WAVES',
    color: '#ffab40',
    lines: [
      'Start the next wave while one is still live to stack it —',
      'parallel pressure, parallel rewards.',
      'Each depth adds +25% gold & score per wave,',
      'diminishing to +3% per wave beyond depth 20.',
      'The HUD shows the live depth and its bonus.',
    ],
  },
  {
    title: 'FUSION — EVOLVED TOWERS',
    color: '#ce93d8',
    lines: [
      'Two max-level towers of the same type fuse into one evolved',
      'form: select a maxed tower, tap Fuse (or E), then tap the',
      'glowing partner. Costs gold; the first tile is freed.',
      'Storm Bow (Archer 220g) — arrows pierce 3 enemies',
      'Demolisher (Cannon 320g) — cluster shells + 4 bomblets',
      'Glacial Prison (Frost 280g) — freezes all in range',
      'Railgun (Sniper 380g) — beam hits everything in line',
    ],
  },
  {
    title: 'ABILITIES',
    color: '#4dd0e1',
    lines: [
      'Meteor 70g / 20s — aim, then area damage; hits flyers',
      'Glacial Call 55g / 30s — slows every enemy 80% for 4s',
      'Overcharge 80g / 40s — all towers fire twice as fast',
      'Each use costs gold and starts its cooldown.',
    ],
  },
  {
    title: 'PAUSE & RECORDS',
    color: '#81c784',
    lines: [
      'P pauses; the game auto-pauses when the tab is lost.',
      'Bestiary (B): every enemy, mutant and evolution.',
      'Records persist in your browser — new bests celebrate.',
    ],
  },
];

export interface HelpOverlayOptions {
  scene: Phaser.Scene;
  /** world size of the scene the overlay covers */
  W: number;
  H: number;
  /** world units per CSS pixel (portrait supersample; 1 in landscape) */
  u: number;
  /** small line under the title (how it closes, what keeps running) */
  note: string;
  /** render depth; default 120 (above the bestiary's 110) */
  depth?: number;
  /** called by the × close button */
  onClose: () => void;
}

/**
 * Build the scrollable "How to Play" overlay for a scene. The caller owns
 * visibility (`setVisible`); the overlay starts hidden. Content is masked to
 * the panel and scrolls with the mouse wheel or a touch/mouse drag when it
 * overflows. The full-screen dim is interactive so taps never reach the board
 * behind it (same pattern as the bestiary). Listeners are removed and the
 * mask graphics destroyed on scene shutdown.
 */
export function buildHelpOverlay(opts: HelpOverlayOptions): Phaser.GameObjects.Container {
  const { scene, W, H, u, note } = opts;
  const depth = opts.depth ?? 120;

  const panelW = Math.min(920 * u, W - 16 * u);
  const panelH = Math.min(680 * u, H - 20 * u);
  const x0 = W / 2 - panelW / 2;
  const y0 = H / 2 - panelH / 2;

  const objs: Phaser.GameObjects.GameObject[] = [];

  // interactive dim: swallows taps so nothing behind the overlay reacts
  objs.push(scene.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.78).setInteractive());
  objs.push(
    scene.add
      .rectangle(W / 2, H / 2, panelW, panelH, 0x141c2e, 0.98)
      .setStrokeStyle(2 * u, 0x2c3e5d),
  );

  // title + close note
  objs.push(
    scene.add
      .text(W / 2, y0 + 16 * u, 'HOW TO PLAY', {
        fontFamily: FONT,
        fontSize: `${Math.round(26 * u)}px`,
        fontStyle: 'bold',
        color: '#ffd54f',
      })
      .setOrigin(0.5, 0),
  );
  objs.push(
    scene.add
      .text(W / 2, y0 + 48 * u, note, {
        fontFamily: FONT,
        fontSize: `${Math.round(11.5 * u)}px`,
        color: '#8fa1c0',
      })
      .setOrigin(0.5, 0),
  );

  // visible × close button (≥44px touch target), same style as the bestiary's
  const closeSize = 44 * u;
  const closeRect = scene.add
    .rectangle(x0 + panelW - closeSize / 2 - 10 * u, y0 + 10 * u + closeSize / 2, closeSize, closeSize, 0x37474f)
    .setStrokeStyle(2, 0x0d1321)
    .setInteractive({ useHandCursor: true });
  const closeText = scene.add
    .text(x0 + panelW - closeSize / 2 - 10 * u, y0 + 10 * u + closeSize / 2, '×', {
      fontFamily: FONT,
      fontSize: `${Math.round(26 * u)}px`,
      fontStyle: 'bold',
      color: '#ffffff',
    })
    .setOrigin(0.5);
  closeRect.on('pointerover', () => closeRect.setFillStyle(0x455a64));
  closeRect.on('pointerout', () => closeRect.setFillStyle(0x37474f));
  closeRect.on('pointerdown', () => {
    sfx.unlock();
    sfx.click();
    opts.onClose();
  });
  objs.push(closeRect, closeText);

  // ---- scrollable content ---------------------------------------------------

  const padX = 28 * u;
  const contentX = x0 + padX;
  const contentW = panelW - 2 * padX;
  const contentTop = y0 + 74 * u;
  const viewportBottom = y0 + panelH - 26 * u;
  const viewportH = viewportBottom - contentTop;

  const content = scene.add.container(contentX, contentTop);
  let y = 0;
  for (const sec of HELP_SECTIONS) {
    const head = scene.add.text(0, y, sec.title, {
      fontFamily: FONT,
      fontSize: `${Math.round(13 * u)}px`,
      fontStyle: 'bold',
      color: sec.color,
    });
    content.add(head);
    y += 21 * u;
    for (const line of sec.lines) {
      const t = scene.add.text(0, y, line, {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * u)}px`,
        color: '#b0bec5',
        wordWrap: { width: contentW },
        lineSpacing: 2 * u,
      });
      content.add(t);
      y += t.height + 5 * u;
    }
    y += 11 * u; // gap between sections
  }
  const contentH = y;

  // footer affordance only when the content actually overflows
  if (contentH > viewportH) {
    objs.push(
      scene.add
        .text(W / 2, y0 + panelH - 14 * u, 'drag or scroll to read more', {
          fontFamily: FONT,
          fontSize: `${Math.round(10 * u)}px`,
          color: '#5c6b8a',
        })
        .setOrigin(0.5, 1),
    );
  }

  // mask clips the content to the panel viewport while it scrolls
  const maskGfx = scene.make.graphics();
  maskGfx.fillRect(x0 + 4 * u, contentTop, panelW - 8 * u, viewportH);
  const mask = maskGfx.createGeometryMask();
  content.setMask(mask);

  const container = scene.add.container(0, 0, [...objs, content]).setDepth(depth);
  container.setVisible(false);

  // ---- scroll state (wheel + drag, clamped to the content) ------------------

  const minScroll = Math.min(0, viewportH - contentH);
  let scroll = 0;
  let dragging = false;
  let dragStartY = 0;
  let scrollAtStart = 0;
  const apply = (): void => {
    content.y = contentTop + scroll;
  };
  const clampScroll = (v: number): number => Math.max(minScroll, Math.min(0, v));

  const onWheel = (
    _pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ): void => {
    if (!container.visible) return;
    scroll = clampScroll(scroll - dy * u);
    apply();
  };
  const onDown = (pointer: Phaser.Input.Pointer): void => {
    if (!container.visible) return;
    dragging = true;
    dragStartY = pointer.y;
    scrollAtStart = scroll;
  };
  const onMove = (pointer: Phaser.Input.Pointer): void => {
    if (!dragging || !container.visible) return;
    scroll = clampScroll(scrollAtStart + (pointer.y - dragStartY));
    apply();
  };
  const onUp = (): void => {
    dragging = false;
  };

  scene.input.on('wheel', onWheel);
  scene.input.on('pointerdown', onDown);
  scene.input.on('pointermove', onMove);
  scene.input.on('pointerup', onUp);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.input.off('wheel', onWheel);
    scene.input.off('pointerdown', onDown);
    scene.input.off('pointermove', onMove);
    scene.input.off('pointerup', onUp);
    maskGfx.destroy();
  });

  return container;
}