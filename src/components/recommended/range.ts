/** The range of roles listed in the cards: places in the list, 1-based, `from` to `to` inclusive. Plain functions, no React. */
export interface Range { from: number; to: number }

export const DEFAULT_RANGE: Range = { from: 1, to: 5 };
export const MORE = 5;

/** At least one role, inside 1..n, from <= to. */
export function clampRange(r: Range, n: number): Range {
  if (n < 1) return { from: 1, to: 1 };
  const to = Math.min(n, Math.max(1, r.to));
  const from = Math.min(to, Math.max(1, r.from));
  return from === r.from && to === r.to ? r : { from, to };
}

/** Slide the whole range by `delta` places, keeping its length. */
export function slide(r: Range, delta: number, n: number): Range {
  const len = r.to - r.from;
  const from = Math.min(Math.max(1, n - len), Math.max(1, r.from + delta));
  return clampRange({ from, to: from + len }, n);
}

/** Least move, same length, that puts `place` inside. */
export function include(r: Range, place: number, n: number): Range {
  if (place >= r.from && place <= r.to) return r;
  return place < r.from ? slide(r, place - r.from, n) : slide(r, place - r.to, n);
}

/** Move one end to `place`; the ends never cross. */
export function setEnd(r: Range, which: 'from' | 'to', place: number, n: number): Range {
  return which === 'from' ? clampRange({ from: Math.min(place, r.to), to: r.to }, n) : clampRange({ from: r.from, to: Math.max(place, r.from) }, n);
}

/** "Show 5 more": the end moves down by `by`. */
export const more = (r: Range, n: number, by = MORE): Range => clampRange({ from: r.from, to: r.to + by }, n);

/** Places a handle may rest on: roles that meet the pins when there are pins and any meets them, else every place. */
export function snapPlaces(meets: (boolean | null)[], pinned: boolean): number[] {
  const all = meets.map((_, i) => i + 1);
  if (!pinned) return all;
  const ok = all.filter((p) => meets[p - 1]);
  return ok.length ? ok : all;
}

/** The snappable place whose position along the axis is closest to `target`. `alongs[place - 1]` is a place's position. */
export function nearest(alongs: number[], cands: number[], target: number): number {
  let best = cands[0], bd = Infinity;
  for (const p of cands) {
    const d = Math.abs(alongs[p - 1] - target);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** `steps` snappable places away from `cur` (negative: toward place 1). A `cur` off the snappable set counts as lying between its neighbours. */
export function stepPlace(cands: number[], cur: number, steps: number): number {
  if (!cands.length) return cur;
  const below = cands.filter((c) => c < cur).length; // index of the first candidate >= cur
  const on = cands[below] === cur;
  let idx: number;
  if (steps < 0) idx = below + steps; // from below-1 down when off the set, from cur's index when on it
  else idx = on ? below + steps : below + steps - 1;
  idx = Math.min(cands.length - 1, Math.max(0, idx));
  const p = cands[idx];
  return steps > 0 ? Math.max(cur, p) : Math.min(cur, p);
}
