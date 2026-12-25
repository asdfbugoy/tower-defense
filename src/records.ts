/** Persistent personal records (localStorage): best wave/score (endless),
 *  deepest wave stack, most evolutions in a run, and discovered evolved forms.
 *
 *  Migrated transparently from the old endless-best-only key so existing
 *  records survive the endgame expansion. */

import type { EvolvedType, GameMode, Records } from './types';

const KEY = 'td:records-v2';
/** legacy key from before the endgame expansion (endless best only) */
const LEGACY_KEY = 'td:endless-best-v1';

const EVOLVED_KEYS: ReadonlyArray<EvolvedType> = [
  'storm',
  'demolisher',
  'glacial',
  'railgun',
];

export function emptyRecords(): Records {
  return {
    bestWave: 0,
    bestScore: 0,
    bestStack: 0,
    bestEvolutions: 0,
    discovered: [],
  };
}

export function loadRecords(): Records {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<Records>;
      const rec = emptyRecords();
      if (typeof v.bestWave === 'number' && Number.isFinite(v.bestWave)) rec.bestWave = v.bestWave;
      if (typeof v.bestScore === 'number' && Number.isFinite(v.bestScore)) rec.bestScore = v.bestScore;
      if (typeof v.bestStack === 'number' && Number.isFinite(v.bestStack)) rec.bestStack = v.bestStack;
      if (typeof v.bestEvolutions === 'number' && Number.isFinite(v.bestEvolutions)) {
        rec.bestEvolutions = v.bestEvolutions;
      }
      if (Array.isArray(v.discovered)) {
        rec.discovered = v.discovered.filter(
          (k): k is EvolvedType => typeof k === 'string' && EVOLVED_KEYS.includes(k as EvolvedType),
        );
      }
      return rec;
    }
    // one-time migration from the legacy endless-best record
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const v = JSON.parse(legacy) as Partial<{ wave: number; score: number }>;
      const rec = emptyRecords();
      if (typeof v.wave === 'number' && Number.isFinite(v.wave)) rec.bestWave = v.wave;
      if (typeof v.score === 'number' && Number.isFinite(v.score)) rec.bestScore = v.score;
      saveRecords(rec);
      return rec;
    }
  } catch {
    // storage unavailable (private mode etc.): keep records for this session only
  }
  return emptyRecords();
}

export function saveRecords(rec: Records): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(rec));
  } catch {
    // storage unavailable: the in-memory records still work for this session
  }
}

/** Mark an evolved form discovered (first fusion in any run).
 *  Returns true when this call is the one that discovered it. */
export function markEvolutionDiscovered(kind: EvolvedType): boolean {
  const rec = loadRecords();
  if (rec.discovered.includes(kind)) return false;
  rec.discovered.push(kind);
  saveRecords(rec);
  return true;
}

export interface RunOutcome {
  /** the (possibly updated) persisted records */
  records: Records;
  /** human-readable lines describing the personal bests this run earned */
  newBests: string[];
}

/** Record an ended run (defeat, or campaign victory). Wave/score records are
 *  endless-only; stack depth and evolutions count in any mode. */
export function recordRunEnd(run: {
  mode: GameMode;
  wave: number;
  score: number;
  /** deepest wave stack reached during the run (1 = no stacking) */
  maxStack: number;
  /** evolutions fused during the run */
  evolutions: number;
}): RunOutcome {
  const rec = loadRecords();
  const lines: string[] = [];
  if (run.mode === 'endless') {
    if (run.wave > rec.bestWave || (run.wave === rec.bestWave && run.score > rec.bestScore)) {
      rec.bestWave = run.wave;
      rec.bestScore = run.score;
      lines.push(`Best wave ${run.wave} · ${run.score.toLocaleString()} pts`);
    }
  }
  if (run.maxStack > rec.bestStack) {
    rec.bestStack = run.maxStack;
    lines.push(`Deepest stack ×${run.maxStack}`);
  }
  if (run.evolutions > rec.bestEvolutions) {
    rec.bestEvolutions = run.evolutions;
    lines.push(`Most evolutions ×${run.evolutions}`);
  }
  saveRecords(rec);
  return { records: rec, newBests: lines };
}