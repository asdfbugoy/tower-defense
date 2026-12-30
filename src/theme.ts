/** Visual theme selection (localStorage): "cat" (default) re-skins enemies,
 *  towers and projectiles with cat art plus light paw-print terrain accents;
 *  "classic" keeps the original look. The choice persists between runs and
 *  is picked at the start menu. Shared UI icons (coin, heart, pause, ...) are
 *  identical in both themes. */

export type ThemeName = 'cat' | 'classic';

const KEY = 'td:theme-v1';

/** Cached so repeated reads during a session don't touch localStorage. */
let cached: ThemeName | null = null;

export function loadTheme(): ThemeName {
  if (cached) return cached;
  try {
    const v = localStorage.getItem(KEY);
    cached = v === 'classic' ? 'classic' : 'cat';
  } catch {
    // storage unavailable (private mode etc.): default look for this session
    cached = 'cat';
  }
  return cached;
}

export function saveTheme(theme: ThemeName): void {
  cached = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // storage unavailable: the session still uses the picked theme
  }
}