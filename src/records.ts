/** Persistent endless-mode best record (localStorage). */

export interface EndlessBest {
  wave: number;
  score: number;
}

const KEY = 'td:endless-best-v1';

export function loadEndlessBest(): EndlessBest | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<EndlessBest>;
    if (
      typeof v.wave !== 'number' ||
      typeof v.score !== 'number' ||
      !Number.isFinite(v.wave) ||
      !Number.isFinite(v.score)
    ) {
      return null;
    }
    return { wave: v.wave, score: v.score };
  } catch {
    return null;
  }
}

/** Record an ended endless run; returns the (possibly updated) best record. */
export function recordEndlessRun(
  wave: number,
  score: number,
): { best: EndlessBest; isNewBest: boolean } {
  const prev = loadEndlessBest();
  const isNewBest =
    prev === null || wave > prev.wave || (wave === prev.wave && score > prev.score);
  const best: EndlessBest = isNewBest ? { wave, score } : (prev as EndlessBest);
  if (isNewBest) {
    try {
      localStorage.setItem(KEY, JSON.stringify(best));
    } catch {
      // storage unavailable (private mode etc.): keep the record for this session only
    }
  }
  return { best, isNewBest };
}