import Phaser from 'phaser';

/**
 * Generates every texture the game uses at boot with Phaser Graphics,
 * so the game ships with zero binary assets.
 */
export function buildTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics();
  const tex = (key: string, w: number, h: number, draw: () => void): void => {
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

  g.destroy();
}