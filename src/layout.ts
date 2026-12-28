import { GAME_H, GAME_W, PANEL_X } from './balance';
import type { GameMode } from './types';

/**
 * Adaptive layout support.
 *
 * Landscape/desktop keeps the fixed 1280x720 design (Scale.FIT, exactly as
 * before). Portrait switches to a dynamic game size that matches the viewport
 * aspect (supersampled by up to 2x for crisp text): the board stays at its
 * native world coordinates and is fitted into the area above a bottom control
 * panel via camera zoom, while the HUD/Menu scenes lay themselves out in
 * screen space with thumb-friendly targets and safe-area padding.
 */

export type LayoutMode = 'landscape' | 'portrait';

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Emitted on game.events whenever the layout mode or size changes. */
export const LAYOUT_EVENT = 'td:layout';

/** Board view rectangle in world units (board + surrounding margins). */
export const BOARD_VIEW_W = PANEL_X; // 916
export const BOARD_VIEW_H = GAME_H; // 720
const BOARD_VIEW_CX = BOARD_VIEW_W / 2;
const BOARD_VIEW_CY = BOARD_VIEW_H / 2;

export interface LandscapeLayout {
  mode: 'landscape';
  worldW: number;
  worldH: number;
}

export interface PortraitLayout {
  mode: 'portrait';
  worldW: number;
  worldH: number;
  /** world units per CSS pixel (supersample factor) */
  ss: number;
  /** safe-area insets, in world units */
  insets: SafeInsets;
  compact: boolean;

  // ---- bottom panel geometry (world units) ----
  panelTop: number;
  panelH: number;
  contentX: number;
  contentW: number;
  padSide: number;
  gap: number;

  statsY: number; // vertical center of the stats row
  statsH: number;
  /** height of the endless score/best row (0 in campaign) */
  endlessH: number;
  endlessY: number; // vertical center of that row
  cardW: number;
  cardH: number;
  cardGap: number;
  cardsY: number; // top of the 2x2 card grid
  infoY: number; // top of the contextual info slot
  infoH: number;
  waveY: number;
  waveH: number;
  /** ability bar row (Meteor / Glacial Call / Overcharge) */
  abY: number;
  abH: number;
  smY: number;
  smH: number;
  /** key-hint line below the small-button row (portrait HUD) */
  hintY: number;
  hintH: number;

  // ---- board camera fit (world units) ----
  boardArea: { x: number; y: number; w: number; h: number };
  zoom: number;
  /** centerOn() target that centers the board view inside boardArea */
  focusX: number;
  focusY: number;
  /** scale factor for in-world text (floaters/banners) so it stays legible */
  uiK: number;
}

export type Layout = LandscapeLayout | PortraitLayout;

// ---- safe-area insets -------------------------------------------------------

let probe: HTMLDivElement | null = null;

function readCssInsets(): SafeInsets {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);' +
      'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  const px = (v: string): number => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  return {
    top: px(cs.paddingTop),
    right: px(cs.paddingRight),
    bottom: px(cs.paddingBottom),
    left: px(cs.paddingLeft),
  };
}

// ---- layout computation ------------------------------------------------------

function computeLayout(mode: GameMode): Layout {
  const W = window.innerWidth;
  const H = window.innerHeight;

  // Landscape (and desktop): fixed design, untouched.
  if (H <= W) {
    return { mode: 'landscape', worldW: GAME_W, worldH: GAME_H };
  }

  // Portrait: dynamic size matching the viewport, supersampled for crispness.
  const ss = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
  const ins = readCssInsets();
  const compact = H < 740;

  // Panel content metrics in CSS px (converted to world units below).
  const padSide = 14;
  const gap = 6;
  const padTop = compact ? 6 : 8;
  const padBottom = compact ? 6 : 8;
  const statsH = compact ? 38 : 42;
  const endlessH = mode === 'endless' ? 26 : 0;
  const cardH = compact ? 62 : 72;
  const cardGap = 8;
  const infoH = compact ? 100 : 116;
  const waveH = compact ? 46 : 48;
  // touch-target pass: ability + small-button rows stay >=40px even on short
  // screens and hit the 44px guideline on regular ones
  const abH = compact ? 40 : 44;
  const smH = compact ? 42 : 44;
  const hintH = compact ? 26 : 30;

  const contentH =
    statsH +
    (endlessH ? endlessH + gap : 0) +
    gap +
    (2 * cardH + cardGap) +
    gap +
    infoH +
    gap +
    waveH +
    gap +
    abH +
    gap +
    smH +
    gap +
    hintH;
  const panelH = padTop + contentH + ins.bottom + padBottom;
  const panelTop = H - panelH;

  // Board area: between the top safe inset and the panel.
  const areaX = ins.left;
  const areaY = ins.top + 4;
  const areaW = W - ins.left - ins.right;
  const areaH = Math.max(panelTop - areaY, 80);

  const u = (v: number): number => v * ss;
  const worldW = Math.round(W * ss);
  const worldH = Math.round(H * ss);

  const zoom = Math.min(u(areaW) / BOARD_VIEW_W, u(areaH) / BOARD_VIEW_H, 1);
  const areaCx = u(areaX) + u(areaW) / 2;
  const areaCy = u(areaY) + u(areaH) / 2;

  // centerOn() puts the given world point at the screen center; solve for the
  // point that makes the board view land centered inside the board area.
  const focusX = BOARD_VIEW_CX + (worldW / 2 - areaCx) / zoom;
  const focusY = BOARD_VIEW_CY + (worldH / 2 - areaCy) / zoom;

  const statsY = u(panelTop + padTop) + u(statsH) / 2;
  const endlessY = endlessH ? statsY + u(statsH) / 2 + u(gap) + u(endlessH) / 2 : 0;
  const cardsY = endlessH
    ? endlessY + u(endlessH) / 2 + u(gap)
    : statsY + u(statsH) / 2 + u(gap);

  return {
    mode: 'portrait',
    worldW,
    worldH,
    ss,
    insets: { top: u(ins.top), right: u(ins.right), bottom: u(ins.bottom), left: u(ins.left) },
    compact,
    panelTop: u(panelTop),
    panelH: u(panelH),
    contentX: u(ins.left + padSide),
    contentW: u(areaW - 2 * padSide),
    padSide: u(padSide),
    gap: u(gap),
    statsY,
    statsH: u(statsH),
    endlessH: u(endlessH),
    endlessY,
    cardW: (u(areaW - 2 * padSide) - u(cardGap)) / 2,
    cardH: u(cardH),
    cardGap: u(cardGap),
    cardsY,
    infoY: cardsY + u(2 * cardH + cardGap) + u(gap),
    infoH: u(infoH),
    waveY: 0, // filled below
    waveH: u(waveH),
    abY: 0, // filled below
    abH: u(abH),
    smY: 0,
    smH: u(smH),
    hintY: 0, // filled below
    hintH: u(hintH),
    boardArea: { x: u(areaX), y: u(areaY), w: u(areaW), h: u(areaH) },
    zoom,
    focusX,
    focusY,
    uiK: (0.78 * ss) / zoom,
  };
}

// finish dependent rows (wave / ability bar / speed+mute) once infoY is known
function finalize(layout: Layout): Layout {
  if (layout.mode !== 'portrait') return layout;
  const p = layout;
  p.waveY = p.infoY + p.infoH + p.gap;
  p.abY = p.waveY + p.waveH + p.gap;
  p.smY = p.abY + p.abH + p.gap;
  p.hintY = p.smY + p.smH + p.gap + p.hintH / 2;
  return p;
}

// ---- module state ------------------------------------------------------------

let layoutMode: GameMode = 'campaign';
let cached: Layout = finalize(computeLayout(layoutMode));

export function currentLayout(): Layout {
  return cached;
}

export function currentPortrait(): PortraitLayout | null {
  return cached.mode === 'portrait' ? cached : null;
}

/** Called when the active game mode changes (affects the endless HUD row).
 *  Mode changes always coincide with scene recreation, so no event is needed. */
export function setLayoutMode(mode: GameMode): void {
  if (mode !== layoutMode) {
    layoutMode = mode;
    cached = finalize(computeLayout(mode));
  }
}

function snapshotKey(): string {
  return `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`;
}

let lastKey = snapshotKey();

/** Watch for viewport/orientation changes; invoke `onChange` (debounced) with
 *  the fresh layout whenever the computed layout actually changes. */
export function watchLayout(onChange: (layout: Layout) => void): void {
  let timer: number | undefined;
  const check = (): void => {
    timer = undefined;
    const key = snapshotKey();
    if (key === lastKey) return;
    lastKey = key;
    const next = finalize(computeLayout(layoutMode));
    const prev = cached;
    cached = next;
    if (
      next.mode === prev.mode &&
      next.worldW === prev.worldW &&
      next.worldH === prev.worldH
    ) {
      return; // insets-only change (rare); scenes pick it up on next relayout
    }
    onChange(next);
  };
  const schedule = (): void => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(check, 120);
  };
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
}