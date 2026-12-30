import Phaser from 'phaser';
import { sfx } from '../audio';
import { GAME_H, GAME_W } from '../balance';
import { LAYOUT_EVENT, currentLayout, type PortraitLayout } from '../layout';
import { buildHelpOverlay } from '../help';
import { loadRecords } from '../records';
import { loadTheme, saveTheme, type ThemeName } from '../theme';
import { buildTextures } from '../textures';
import type { GameMode } from '../types';

const FONT = 'Verdana, Geneva, sans-serif';

/** Mode select shown before a run: Campaign (20 waves, win condition) or
 *  Endless (unbounded waves, score chase). */
export class MenuScene extends Phaser.Scene {
  /** in-game help ("How to Play") overlay, opened by the menu button */
  private helpBox: Phaser.GameObjects.Container | null = null;
  /** active visual theme (persisted; picked via the Look toggle) */
  private theme: ThemeName = 'cat';
  /** the two Look toggle buttons, restyled on pick */
  private themeBtns: Array<{
    name: ThemeName;
    rect: Phaser.GameObjects.Rectangle;
    text: Phaser.GameObjects.Text;
  }> = [];

  constructor() {
    super('Menu');
  }

  create(): void {
    this.theme = loadTheme();
    const layout = currentLayout();
    if (layout.mode === 'portrait') {
      this.buildPortrait(layout);
    } else {
      this.buildLandscape();
    }
    this.buildHelp();
    // Esc / B close the help overlay (the × button does too)
    const kb = this.input.keyboard;
    if (kb) {
      const closeHelp = (): void => {
        if (this.helpBox?.visible) {
          sfx.click();
          this.helpBox.setVisible(false);
        }
      };
      kb.on('keydown-ESC', closeHelp);
      kb.on('keydown-B', closeHelp);
    }
    this.game.events.on(LAYOUT_EVENT, this.onLayoutChange, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(LAYOUT_EVENT, this.onLayoutChange, this);
      this.helpBox = null;
      this.themeBtns = [];
    });
  }

  /** "Look" theme toggle: Cat (default) or Classic. Picking a theme persists
   *  it and rebuilds the shared texture keys with that theme's art, so the
   *  run that follows plays with the new look. */
  private themeToggle(cx: number, y: number, u: number): void {
    this.themeBtns = [];
    const bw = Math.round(128 * u);
    const bh = Math.round(34 * u);
    const gap = Math.round(10 * u);
    const labelW = Math.round(56 * u);
    const x0 = cx - (labelW + bw * 2 + gap) / 2;
    this.add
      .text(x0, y + bh / 2, 'Look', {
        fontFamily: FONT,
        fontSize: `${Math.round(13 * u)}px`,
        color: '#8fa1c0',
      })
      .setOrigin(0, 0.5);
    const defs: Array<{ name: ThemeName; label: string }> = [
      { name: 'cat', label: 'Cat' },
      { name: 'classic', label: 'Classic' },
    ];
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      const bx = x0 + labelW + i * (bw + gap);
      const rect = this.add
        .rectangle(bx + bw / 2, y + bh / 2, bw, bh, 0x37474f)
        .setStrokeStyle(2, 0x0d1321)
        .setInteractive({ useHandCursor: true });
      const text = this.add
        .text(bx + bw / 2, y + bh / 2, d.label, {
          fontFamily: FONT,
          fontSize: `${Math.round(14 * u)}px`,
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0.5);
      rect.on('pointerover', () => {
        if (this.theme !== d.name) rect.setFillStyle(0x455a64);
      });
      rect.on('pointerout', () => this.styleThemeBtn(d.name));
      rect.on('pointerdown', () => {
        sfx.unlock();
        if (this.theme === d.name) return;
        this.theme = d.name;
        saveTheme(d.name);
        // rebuild the shared texture keys with the new theme's art
        buildTextures(this, d.name);
        this.styleThemeBtns();
        if (d.name === 'cat') sfx.meow();
        else sfx.click();
      });
      this.themeBtns.push({ name: d.name, rect, text });
    }
    this.styleThemeBtns();
  }

  /** Restyle one Look button: the active theme reads as the picked gold pill. */
  private styleThemeBtn(name: ThemeName): void {
    const btn = this.themeBtns.find((b) => b.name === name);
    if (!btn) return;
    const active = this.theme === name;
    btn.rect.setFillStyle(active ? 0xffd54f : 0x37474f);
    btn.rect.setStrokeStyle(2, active ? 0xfff8e1 : 0x0d1321);
    btn.text.setColor(active ? '#3e2723' : '#ffffff');
  }

  private styleThemeBtns(): void {
    for (const b of this.themeBtns) this.styleThemeBtn(b.name);
  }

  /** The "How to Play" overlay, shared with the in-run HUD version. */
  private buildHelp(): void {
    const layout = currentLayout();
    const p = layout.mode === 'portrait' ? layout : null;
    const W = p ? p.worldW : GAME_W;
    const H = p ? p.worldH : GAME_H;
    const u = p ? p.ss : 1;
    this.helpBox = buildHelpOverlay({
      scene: this,
      W,
      H,
      u,
      note: '× / Esc / B closes',
      onClose: () => this.helpBox?.setVisible(false),
    });
  }

  /** Secondary-style button that opens the help overlay. */
  private helpButton(x: number, y: number, w: number, h: number, fontSize: number): void {
    const rect = this.add
      .rectangle(x + w / 2, y + h / 2, w, h, 0x37474f)
      .setStrokeStyle(2, 0x0d1321)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(x + w / 2, y + h / 2, 'How to Play', {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    rect.on('pointerover', () => rect.setFillStyle(0x455a64));
    rect.on('pointerout', () => rect.setFillStyle(0x37474f));
    rect.on('pointerdown', () => {
      sfx.unlock();
      sfx.click();
      this.helpBox?.setVisible(true);
    });
  }

  private onLayoutChange(): void {
    // orientation/viewport changed: rebuild for the new layout
    this.scene.restart();
  }

  private buildLandscape(): void {
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1020);

    this.add
      .text(GAME_W / 2, 128, 'TOWER DEFENSE', {
        fontFamily: FONT,
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME_W / 2, 188, 'Choose your mode', {
        fontFamily: FONT,
        fontSize: '18px',
        color: '#8fa1c0',
      })
      .setOrigin(0.5);

    const best = loadRecords();
    const bestLine =
      best.bestWave > 0 || best.bestScore > 0
        ? `Endless best  ·  wave ${best.bestWave}  ·  ${best.bestScore.toLocaleString()} pts`
        : 'Endless best  ·  no record yet — set one!';
    this.add
      .text(GAME_W / 2, 226, bestLine, {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#7986cb',
      })
      .setOrigin(0.5);
    this.recordLine(GAME_W / 2, 250, best, 1, GAME_W - 32);

    this.modeCard(
      GAME_W / 2 - 175,
      300,
      300,
      200,
      28,
      52,
      15,
      118,
      'CAMPAIGN',
      'Survive all 20 waves\nto claim victory.',
      0x1565c0,
      0x1976d2,
      'campaign',
    );
    this.modeCard(
      GAME_W / 2 + 175,
      296,
      300,
      200,
      28,
      52,
      15,
      118,
      'ENDLESS',
      'Waves forever, harder\nand harder. Chase your best.',
      0x6a1b9a,
      0x8e24aa,
      'endless',
    );

    this.themeToggle(GAME_W / 2, 510, 1);

    this.add
      .text(
        GAME_W / 2,
        560,
        'Bosses arrive on waves 10, 15 and 20 — in endless, they keep coming.',
        {
          fontFamily: FONT,
          fontSize: '13px',
          color: '#4a5878',
        },
      )
      .setOrigin(0.5);

    this.helpButton(GAME_W / 2 - 110, 590, 220, 46, 16);
  }

  private buildPortrait(p: PortraitLayout): void {
    const u = p.ss;
    const W = p.worldW;
    const H = p.worldH;

    this.add.rectangle(W / 2, H / 2, W, H, 0x0b1020);

    const cssW = W / u;
    const titleFont = Math.round(Math.min(44, cssW / 8.5) * u);
    const titleY = p.insets.top + 64 * u;
    this.add
      .text(W / 2, titleY, 'TOWER DEFENSE', {
        fontFamily: FONT,
        fontSize: `${titleFont}px`,
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#000000',
        strokeThickness: Math.round(6 * u),
      })
      .setOrigin(0.5);

    this.add
      .text(W / 2, titleY + 38 * u, 'Choose your mode', {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * u)}px`,
        color: '#8fa1c0',
      })
      .setOrigin(0.5);

    const best = loadRecords();
    const bestLine =
      best.bestWave > 0 || best.bestScore > 0
        ? `Endless best  ·  wave ${best.bestWave}  ·  ${best.bestScore.toLocaleString()} pts`
        : 'Endless best  ·  no record yet — set one!';
    this.add
      .text(W / 2, titleY + 66 * u, bestLine, {
        fontFamily: FONT,
        fontSize: `${Math.round(12.5 * u)}px`,
        fontStyle: 'bold',
        color: '#7986cb',
        align: 'center',
        wordWrap: { width: W - 32 * u },
      })
      .setOrigin(0.5);
    this.recordLine(W / 2, titleY + 88 * u, best, u, W - 32 * u);

    // Look toggle row between the records line and the mode cards
    this.themeToggle(W / 2, titleY + 114 * u, u);

    // mode cards stacked vertically, centered in the space above the footer;
    // the How to Play button reserves a row between the cards and the footer
    const cardW = Math.min(W - 48 * u, 420 * u);
    const cardH = (p.compact ? 112 : 132) * u;
    const cardGap = 14 * u;
    const footerY = H - p.insets.bottom - 16 * u;
    const startY = titleY + 114 * u + 38 * u;
    const howH = 46 * u;
    const howBottom = footerY - 22 * u;
    const availH = howBottom - howH - 14 * u - startY;
    const totalH = 2 * cardH + cardGap;
    const cardsY = startY + Math.max(0, (availH - totalH) / 2);

    this.modeCard(
      W / 2,
      cardsY,
      cardW,
      cardH,
      Math.round(23 * u),
      cardH * 0.33,
      Math.round(13 * u),
      cardH * 0.64,
      'CAMPAIGN',
      'Survive all 20 waves\nto claim victory.',
      0x1565c0,
      0x1976d2,
      'campaign',
    );
    this.modeCard(
      W / 2,
      cardsY + cardH + cardGap,
      cardW,
      cardH,
      Math.round(23 * u),
      cardH * 0.33,
      Math.round(13 * u),
      cardH * 0.64,
      'ENDLESS',
      'Waves forever, harder\nand harder. Chase your best.',
      0x6a1b9a,
      0x8e24aa,
      'endless',
    );

    this.add
      .text(
        W / 2,
        footerY,
        'Bosses arrive on waves 10, 15 and 20 — in endless, they keep coming.',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11.5 * u)}px`,
          color: '#4a5878',
          align: 'center',
          wordWrap: { width: W - 40 * u },
        },
      )
      .setOrigin(0.5, 1);

    const howW = Math.min(320 * u, W - 64 * u);
    this.helpButton(W / 2 - howW / 2, howBottom - howH, howW, howH, Math.round(15 * u));
  }

  /** Secondary records line: deepest stack, most evolutions, discovered
   *  evolutions — the record-chasing garnish, kept to one quiet line. */
  private recordLine(
    x: number,
    y: number,
    rec: ReturnType<typeof loadRecords>,
    u: number,
    wrapW: number,
  ): void {
    const parts: string[] = [];
    if (rec.bestStack > 0) parts.push(`Deepest stack ×${rec.bestStack}`);
    if (rec.bestEvolutions > 0) parts.push(`Most evolutions ×${rec.bestEvolutions}`);
    parts.push(`Evolutions discovered ${rec.discovered.length}/4`);
    this.add
      .text(x, y, parts.join('  ·  '), {
        fontFamily: FONT,
        fontSize: `${Math.round(11.5 * u)}px`,
        color: '#4a5878',
        align: 'center',
        wordWrap: { width: wrapW },
      })
      .setOrigin(0.5);
  }

  private modeCard(
    centerX: number,
    y: number,
    w: number,
    h: number,
    titleFont: number,
    titleOff: number,
    subFont: number,
    subOff: number,
    title: string,
    sub: string,
    fill: number,
    hoverFill: number,
    mode: GameMode,
  ): void {
    const rect = this.add
      .rectangle(centerX, y + h / 2, w, h, fill)
      .setStrokeStyle(2, 0x0d1321)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(centerX, y + titleOff, title, {
        fontFamily: FONT,
        fontSize: `${titleFont}px`,
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(centerX, y + subOff, sub, {
        fontFamily: FONT,
        fontSize: `${subFont}px`,
        color: '#e3f2fd',
        align: 'center',
        lineSpacing: 6,
      })
      .setOrigin(0.5);

    rect.on('pointerover', () => rect.setFillStyle(hoverFill));
    rect.on('pointerout', () => rect.setFillStyle(fill));
    rect.on('pointerdown', () => {
      sfx.unlock();
      sfx.click();
      this.scene.start('Game', { mode });
    });
  }
}