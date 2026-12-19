// Where the dots of the match line go. Pure (no React), so a script can run it on every recruiter.
// Along the axis a dot sits where its score puts it, on one linear scale that also covers the fit values of the popularity rings.
// Sideways (away from the axis) is only room-making.

export interface LayoutDot {
  roleId: string;
  score: number;
  /** Number on the circle, or null for a small dot. */
  order: number | null;
  passed: boolean;
}
export interface LayoutIn<T extends LayoutDot> {
  dots: T[];
  /** Fit-alone value per role (popularity on), so a ring is never off the axis. */
  fits?: Map<string, number>;
  /** No history: the one fit value every role shares; the scale covers it. */
  flatFit?: number | null;
  /** Length of the axis in px. */
  len: number;
  /** Room kept at both ends of the axis. */
  A0: number;
  /** Room at the strong end, when it differs from `A0`. */
  top?: number;
  /** The widest a stack may grow away from the axis. */
  maxStack: number;
  /** Diameter of an unnumbered dot. */
  dotD: number;
  /** The scale is taken from these (the whole ranked list) so it does not move when roles are hidden; default: the dots. */
  scaleDots?: { roleId: string; score: number }[];
}

/** Roles to park under a break in the axis: the weakest few, when the gap above them would waste over 20% of the axis. */
export function outlierCut(scoresDesc: number[]): number {
  const n = scoresDesc.length;
  const range = scoresDesc[0] - scoresDesc[n - 1];
  if (n < 4 || range <= 0) return n;
  let best = n, bestGap = 0.2 * range;
  for (let m = n - Math.max(1, Math.floor(n / 4)); m < n; m++) {
    const gap = scoresDesc[m - 1] - scoresDesc[m];
    if (gap > bestGap) { best = m; bestGap = gap; }
  }
  return best;
}

export interface StackItem<T> {
  dot: T;
  /** Place along the axis, in px, from whatever the chart is sorted by. Stacking never moves it. */
  along: number;
  order: number | null;
  passed: boolean;
}

/**
 * Sideways room-making: each circle takes the free place nearest the axis (on it, or just touching a neighbour). Knows nothing about scores.
 * Numbered circles choose first so they keep clear of each other; dots fill the space that is left. Items are taken in the order given.
 */
export function stackDots<T>(items: StackItem<T>[], maxStack: number, dotD: number) {
  type P = { dot: T; along: number; off: number; d: number; kind: 'num' | 'dot' | 'hollow' };
  const build = (big: number, gap: number) => {
    const placed: P[] = [];
    for (const it of [...items.filter((r) => r.order !== null && !r.passed), ...items.filter((r) => r.order === null || r.passed)]) {
      const kind: P['kind'] = it.passed ? 'hollow' : it.order !== null ? 'num' : 'dot';
      const d = kind === 'dot' ? dotD : big;
      const along = it.along;
      const near = placed.filter((q) => Math.abs(q.along - along) < (q.d + d) / 2 + gap);
      const free = (off: number) => near.every((q) => Math.hypot(q.along - along, q.off + q.d / 2 - off - d / 2) >= (q.d + d) / 2 + gap - 0.01);
      const spots = [0, ...near.map((q) => q.off + q.d / 2 - d / 2 + Math.sqrt(((q.d + d) / 2 + gap) ** 2 - (q.along - along) ** 2))].filter((o) => o >= 0).sort((a, b) => a - b);
      placed.push({ dot: it.dot, along, off: spots.find(free) ?? spots[spots.length - 1], d, kind });
    }
    return placed;
  };
  const extent = (ps: P[]) => Math.max(...ps.map((q) => q.off + q.d));
  // Numbered circles shrink a little to fit (never the dots). If the stack still does not fit, every offset is squeezed evenly so the circles overlap.
  let scale = 1, placed = build(22, 2);
  while (extent(placed) > maxStack && scale > 0.4) {
    scale -= 0.1;
    placed = build(Math.max(16, 22 * scale), Math.max(0.5, 2 * scale));
  }
  let squeezed = scale < 1;
  if (extent(placed) > maxStack) {
    squeezed = true;
    const maxOff = Math.max(...placed.map((q) => q.off));
    const dMax = Math.max(...placed.map((q) => q.d));
    const f = maxOff > 0 ? Math.max(0, (maxStack - dMax) / maxOff) : 1;
    placed = placed.map((q) => ({ ...q, off: q.off * f }));
  }
  return { placed, squeezed, extent: extent(placed) };
}

const ZONE = 36;
const BREAK = 16;
/** The break is decided with this many of the strongest numbered, as the page first draws the chart. */
const DECIDE_NUMBERED = 10;

export function layoutDots<T extends LayoutDot>(p: LayoutIn<T>) {
  const { len, A0, maxStack, dotD, top = A0 } = p;
  const ordered = [...p.dots].sort((a, b) => b.score - a.score);
  const whole = [...(p.scaleDots ?? p.dots)].sort((a, b) => b.score - a.score);
  const scores = whole.map((d) => d.score);
  const cut = outlierCut(scores);

  /** `firstDrawn`: the strongest numbered and nothing passed, whatever is listed now. */
  const plan = (m: number, firstDrawn = false) => {
    const hasOut = m < whole.length;
    const mainEnd = hasOut ? len - A0 - ZONE - BREAK : len - A0;
    const outIds = new Set(whole.slice(m).map((d) => d.roleId));
    const vals = (a: { roleId: string; score: number }[]) => a.flatMap((d) => { const f = p.fits?.get(d.roleId); return f === undefined ? [d.score] : [d.score, f]; });
    const mainV = [...vals(whole.slice(0, m)), ...(p.flatFit != null ? [p.flatFit] : [])];
    const outV = vals(whole.slice(m));
    const hi = Math.max(...mainV), lo = Math.min(...mainV);
    const zHi = outV.length ? Math.max(...outV) : 0, zLo = outV.length ? Math.min(...outV) : 0;
    const cutHi = scores[m] ?? 0;
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    /** Distance along the axis from the strong end, linear in the value; the weakest few have their own scale under the break. */
    const dOf = (s: number, zone = hasOut && s <= cutHi) => {
      if (zone) return zHi === zLo ? len - A0 - ZONE / 2 : len - A0 - ZONE + ((zHi - clamp(s, zLo, zHi)) / (zHi - zLo)) * ZONE;
      return hi === lo ? (top + mainEnd) / 2 : top + ((hi - clamp(s, lo, hi)) / (hi - lo)) * (mainEnd - top);
    };
    const along = (d: { roleId: string; score: number }) => dOf(d.score, outIds.has(d.roleId));
    const { placed, squeezed, extent } = stackDots<T>(
      firstDrawn
        ? whole.map((dot, i) => ({ dot: dot as T, along: along(dot), order: i < DECIDE_NUMBERED ? i + 1 : null, passed: false }))
        : ordered.map((dot) => ({ dot, along: along(dot), order: dot.order, passed: dot.passed })),
      maxStack, dotD,
    );
    return { placed, squeezed, m, hi, lo, dOf, mainEnd, hasOut, cutHi, extent };
  };

  // The axis break is for a recruiter whose weakest roles would otherwise squeeze the rest. It must not depend on which
  // roles are numbered or passed: the window numbers them, and a scale that changes under a dragged handle makes it jump.
  const broken = cut < whole.length && plan(whole.length, true).squeezed;
  const best = plan(broken ? cut : whole.length);
  const { placed, dOf, hasOut, mainEnd, hi, lo, cutHi } = best;

  // The pointing area of a dot: as wide as its neighbours allow (half the distance to the nearest other one), 5 to 14px.
  const hitR = new Map<string, number>();
  for (const q of placed) {
    if (q.kind !== 'dot') continue;
    let near = Infinity;
    for (const o of placed) {
      if (o === q) continue;
      const dd = Math.hypot(o.along - q.along, o.off + o.d / 2 - q.off - q.d / 2);
      if (dd < near) near = dd;
    }
    hitR.set(q.dot.roleId, Math.min(14, Math.max(q.d / 2 + 0.5, near / 2)));
  }
  const breakAt = hasOut ? mainEnd + BREAK / 2 : null;
  const mainLo = scores[best.m - 1], outLo = scores[scores.length - 1];
  /** Where a level is drawn: its place on the axis, at the break inside the gap, and just past the last dot beyond either end. */
  const levelD = (s: number) => {
    if (s >= scores[0]) return top - 15;
    if (s <= outLo) return len - A0 + 15;
    if (breakAt !== null && s < mainLo && s > cutHi) return breakAt;
    return dOf(s);
  };
  void hi; void lo;
  return { placed, stack: best.extent, dOf, levelD, breakAt, hitR, squeezed: best.squeezed, alongOf: new Map(placed.map((q) => [q.dot.roleId, q.along])), outIds: new Set(whole.slice(best.m).map((d) => d.roleId)) };
}
