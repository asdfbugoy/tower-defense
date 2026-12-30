import Phaser from 'phaser';
import type { ThemeName } from './theme';

/**
 * Generates every texture the game uses at boot with Phaser Graphics,
 * so the game ships with zero binary assets.
 *
 * The theme picks which art the shared texture keys are drawn with: "cat"
 * (default) re-skins enemies, towers and projectiles as cats with light
 * terrain accents, "classic" keeps the original look. Shared UI icons
 * (particles, HUD glyphs, ability icons, mutant badges) are identical in
 * both themes, and both themes define exactly the same key set, so scenes
 * and game code never branch on the theme.
 */
export function buildTextures(scene: Phaser.Scene, theme: ThemeName = 'cat'): void {
  const g = scene.make.graphics();
  const tex = (key: string, w: number, h: number, draw: () => void): void => {
    // generateTexture draws onto an existing canvas without clearing it, so
    // a theme rebuild (menu toggle) must drop the old texture first
    if (scene.textures.exists(key)) scene.textures.remove(key);
    g.clear();
    draw();
    g.generateTexture(key, w, h);
  };

  // ---- particles / fx ------------------------------------------------------

  tex('spark', 10, 10, () => {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(5, 5, 4);
  });

  tex('soft', 16, 16, () => {
    g.fillStyle(0xffffff, 0.45);
    g.fillCircle(8, 8, 7);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(8, 8, 4);
  });

  tex('ring', 64, 64, () => {
    g.lineStyle(5, 0xffffff, 1);
    g.strokeCircle(32, 32, 27);
  });

  tex('shadow', 48, 20, () => {
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(24, 10, 44, 16);
  });

  tex('pip', 8, 8, () => {
    g.fillStyle(0xffd54f, 1);
    g.fillCircle(4, 4, 3.4);
    g.lineStyle(1, 0x8a6d1a, 1);
    g.strokeCircle(4, 4, 3.4);
  });

  // ---- HUD icons ------------------------------------------------------------

  tex('coin', 22, 22, () => {
    g.fillStyle(0xf4c430, 1);
    g.fillCircle(11, 11, 9.5);
    g.lineStyle(2, 0x9c7a1c, 1);
    g.strokeCircle(11, 11, 9.5);
    g.fillStyle(0xffe082, 1);
    g.fillCircle(11, 11, 5);
  });

  tex('heart', 22, 20, () => {
    g.fillStyle(0xef5350, 1);
    g.fillCircle(7, 7, 6);
    g.fillCircle(15, 7, 6);
    g.fillTriangle(1.5, 9, 20.5, 9, 11, 19);
  });

  tex('flag', 18, 20, () => {
    g.lineStyle(2, 0xcfd8dc, 1);
    g.beginPath();
    g.moveTo(4, 2);
    g.lineTo(4, 18);
    g.strokePath();
    g.fillStyle(0x42a5f5, 1);
    g.fillTriangle(5, 3, 16, 6.5, 5, 10);
  });

  tex('book', 24, 22, () => {
    // open book / field-guide glyph for the bestiary button
    g.fillStyle(0x4e342e, 1);
    g.fillRoundedRect(0.5, 2.5, 23, 18, 3);
    // pages
    g.fillStyle(0xfff3e0, 1);
    g.fillRoundedRect(2.5, 4.5, 9, 14, 2);
    g.fillRoundedRect(12.5, 4.5, 9, 14, 2);
    // spine
    g.fillStyle(0x3e2723, 1);
    g.fillRect(11.4, 4.5, 1.2, 14);
    // text lines
    g.lineStyle(1, 0xbcaaa4, 1);
    g.beginPath();
    g.moveTo(4.5, 8);
    g.lineTo(9.5, 8);
    g.moveTo(4.5, 11);
    g.lineTo(9.5, 11);
    g.moveTo(4.5, 14);
    g.lineTo(9.5, 14);
    g.moveTo(14.5, 8);
    g.lineTo(19.5, 8);
    g.moveTo(14.5, 11);
    g.lineTo(19.5, 11);
    g.moveTo(14.5, 14);
    g.lineTo(19.5, 14);
    g.strokePath();
  });

  tex('pause', 20, 20, () => {
    // two-bar pause glyph (white reads on the dark HUD buttons)
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(3.5, 2.5, 4.6, 15, 1.6);
    g.fillRoundedRect(11.9, 2.5, 4.6, 15, 1.6);
  });

  tex('play', 20, 20, () => {
    // play triangle: the pause button's glyph while the game is paused
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(5.5, 2.5, 5.5, 17.5, 17, 10);
  });

  tex('star', 22, 22, () => {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 9.5 : 4.2;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push({ x: 11 + Math.cos(a) * r, y: 11 + Math.sin(a) * r });
    }
    g.fillStyle(0xffd54f, 1);
    g.fillPoints(pts, true);
    g.lineStyle(1.5, 0x9c7a1c, 1);
    g.strokePoints(pts, true);
  });

  // ---- ability icons (white glyphs read on the dark HUD buttons) -------------

  tex('icon-meteor', 22, 22, () => {
    // falling rock with a fiery trail
    g.lineStyle(2.5, 0xff8a65, 0.9);
    g.beginPath();
    g.moveTo(3, 3);
    g.lineTo(12, 12);
    g.strokePath();
    g.lineStyle(2, 0xffcc80, 0.8);
    g.beginPath();
    g.moveTo(7, 3);
    g.lineTo(13, 9);
    g.strokePath();
    g.fillStyle(0xbf360c, 1);
    g.fillCircle(15, 15, 5.5);
    g.fillStyle(0xff7043, 1);
    g.fillCircle(14, 14, 3.4);
    g.fillStyle(0xffd54f, 1);
    g.fillCircle(13.4, 13.4, 1.5);
  });

  tex('icon-glacial', 22, 22, () => {
    // six-spoke snowflake
    g.lineStyle(2, 0xe1f5fe, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.beginPath();
      g.moveTo(11 - Math.cos(a) * 8, 11 - Math.sin(a) * 8);
      g.lineTo(11 + Math.cos(a) * 8, 11 + Math.sin(a) * 8);
      g.strokePath();
    }
    g.fillStyle(0x81d4fa, 1);
    g.fillCircle(11, 11, 3);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(11, 11, 1.4);
  });

  tex('icon-overcharge', 22, 22, () => {
    // lightning bolt
    g.fillStyle(0xffd54f, 1);
    g.fillPoints(
      [
        { x: 12.5, y: 1.5 },
        { x: 4.5, y: 12.5 },
        { x: 10, y: 12.5 },
        { x: 8.5, y: 20.5 },
        { x: 17.5, y: 8.5 },
        { x: 11.5, y: 8.5 },
      ],
      true,
    );
    g.lineStyle(1, 0x9c7a1c, 1);
    g.strokePoints(
      [
        { x: 12.5, y: 1.5 },
        { x: 4.5, y: 12.5 },
        { x: 10, y: 12.5 },
        { x: 8.5, y: 20.5 },
        { x: 17.5, y: 8.5 },
        { x: 11.5, y: 8.5 },
      ],
      true,
    );
  });

  // ---- mutant badges (float above mutated enemies) --------------------------
  // Each badge is drawn dark-underlay + bright fill so it reads on any terrain.

  tex('badge-swift', 20, 14, () => {
    // dark backing
    g.fillStyle(0x2a0a33, 0.95);
    g.fillTriangle(0.5, 0, 10.5, 7, 0.5, 14);
    g.fillTriangle(8.5, 0, 18.5, 7, 8.5, 14);
    // twin speed chevrons
    g.fillStyle(0xe040fb, 1);
    g.fillTriangle(2.5, 2, 9, 7, 2.5, 12);
    g.fillTriangle(10.5, 2, 17, 7, 10.5, 12);
  });

  tex('badge-bulwark', 16, 16, () => {
    // dark backing
    g.fillStyle(0x2b1d05, 0.95);
    g.fillRoundedRect(0.5, 0, 15, 10, 4);
    g.fillTriangle(0.5, 8, 15.5, 8, 8, 15.8);
    // amber shield
    g.fillStyle(0xffab00, 1);
    g.fillRoundedRect(2, 1.5, 12, 8, 3);
    g.fillTriangle(2, 8, 14, 8, 8, 14.5);
    // highlight stripe
    g.fillStyle(0xffd54f, 1);
    g.fillRect(6.9, 3, 2.2, 7.5);
  });

  tex('badge-splitter', 22, 16, () => {
    // dark backing
    g.fillStyle(0x062a33, 0.95);
    g.fillCircle(6.5, 8, 6);
    g.fillCircle(16, 4, 4.4);
    g.fillCircle(16, 12, 4.4);
    // cyan cell splitting into two daughter cells
    g.fillStyle(0x00e5ff, 1);
    g.fillCircle(6.5, 8, 4.5);
    g.fillCircle(16, 4, 2.8);
    g.fillCircle(16, 12, 2.8);
  });

  // ---- theme art: enemies, towers, projectiles -------------------------------

  if (theme === 'cat') {
    catThemeArt(g, tex);
  } else {
    classicThemeArt(g, tex);
  }

  g.destroy();
}

type TexFn = (key: string, w: number, h: number, draw: () => void) => void;

/** Idle-animation poses for the cat-theme enemies: the base frame plus the
 *  tail swish, blink and ear twitch variants the Game scene swaps in. */
type CatPose = 'base' | 'tail' | 'blink' | 'twitch';

const CAT_POSES: readonly CatPose[] = ['base', 'tail', 'blink', 'twitch'];

/** The original (pre-cat-theme) enemy, tower and projectile art. */
function classicThemeArt(g: Phaser.GameObjects.Graphics, tex: TexFn): void {
  // ---- enemies --------------------------------------------------------------

  tex('enemy-normal', 34, 34, () => {
    g.fillStyle(0x2e7d32, 1);
    g.fillCircle(17, 17, 15);
    g.fillStyle(0x66bb6a, 1);
    g.fillCircle(17, 17, 12.5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(12.5, 14, 3.4);
    g.fillCircle(21.5, 14, 3.4);
    g.fillStyle(0x1b1b1b, 1);
    g.fillCircle(13.5, 14.5, 1.6);
    g.fillCircle(22.5, 14.5, 1.6);
  });

  tex('enemy-fast', 36, 26, () => {
    g.fillStyle(0xf57f17, 1);
    g.fillTriangle(2, 4, 12, 13, 2, 22);
    g.fillStyle(0xf9a825, 1);
    g.fillEllipse(19, 13, 30, 20);
    g.fillStyle(0xffd54f, 1);
    g.fillEllipse(19, 13, 25, 15);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(23, 10, 3);
    g.fillCircle(23, 16, 3);
    g.fillStyle(0x1b1b1b, 1);
    g.fillCircle(24, 10, 1.4);
    g.fillCircle(24, 16, 1.4);
  });

  tex('enemy-tank', 38, 32, () => {
    g.fillStyle(0x37474f, 1);
    g.fillRoundedRect(2, 4, 34, 24, 6);
    g.fillStyle(0x78909c, 1);
    g.fillRoundedRect(5, 7, 28, 18, 4);
    g.lineStyle(2, 0x455a64, 1);
    g.beginPath();
    g.moveTo(14, 7);
    g.lineTo(14, 25);
    g.moveTo(22, 7);
    g.lineTo(22, 25);
    g.strokePath();
    g.fillStyle(0xff7043, 1);
    g.fillRect(26, 12, 6, 8);
    g.fillStyle(0x263238, 1);
    g.fillCircle(8, 10, 1.6);
    g.fillCircle(8, 22, 1.6);
    g.fillCircle(31, 10, 1.6);
    g.fillCircle(31, 22, 1.6);
  });

  tex('enemy-flying', 40, 30, () => {
    // wings
    g.fillStyle(0x7b1fa2, 0.95);
    g.fillTriangle(2, 2, 18, 13, 12, 27);
    g.fillTriangle(38, 2, 22, 13, 28, 27);
    // body
    g.fillStyle(0x9c27b0, 1);
    g.fillEllipse(20, 15, 22, 17);
    g.fillStyle(0xba68c8, 1);
    g.fillEllipse(20, 15, 17, 12);
    // eyes
    g.fillStyle(0xffffff, 1);
    g.fillCircle(17, 13, 3);
    g.fillCircle(24, 13, 3);
    g.fillStyle(0x1b1b1b, 1);
    g.fillCircle(18, 13.5, 1.5);
    g.fillCircle(25, 13.5, 1.5);
  });

  tex('enemy-boss', 72, 72, () => {
    // spikes
    g.fillStyle(0x7f0000, 1);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x1 = 36 + Math.cos(a - 0.18) * 24;
      const y1 = 36 + Math.sin(a - 0.18) * 24;
      const x2 = 36 + Math.cos(a + 0.18) * 24;
      const y2 = 36 + Math.sin(a + 0.18) * 24;
      const x3 = 36 + Math.cos(a) * 35;
      const y3 = 36 + Math.sin(a) * 35;
      g.fillTriangle(x1, y1, x2, y2, x3, y3);
    }
    g.fillStyle(0xb71c1c, 1);
    g.fillCircle(36, 36, 27);
    g.fillStyle(0xe53935, 1);
    g.fillCircle(36, 36, 22);
    // angry eyes
    g.fillStyle(0xffcdd2, 1);
    g.fillCircle(28, 32, 5);
    g.fillCircle(44, 32, 5);
    g.fillStyle(0x1b1b1b, 1);
    g.fillCircle(29.5, 33, 2.2);
    g.fillCircle(45.5, 33, 2.2);
    g.fillStyle(0x7f0000, 1);
    g.fillTriangle(22, 24, 33, 28, 22, 29);
    g.fillTriangle(50, 24, 39, 28, 50, 29);
    // mouth
    g.fillStyle(0x7f0000, 1);
    g.fillRoundedRect(28, 44, 16, 5, 2);
  });

  // ---- towers ---------------------------------------------------------------

  tex('tower-base', 50, 50, () => {
    g.fillStyle(0x455a64, 1);
    g.fillRoundedRect(1, 1, 48, 48, 10);
    g.fillStyle(0x78909c, 1);
    g.fillRoundedRect(4, 4, 42, 42, 8);
    g.fillStyle(0x90a4ae, 1);
    g.fillCircle(25, 25, 16);
    g.lineStyle(2, 0x546e7a, 1);
    g.strokeCircle(25, 25, 16);
  });

  tex('turret-arrow', 40, 40, () => {
    g.fillStyle(0x5d4037, 1);
    g.fillCircle(20, 20, 12);
    g.fillStyle(0x8d6e63, 1);
    g.fillCircle(20, 20, 9);
    // bow limb facing right
    g.lineStyle(3, 0x4e342e, 1);
    g.beginPath();
    g.arc(18, 20, 13, -Math.PI * 0.42, Math.PI * 0.42);
    g.strokePath();
    // bowstring
    g.lineStyle(1.5, 0xd7ccc8, 1);
    g.beginPath();
    g.moveTo(27, 12.5);
    g.lineTo(27, 27.5);
    g.strokePath();
    // arrow
    g.lineStyle(2.5, 0x3e2723, 1);
    g.beginPath();
    g.moveTo(14, 20);
    g.lineTo(30, 20);
    g.strokePath();
    g.fillStyle(0x3e2723, 1);
    g.fillTriangle(30, 16.5, 30, 23.5, 36, 20);
  });

  tex('turret-cannon', 44, 44, () => {
    g.fillStyle(0x37474f, 1);
    g.fillCircle(20, 22, 13);
    g.fillStyle(0x546e7a, 1);
    g.fillCircle(20, 22, 10);
    // barrel facing right
    g.fillStyle(0x263238, 1);
    g.fillRect(20, 17, 20, 10);
    g.fillStyle(0x37474f, 1);
    g.fillRect(36, 15.5, 5, 13);
    g.fillStyle(0x263238, 1);
    g.fillCircle(20, 22, 5);
  });

  tex('turret-frost', 40, 40, () => {
    // crystal diamond
    g.fillStyle(0x0288d1, 1);
    g.fillTriangle(20, 3, 35, 20, 20, 37);
    g.fillTriangle(20, 3, 5, 20, 20, 37);
    g.fillStyle(0x4fc3f7, 1);
    g.fillTriangle(20, 8, 30, 20, 20, 32);
    g.fillTriangle(20, 8, 10, 20, 20, 32);
    g.fillStyle(0xb3e5fc, 1);
    g.fillTriangle(20, 13, 25, 20, 20, 27);
    g.fillTriangle(20, 13, 15, 20, 20, 27);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(20, 20, 3.4);
  });

  tex('turret-sniper', 48, 40, () => {
    g.fillStyle(0x455a64, 1);
    g.fillCircle(16, 20, 11);
    g.fillStyle(0x78909c, 1);
    g.fillCircle(16, 20, 8);
    // long barrel facing right
    g.fillStyle(0x37474f, 1);
    g.fillRect(16, 17.5, 28, 5);
    g.fillStyle(0x263238, 1);
    g.fillRect(41, 16, 5, 8);
    // scope
    g.fillStyle(0x263238, 1);
    g.fillRoundedRect(16, 8, 12, 5, 2);
    g.fillStyle(0xef5350, 1);
    g.fillCircle(26.5, 10.5, 1.6);
  });

  // ---- evolved turrets (fusion fourth forms: distinct silhouette + tint) -----

  tex('turret-storm', 44, 44, () => {
    // doubled storm bow: two arcs + crackling bolt arrow, cyan/gold
    g.fillStyle(0x006064, 1);
    g.fillCircle(20, 22, 13);
    g.fillStyle(0x00838f, 1);
    g.fillCircle(20, 22, 10);
    g.lineStyle(3, 0x26c6da, 1);
    g.beginPath();
    g.arc(18, 22, 14, -Math.PI * 0.46, Math.PI * 0.46);
    g.strokePath();
    g.lineStyle(2, 0x80deea, 0.95);
    g.beginPath();
    g.arc(21, 22, 11, -Math.PI * 0.42, Math.PI * 0.42);
    g.strokePath();
    // bowstring
    g.lineStyle(1.5, 0xe0f7fa, 1);
    g.beginPath();
    g.moveTo(29, 13);
    g.lineTo(29, 31);
    g.strokePath();
    // bolt arrow with a crackle
    g.lineStyle(2.5, 0xffd54f, 1);
    g.beginPath();
    g.moveTo(13, 22);
    g.lineTo(30, 22);
    g.strokePath();
    g.fillStyle(0xffd54f, 1);
    g.fillTriangle(30, 18, 30, 26, 37, 22);
    g.lineStyle(1.5, 0xfff176, 0.9);
    g.beginPath();
    g.moveTo(16, 18);
    g.lineTo(19, 22);
    g.lineTo(16, 26);
    g.strokePath();
  });

  tex('turret-demolisher', 48, 44, () => {
    // wide mortar drum with twin stubby barrels, hot orange accents
    g.fillStyle(0x4e342e, 1);
    g.fillCircle(18, 24, 14);
    g.fillStyle(0x6d4c41, 1);
    g.fillCircle(18, 24, 11);
    // ammo drum
    g.fillStyle(0x3e2723, 1);
    g.fillCircle(18, 24, 6);
    g.fillStyle(0xff8a65, 1);
    g.fillCircle(18, 24, 3);
    // twin barrels facing right
    g.fillStyle(0x263238, 1);
    g.fillRect(18, 14, 24, 7);
    g.fillRect(18, 25, 24, 7);
    g.fillStyle(0x455a64, 1);
    g.fillRect(38, 12.5, 6, 10);
    g.fillRect(38, 23.5, 6, 10);
    // muzzle glow
    g.fillStyle(0xff7043, 1);
    g.fillCircle(43, 17.5, 2.2);
    g.fillCircle(43, 28.5, 2.2);
  });

  tex('turret-glacial', 44, 44, () => {
    // ice prison: big crystal sealed inside a frozen ring
    g.lineStyle(3, 0x0277bd, 0.9);
    g.strokeCircle(22, 22, 17);
    g.lineStyle(1.5, 0x81d4fa, 0.9);
    g.strokeCircle(22, 22, 13.5);
    // ring spikes
    g.fillStyle(0x4fc3f7, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const cx = 22 + Math.cos(a) * 17;
      const cy = 22 + Math.sin(a) * 17;
      g.fillTriangle(
        cx - 2.5,
        cy - 2.5,
        cx + 2.5,
        cy - 2.5,
        cx + Math.cos(a) * 4,
        cy + Math.sin(a) * 4,
      );
    }
    // central crystal
    g.fillStyle(0x0288d1, 1);
    g.fillTriangle(22, 8, 32, 22, 22, 36);
    g.fillTriangle(22, 8, 12, 22, 22, 36);
    g.fillStyle(0x4fc3f7, 1);
    g.fillTriangle(22, 12, 28, 22, 22, 32);
    g.fillTriangle(22, 12, 16, 22, 22, 32);
    g.fillStyle(0xe1f5fe, 1);
    g.fillCircle(22, 22, 3.2);
  });

  tex('turret-railgun', 52, 40, () => {
    // railgun: twin rails with glow coils, violet energy
    g.fillStyle(0x311b92, 1);
    g.fillCircle(14, 20, 12);
    g.fillStyle(0x4527a0, 1);
    g.fillCircle(14, 20, 9);
    // twin rails facing right
    g.fillStyle(0x1a1033, 1);
    g.fillRect(12, 13, 34, 4);
    g.fillRect(12, 23, 34, 4);
    // coils
    g.fillStyle(0xb388ff, 1);
    g.fillRect(22, 12, 3.5, 16);
    g.fillRect(31, 12, 3.5, 16);
    g.fillRect(40, 12, 3.5, 16);
    // energy charge at the muzzle
    g.fillStyle(0xd1c4e9, 1);
    g.fillCircle(47, 20, 3.4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(47, 20, 1.6);
    // power cell
    g.fillStyle(0x7c4dff, 1);
    g.fillCircle(14, 20, 4);
  });

  // ---- projectiles -----------------------------------------------------------

  tex('proj-arrow', 14, 6, () => {
    g.fillStyle(0x5d4037, 1);
    g.fillRect(0, 2, 10, 2);
    g.fillStyle(0x3e2723, 1);
    g.fillTriangle(9, 0, 9, 6, 14, 3);
  });

  tex('proj-shell', 10, 10, () => {
    g.fillStyle(0x263238, 1);
    g.fillCircle(5, 5, 4.5);
    g.fillStyle(0x546e7a, 1);
    g.fillCircle(4, 4, 2);
  });

  tex('proj-frost', 10, 10, () => {
    g.fillStyle(0x81d4fa, 1);
    g.fillCircle(5, 5, 4);
    g.fillStyle(0xe1f5fe, 1);
    g.fillCircle(5, 5, 2);
  });

  tex('proj-bolt', 16, 6, () => {
    // storm arrow: gold bolt with a cyan crackle trail
    g.fillStyle(0x26c6da, 1);
    g.fillRect(0, 2, 9, 2);
    g.fillStyle(0xffd54f, 1);
    g.fillTriangle(8, 0, 8, 6, 16, 3);
  });

  tex('proj-cluster', 12, 12, () => {
    // demolisher bomblet: hot orange shell
    g.fillStyle(0x4e342e, 1);
    g.fillCircle(6, 6, 5.5);
    g.fillStyle(0xff8a65, 1);
    g.fillCircle(6, 6, 3.5);
    g.fillStyle(0xffd54f, 1);
    g.fillCircle(5, 5, 1.5);
  });
}

/**
 * The cat look: every enemy, tower and projectile re-skin as a cat, keeping
 * each type's silhouette and texture size so gameplay feel is unchanged.
 * Shared UI icons and mutant badges are not touched here.
 */
function catThemeArt(g: Phaser.GameObjects.Graphics, tex: TexFn): void {
  // ---- enemies: the cat invaders ---------------------------------------------
  //
  // Each cat enemy is drawn in four poses at the exact same texture size: the
  // base frame plus idle-animation variants (tail swish, blink, ear twitch)
  // that the Game scene swaps in on per-enemy timers. Coats follow the
  // captain's real cats — orange tabbies, calicos (white with orange and
  // black patches), and white cats with ginger caps — while every silhouette
  // and texture size matches the classic theme one-for-one.

  const catEnemy = (
    key: string,
    w: number,
    h: number,
    draw: (pose: CatPose) => void,
  ): void => {
    for (const pose of CAT_POSES) {
      tex(pose === 'base' ? key : `${key}-${pose}`, w, h, () => draw(pose));
    }
  };

  /** Happy closed eye: a small downward curve where an open eye would be. */
  const closedEye = (x: number, y: number, r: number): void => {
    g.lineStyle(1.4, 0x1b1b1b, 1);
    g.beginPath();
    g.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.85);
    g.strokePath();
  };

  catEnemy('enemy-normal', 34, 34, (pose) => {
    // Kitten: round orange tabby with crown + cheek stripes, same readable
    // circle silhouette as the classic grunt
    // tail: curled at the right in the base frame, swished left in "tail"
    g.lineStyle(3, 0xe65100, 1);
    g.beginPath();
    if (pose === 'tail') {
      g.arc(7, 27, 5, Math.PI - 1.4, Math.PI + 0.3);
    } else {
      g.arc(27, 27, 5, -0.3, 1.4);
    }
    g.strokePath();
    g.fillStyle(0xffcc80, 1);
    g.fillCircle(pose === 'tail' ? 6.1 : 27.9, pose === 'tail' ? 32 : 31.9, 1.7);
    // ears
    g.fillStyle(0xe65100, 1);
    g.fillTriangle(6, 12, 10, 1, 16, 8);
    if (pose === 'twitch') {
      // right ear flicked outward
      g.fillTriangle(28, 12, 26.5, 1.5, 19, 7);
    } else {
      g.fillTriangle(28, 12, 24, 1, 18, 8);
    }
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(8.5, 9.5, 10.5, 3.5, 14, 7.5);
    if (pose !== 'twitch') g.fillTriangle(25.5, 9.5, 23.5, 3.5, 20, 7.5);
    // body
    g.fillStyle(0xe65100, 1);
    g.fillCircle(17, 19, 14);
    g.fillStyle(0xff9800, 1);
    g.fillCircle(17, 19, 11.5);
    // tabby stripes: crown mark + cheek lines
    g.lineStyle(1.8, 0xe65100, 0.95);
    g.beginPath();
    g.moveTo(13.5, 8.5);
    g.lineTo(13, 12);
    g.moveTo(17, 7.5);
    g.lineTo(17, 11.5);
    g.moveTo(20.5, 8.5);
    g.lineTo(21, 12);
    g.moveTo(6.5, 17.5);
    g.lineTo(9.5, 18);
    g.moveTo(6, 21);
    g.lineTo(9, 21);
    g.moveTo(27.5, 17.5);
    g.lineTo(24.5, 18);
    g.moveTo(28, 21);
    g.lineTo(25, 21);
    g.strokePath();
    // muzzle patch
    g.fillStyle(0xffcc80, 1);
    g.fillEllipse(17, 23, 12, 9);
    // eyes
    if (pose === 'blink') {
      closedEye(12.5, 16, 2.4);
      closedEye(21.5, 16, 2.4);
    } else {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(12.5, 16, 3.2);
      g.fillCircle(21.5, 16, 3.2);
      g.fillStyle(0x1b1b1b, 1);
      g.fillCircle(13.3, 16.4, 1.5);
      g.fillCircle(22.3, 16.4, 1.5);
    }
    // nose
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(15.4, 21.2, 18.6, 21.2, 17, 23.2);
    // whiskers
    g.lineStyle(1, 0x5d4037, 0.8);
    g.beginPath();
    g.moveTo(4, 20);
    g.lineTo(10, 21);
    g.moveTo(4, 24);
    g.lineTo(10, 23.5);
    g.moveTo(30, 20);
    g.lineTo(24, 21);
    g.moveTo(30, 24);
    g.lineTo(24, 23.5);
    g.strokePath();
  });

  catEnemy('enemy-fast', 36, 26, (pose) => {
    // Zoomie: white cat with a ginger cap mid-sprint, ginger tail up at the
    // rear (swished down in the "tail" frame)
    g.fillStyle(0xfb8c00, 1);
    if (pose === 'tail') {
      g.fillTriangle(1, 13, 9, 12, 2, 23);
    } else {
      g.fillTriangle(1, 2, 9, 11, 2, 15);
    }
    // body: white with a ginger cap and a lighter ginger back spot
    g.fillStyle(0xf5f5f5, 1);
    g.fillEllipse(18, 14, 28, 17);
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(18, 14, 23, 12.5);
    g.fillStyle(0xffcc80, 1);
    g.fillEllipse(13, 9.5, 9, 5.5);
    g.fillStyle(0xffb74d, 1);
    g.fillEllipse(27, 8, 11, 6.5);
    // ears: ginger
    g.fillStyle(0xfb8c00, 1);
    g.fillTriangle(22, 8, 25, 1, 28, 8);
    if (pose === 'twitch') {
      g.fillTriangle(28, 8, 32.5, 3, 33, 9);
    } else {
      g.fillTriangle(28, 8, 31, 2, 33, 9);
    }
    // eyes (a faint ring keeps the white sclera readable on the white head)
    if (pose === 'blink') {
      closedEye(26, 12, 2.1);
      closedEye(31.5, 12.5, 2);
    } else {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(26, 12, 2.8);
      g.fillCircle(31.5, 12.5, 2.6);
      g.lineStyle(0.8, 0xbdbdbd, 0.9);
      g.strokeCircle(26, 12, 2.8);
      g.strokeCircle(31.5, 12.5, 2.6);
      g.fillStyle(0x1b1b1b, 1);
      g.fillCircle(26.8, 12.3, 1.3);
      g.fillCircle(32.2, 12.7, 1.2);
    }
    // nose
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(28, 16, 30.5, 16, 29.2, 17.6);
  });

  catEnemy('enemy-tank', 38, 32, (pose) => {
    // Chonker: broad fluffy calico — white with an orange and a black patch,
    // same rounded-rect silhouette as the classic juggernaut
    // head-fluff tuft between the ears
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(15.5, 7, 19, 2, 22.5, 7);
    // ears: ginger on the orange side, black on the black side
    g.fillStyle(0xffb74d, 1);
    g.fillTriangle(7, 10, 10, 1, 15, 8);
    g.fillStyle(0x37474f, 1);
    if (pose === 'twitch') {
      g.fillTriangle(31, 10, 29.5, 2, 22, 7);
    } else {
      g.fillTriangle(31, 10, 28, 1, 23, 8);
    }
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(9, 8, 10.5, 3.5, 13, 7);
    // body: white with calico patches
    g.fillStyle(0xeceff1, 1);
    g.fillRoundedRect(2, 5, 34, 25, 8);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(5, 8, 28, 20, 6);
    g.fillStyle(0xffb74d, 1);
    g.fillEllipse(11, 13, 12, 10);
    g.fillStyle(0x37474f, 1);
    g.fillEllipse(27, 12, 11, 9);
    g.fillStyle(0xffcc80, 1);
    g.fillEllipse(28, 24, 7, 5);
    // tail: ginger nub tucked right in the base frame, swished left in "tail"
    g.lineStyle(3, 0xffb74d, 1);
    g.beginPath();
    if (pose === 'tail') {
      g.arc(7, 26, 4, Math.PI - 1.2, Math.PI + 0.4);
    } else {
      g.arc(31, 26, 4, -0.4, 1.2);
    }
    g.strokePath();
    // unimpressed eyes
    if (pose === 'blink') {
      closedEye(13, 15, 2.2);
      closedEye(25, 15, 2.2);
    } else {
      g.fillStyle(0xffee58, 1);
      g.fillCircle(13, 15, 2.6);
      g.fillCircle(25, 15, 2.6);
      g.fillStyle(0x1b1b1b, 1);
      g.fillCircle(13.6, 15.3, 1.3);
      g.fillCircle(25.6, 15.3, 1.3);
    }
    // nose
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(17.4, 19, 20.6, 19, 19, 20.8);
  });

  catEnemy('enemy-flying', 40, 30, (pose) => {
    // Batcat: tortoiseshell flying cat — dark base mottled with ginger and
    // amber — bat wings kept from the classic shrieker
    // wings
    g.fillStyle(0x4e342e, 0.95);
    g.fillTriangle(2, 2, 18, 13, 12, 27);
    g.fillTriangle(38, 2, 22, 13, 28, 27);
    // tail flick below the body (mirrored in the "tail" frame)
    g.lineStyle(2.5, 0x3e2723, 1);
    g.beginPath();
    if (pose === 'tail') {
      g.arc(28, 25, 4, Math.PI - 1.4, Math.PI + 0.2);
    } else {
      g.arc(12, 25, 4, -0.2, 1.4);
    }
    g.strokePath();
    // ears
    g.fillStyle(0x3e2723, 1);
    g.fillTriangle(13, 10, 15, 2, 19, 8);
    if (pose === 'twitch') {
      g.fillTriangle(27, 10, 26, 3, 20, 7);
    } else {
      g.fillTriangle(27, 10, 25, 2, 21, 8);
    }
    // body: dark tortie base with ginger + amber mottling
    g.fillStyle(0x3e2723, 1);
    g.fillEllipse(20, 16, 21, 16);
    g.fillStyle(0x4e342e, 1);
    g.fillEllipse(20, 16, 16, 11.5);
    g.fillStyle(0xe65100, 1);
    g.fillEllipse(15, 13, 7, 5);
    g.fillStyle(0xff9800, 1);
    g.fillEllipse(25, 19, 6, 4.5);
    g.fillStyle(0xffb300, 1);
    g.fillEllipse(24, 11, 4, 3);
    // eyes
    if (pose === 'blink') {
      closedEye(17, 14, 2.1);
      closedEye(24, 14, 2.1);
    } else {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(17, 14, 2.8);
      g.fillCircle(24, 14, 2.8);
      g.fillStyle(0x1b1b1b, 1);
      g.fillCircle(17.8, 14.4, 1.4);
      g.fillCircle(24.8, 14.4, 1.4);
    }
    // nose
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(19, 18, 22, 18, 20.5, 19.8);
  });

  catEnemy('enemy-boss', 72, 72, (pose) => {
    // Lord Fluffington: huge fluffy calico head ringed by a cream-and-ginger
    // ruff collar, same radial-spike silhouette as the classic warlord. The
    // "tail" frame leans the ruff tufts like a slow fluff sway.
    const ruffColors = [0xfff3e0, 0xfb8c00, 0xffffff, 0xffb74d];
    const sway = pose === 'tail' ? 0.09 : 0;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + sway;
      const x1 = 36 + Math.cos(a - 0.18) * 24;
      const y1 = 36 + Math.sin(a - 0.18) * 24;
      const x2 = 36 + Math.cos(a + 0.18) * 24;
      const y2 = 36 + Math.sin(a + 0.18) * 24;
      const x3 = 36 + Math.cos(a) * 35;
      const y3 = 36 + Math.sin(a) * 35;
      g.fillStyle(ruffColors[i % ruffColors.length], 1);
      g.fillTriangle(x1, y1, x2, y2, x3, y3);
    }
    // big ears: ginger on one side, black on the other (calico symmetry)
    g.fillStyle(0xffb74d, 1);
    g.fillTriangle(16, 22, 22, 2, 32, 14);
    g.fillStyle(0x37474f, 1);
    if (pose === 'twitch') {
      g.fillTriangle(56, 22, 52.5, 3, 38, 13);
    } else {
      g.fillTriangle(56, 22, 50, 2, 40, 14);
    }
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(20, 18, 23, 7, 29, 14);
    g.fillStyle(0xef9a9a, 1);
    if (pose === 'twitch') {
      g.fillTriangle(51, 18, 49, 7.5, 42, 13.5);
    } else {
      g.fillTriangle(52, 18, 49, 7, 43, 14);
    }
    // head: white with calico patches placed clear of the eyes and muzzle
    g.fillStyle(0xeceff1, 1);
    g.fillCircle(36, 38, 25);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(36, 38, 20);
    g.fillStyle(0xffb74d, 1);
    g.fillEllipse(45, 28, 12, 8);
    g.fillStyle(0x37474f, 1);
    g.fillEllipse(26, 44, 10, 7);
    g.fillStyle(0xffcc80, 1);
    g.fillEllipse(27, 26, 8, 6);
    // angry eyes
    if (pose === 'blink') {
      closedEye(28, 33, 3.4);
      closedEye(44, 33, 3.4);
    } else {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(28, 33, 4.6);
      g.fillCircle(44, 33, 4.6);
      g.fillStyle(0x1b1b1b, 1);
      g.fillCircle(29.4, 33.8, 2.1);
      g.fillCircle(45.4, 33.8, 2.1);
    }
    // brows
    g.fillStyle(0x4e342e, 1);
    g.fillTriangle(22, 26, 33, 29, 22, 30);
    g.fillTriangle(50, 26, 39, 29, 50, 30);
    // nose
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(33.6, 40, 38.4, 40, 36, 43);
    // muzzle + fangs
    g.fillStyle(0x5d4037, 1);
    g.fillRoundedRect(28, 46, 16, 5, 2);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(30, 51, 33, 51, 31.5, 55);
    g.fillTriangle(39, 51, 42, 51, 40.5, 55);
    // whiskers
    g.lineStyle(1.5, 0x8d6e63, 0.9);
    g.beginPath();
    g.moveTo(14, 40);
    g.lineTo(26, 42);
    g.moveTo(14, 46);
    g.lineTo(26, 45);
    g.moveTo(58, 40);
    g.lineTo(46, 42);
    g.moveTo(58, 46);
    g.lineTo(46, 45);
    g.strokePath();
  });

  // ---- the napping cat (cat theme only) --------------------------------------
  // A sprawled, pancake-style sleeping cat referencing the captain's photos:
  // body stretched flat, front paws forward, eyes shut, tail along the ground.
  // Shown as a decoration on the path during the build phase.

  tex('cat-nap', 46, 26, () => {
    // tail lying along the ground to the right
    g.lineStyle(3.5, 0xe65100, 1);
    g.beginPath();
    g.arc(34, 18, 6, -1.2, 0.6);
    g.strokePath();
    g.fillStyle(0xffcc80, 1);
    g.fillCircle(38.9, 22.2, 1.8);
    // sprawled body: haunches, torso, chest stretched forward
    g.fillStyle(0xff9800, 1);
    g.fillEllipse(31, 16, 15, 11);
    g.fillEllipse(21, 15, 18, 11);
    g.fillEllipse(11, 17, 13, 9);
    // front paws stretched forward
    g.fillStyle(0xffcc80, 1);
    g.fillEllipse(5.5, 20.5, 9, 4.5);
    g.fillEllipse(8.5, 23, 9, 4);
    // back leg kicked out to the side (the sprawl)
    g.fillStyle(0xff9800, 1);
    g.fillEllipse(34, 21, 10, 5);
    // head down, eyes shut
    g.fillStyle(0xff9800, 1);
    g.fillCircle(9, 12, 7);
    // ears flat-ish but alert
    g.fillStyle(0xe65100, 1);
    g.fillTriangle(4, 9, 5.5, 3, 9, 6.5);
    g.fillTriangle(9, 6.5, 12.5, 3, 14, 9);
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(5.4, 7.6, 6.2, 4.6, 8.2, 6.4);
    g.fillTriangle(9.8, 6.4, 11.8, 4.6, 12.6, 7.6);
    // tabby stripes on the back + head
    g.lineStyle(1.6, 0xe65100, 0.95);
    g.beginPath();
    g.moveTo(18, 10.5);
    g.lineTo(17, 14.5);
    g.moveTo(22.5, 10);
    g.lineTo(21.5, 14);
    g.moveTo(27, 10.5);
    g.lineTo(26, 14.5);
    g.moveTo(8, 6.8);
    g.lineTo(8.4, 9);
    g.strokePath();
    // muzzle + nose
    g.fillStyle(0xffcc80, 1);
    g.fillEllipse(9, 15.5, 6.5, 4.5);
    g.fillStyle(0xf48fb1, 1);
    g.fillTriangle(8, 14.6, 10, 14.6, 9, 16.2);
    // shut eyes: two happy curves
    closedEye(6.3, 12, 1.5);
    closedEye(11.7, 12, 1.5);
  });

  // ---- towers: cat-flavored hardware (functional names unchanged) -------------

  tex('tower-base', 50, 50, () => {
    // same platform, center etched with a paw-print emblem
    g.fillStyle(0x455a64, 1);
    g.fillRoundedRect(1, 1, 48, 48, 10);
    g.fillStyle(0x78909c, 1);
    g.fillRoundedRect(4, 4, 42, 42, 8);
    g.fillStyle(0x90a4ae, 1);
    g.fillCircle(25, 25, 16);
    g.lineStyle(2, 0x546e7a, 1);
    g.strokeCircle(25, 25, 16);
    // paw emblem
    g.fillStyle(0x546e7a, 1);
    g.fillEllipse(25, 28.5, 12, 9);
    g.fillCircle(18.5, 20.5, 3);
    g.fillCircle(25, 18, 3);
    g.fillCircle(31.5, 20.5, 3);
  });

  tex('turret-arrow', 40, 40, () => {
    // yarn-ball launcher: a ball of yarn loaded in the wooden frame, firing
    // a needle-arrow
    g.fillStyle(0x5d4037, 1);
    g.fillCircle(20, 20, 12);
    g.fillStyle(0x8d6e63, 1);
    g.fillCircle(20, 20, 9);
    // yarn ball
    g.fillStyle(0xec407a, 1);
    g.fillCircle(16, 20, 7.5);
    g.lineStyle(1.5, 0xf8bbd0, 1);
    g.beginPath();
    g.arc(16, 20, 5, -0.6, 2.2);
    g.strokePath();
    g.beginPath();
    g.arc(16, 20, 6.4, 1.6, 4.4);
    g.strokePath();
    // needle-arrow facing right
    g.lineStyle(2.5, 0x3e2723, 1);
    g.beginPath();
    g.moveTo(20, 20);
    g.lineTo(31, 20);
    g.strokePath();
    g.fillStyle(0x3e2723, 1);
    g.fillTriangle(31, 16.5, 31, 23.5, 37, 20);
  });

  tex('turret-cannon', 44, 44, () => {
    // cat-paw cannon: paw-print turret with a paw-shaped muzzle
    g.fillStyle(0x37474f, 1);
    g.fillCircle(20, 22, 13);
    g.fillStyle(0x546e7a, 1);
    g.fillCircle(20, 22, 10);
    // paw print on the turret
    g.fillStyle(0x90a4ae, 1);
    g.fillEllipse(20, 25.5, 9, 7);
    g.fillCircle(15.5, 18.5, 2.2);
    g.fillCircle(20, 17, 2.2);
    g.fillCircle(24.5, 18.5, 2.2);
    // barrel facing right
    g.fillStyle(0x263238, 1);
    g.fillRect(20, 17, 20, 10);
    // paw muzzle: pad + toe beans
    g.fillStyle(0x37474f, 1);
    g.fillRoundedRect(36, 15.5, 6, 13, 2);
    g.fillStyle(0x90a4ae, 1);
    g.fillCircle(39, 18.2, 1.3);
    g.fillCircle(39, 22, 1.3);
    g.fillCircle(39, 25.8, 1.3);
  });

  tex('turret-frost', 40, 40, () => {
    // ice crystal with cat ears: a frosty crystal cat
    // crystal diamond
    g.fillStyle(0x0288d1, 1);
    g.fillTriangle(20, 3, 35, 20, 20, 37);
    g.fillTriangle(20, 3, 5, 20, 20, 37);
    g.fillStyle(0x4fc3f7, 1);
    g.fillTriangle(20, 8, 30, 20, 20, 32);
    g.fillTriangle(20, 8, 10, 20, 20, 32);
    g.fillStyle(0xb3e5fc, 1);
    g.fillTriangle(20, 13, 25, 20, 20, 27);
    g.fillTriangle(20, 13, 15, 20, 20, 27);
    // ice ears on the crystal's shoulders
    g.fillStyle(0x0288d1, 1);
    g.fillTriangle(7, 18, 11, 5, 16, 13);
    g.fillTriangle(33, 18, 29, 5, 24, 13);
    g.fillStyle(0x4fc3f7, 1);
    g.fillTriangle(9.5, 15, 11.5, 8, 14.5, 12.5);
    g.fillTriangle(30.5, 15, 28.5, 8, 25.5, 12.5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(20, 20, 3.4);
  });

  tex('turret-sniper', 48, 40, () => {
    // laser-pointer sniper: long barrel, cat-head scope, red laser dot
    g.fillStyle(0x455a64, 1);
    g.fillCircle(16, 20, 11);
    g.fillStyle(0x78909c, 1);
    g.fillCircle(16, 20, 8);
    // long barrel facing right
    g.fillStyle(0x37474f, 1);
    g.fillRect(16, 17.5, 28, 5);
    g.fillStyle(0x263238, 1);
    g.fillRect(41, 16, 5, 8);
    // cat-head scope housing with ears
    g.fillStyle(0x263238, 1);
    g.fillRoundedRect(14, 8, 13, 6, 2);
    g.fillTriangle(15, 9, 17, 3, 20, 9);
    g.fillTriangle(26, 9, 23, 3, 21, 9);
    // laser dot
    g.fillStyle(0xef5350, 1);
    g.fillCircle(26.5, 11, 1.6);
  });

  // ---- evolved turrets (fusion forms): cat-flavored, distinct silhouettes -----

  tex('turret-storm', 44, 44, () => {
    // storm bow with cat ears on the hub: doubled arcs + crackling bolt
    g.fillStyle(0x006064, 1);
    g.fillCircle(20, 22, 13);
    g.fillStyle(0x00838f, 1);
    g.fillCircle(20, 22, 10);
    // cat ears on the hub
    g.fillStyle(0x006064, 1);
    g.fillTriangle(12, 13, 15, 4, 19, 11);
    g.fillTriangle(28, 13, 25, 4, 21, 11);
    g.lineStyle(3, 0x26c6da, 1);
    g.beginPath();
    g.arc(18, 22, 14, -Math.PI * 0.46, Math.PI * 0.46);
    g.strokePath();
    g.lineStyle(2, 0x80deea, 0.95);
    g.beginPath();
    g.arc(21, 22, 11, -Math.PI * 0.42, Math.PI * 0.42);
    g.strokePath();
    // bowstring
    g.lineStyle(1.5, 0xe0f7fa, 1);
    g.beginPath();
    g.moveTo(29, 13);
    g.lineTo(29, 31);
    g.strokePath();
    // bolt arrow with a crackle
    g.lineStyle(2.5, 0xffd54f, 1);
    g.beginPath();
    g.moveTo(13, 22);
    g.lineTo(30, 22);
    g.strokePath();
    g.fillStyle(0xffd54f, 1);
    g.fillTriangle(30, 18, 30, 26, 37, 22);
    g.lineStyle(1.5, 0xfff176, 0.9);
    g.beginPath();
    g.moveTo(16, 18);
    g.lineTo(19, 22);
    g.lineTo(16, 26);
    g.strokePath();
  });

  tex('turret-demolisher', 48, 44, () => {
    // cat-paw mortar: twin stubby barrels over a paw-print drum
    g.fillStyle(0x4e342e, 1);
    g.fillCircle(18, 24, 14);
    g.fillStyle(0x6d4c41, 1);
    g.fillCircle(18, 24, 11);
    // paw print on the drum
    g.fillStyle(0x3e2723, 1);
    g.fillEllipse(18, 27, 10, 8);
    g.fillCircle(12.5, 20, 2.6);
    g.fillCircle(18, 18, 2.6);
    g.fillCircle(23.5, 20, 2.6);
    // twin barrels facing right
    g.fillStyle(0x263238, 1);
    g.fillRect(18, 14, 24, 7);
    g.fillRect(18, 25, 24, 7);
    g.fillStyle(0x455a64, 1);
    g.fillRect(38, 12.5, 6, 10);
    g.fillRect(38, 23.5, 6, 10);
    // muzzle glow
    g.fillStyle(0xff7043, 1);
    g.fillCircle(43, 17.5, 2.2);
    g.fillCircle(43, 28.5, 2.2);
  });

  tex('turret-glacial', 44, 44, () => {
    // ice prison: frozen ring sealing a crystal cat
    g.lineStyle(3, 0x0277bd, 0.9);
    g.strokeCircle(22, 22, 17);
    g.lineStyle(1.5, 0x81d4fa, 0.9);
    g.strokeCircle(22, 22, 13.5);
    // ring spikes
    g.fillStyle(0x4fc3f7, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const cx = 22 + Math.cos(a) * 17;
      const cy = 22 + Math.sin(a) * 17;
      g.fillTriangle(
        cx - 2.5,
        cy - 2.5,
        cx + 2.5,
        cy - 2.5,
        cx + Math.cos(a) * 4,
        cy + Math.sin(a) * 4,
      );
    }
    // ice ears behind the crystal
    g.fillStyle(0x0277bd, 1);
    g.fillTriangle(14, 16, 17, 6, 21, 13);
    g.fillTriangle(30, 16, 27, 6, 23, 13);
    // central crystal
    g.fillStyle(0x0288d1, 1);
    g.fillTriangle(22, 8, 32, 22, 22, 36);
    g.fillTriangle(22, 8, 12, 22, 22, 36);
    g.fillStyle(0x4fc3f7, 1);
    g.fillTriangle(22, 12, 28, 22, 22, 32);
    g.fillTriangle(22, 12, 16, 22, 22, 32);
    g.fillStyle(0xe1f5fe, 1);
    g.fillCircle(22, 22, 3.2);
  });

  tex('turret-railgun', 52, 40, () => {
    // laser-pointer railgun: twin rails with glow coils over a cat-ear hub
    g.fillStyle(0x311b92, 1);
    g.fillCircle(14, 20, 12);
    g.fillStyle(0x4527a0, 1);
    g.fillCircle(14, 20, 9);
    // cat ears on the power hub
    g.fillStyle(0x311b92, 1);
    g.fillTriangle(6, 13, 8, 4, 12, 10);
    g.fillTriangle(22, 13, 20, 4, 16, 10);
    // twin rails facing right
    g.fillStyle(0x1a1033, 1);
    g.fillRect(12, 13, 34, 4);
    g.fillRect(12, 23, 34, 4);
    // coils
    g.fillStyle(0xb388ff, 1);
    g.fillRect(22, 12, 3.5, 16);
    g.fillRect(31, 12, 3.5, 16);
    g.fillRect(40, 12, 3.5, 16);
    // laser charge at the muzzle
    g.fillStyle(0xd1c4e9, 1);
    g.fillCircle(47, 20, 3.4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(47, 20, 1.6);
    // power cell
    g.fillStyle(0x7c4dff, 1);
    g.fillCircle(14, 20, 4);
  });

  // ---- projectiles: cat-flavored ammo ------------------------------------------

  tex('proj-arrow', 14, 6, () => {
    // yarn dart: needle shaft with a pink yarn-ball tip
    g.fillStyle(0x6d4c41, 1);
    g.fillRect(0, 2, 9, 2);
    g.fillStyle(0xec407a, 1);
    g.fillCircle(10.5, 3, 2.8);
    g.lineStyle(1, 0xf8bbd0, 1);
    g.beginPath();
    g.arc(10.5, 3, 1.6, 0.4, 3.4);
    g.strokePath();
  });

  tex('proj-shell', 10, 10, () => {
    // fishy shell: the cat-paw cannon's treat for someone else
    g.fillStyle(0xff8a65, 1);
    g.fillEllipse(5.5, 5, 8, 5.5);
    g.fillTriangle(0.5, 2.5, 0.5, 7.5, 3.5, 5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(7.5, 4.2, 1);
    g.fillStyle(0x1b1b1b, 1);
    g.fillCircle(7.8, 4.3, 0.5);
  });

  tex('proj-frost', 10, 10, () => {
    // snowball
    g.fillStyle(0xb3e5fc, 1);
    g.fillCircle(5, 5, 4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(4.4, 4.4, 2.2);
  });

  tex('proj-bolt', 16, 6, () => {
    // storm yarn: cyan crackle trail with a glowing yarn-ball tip
    g.fillStyle(0x26c6da, 1);
    g.fillRect(0, 2, 9, 2);
    g.fillStyle(0xffd54f, 1);
    g.fillCircle(12, 3, 3);
    g.lineStyle(1, 0xfff176, 1);
    g.beginPath();
    g.arc(12, 3, 1.7, 0.5, 3.6);
    g.strokePath();
  });

  tex('proj-cluster', 12, 12, () => {
    // bomblet: a small ball of yarn
    g.fillStyle(0x4e342e, 1);
    g.fillCircle(6, 6, 5.5);
    g.fillStyle(0xff8a65, 1);
    g.fillCircle(6, 6, 4);
    g.lineStyle(1.2, 0xffd54f, 1);
    g.beginPath();
    g.arc(6, 6, 2.6, 0.3, 3.2);
    g.strokePath();
    g.fillStyle(0xffd54f, 1);
    g.fillCircle(4.6, 4.6, 1.2);
  });
}