// The role chart follows the list's sort. Pure (no React), so a script can run it on every recruiter.
// axisFor says what the axis means for a sort. layoutAxis places the dots on it. spreadPlaces gives drag handles a position per place.
import type { RankedRole } from '@/app/_data/types';
import { payFor, recruitersOn, type SortKey } from './sort';

export type AxisSort = Exclude<SortKey, 'recommended'>;

export interface SortAxis {
  name: string;
  /** Text at the top (strong) end and the bottom end. */
  top: string;
  bottom: string;
  /** Larger value = nearer the top, always. null = not listed. */
  values: Map<string, number | null>;
  ticks: { value: number; label: string }[];
  /** Words for the roles that have no value, or null when every role has one. */
  missing: string | null;
  /** One line per role for a tooltip. */
  describe: Map<string, string>;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = (t: number, year: boolean) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ''}`;
};

/** Money as a short label: $400k, $12.5k, $1.2M. */
function money(v: number): string {
  const trim = (n: number) => String(Math.round(n * 10) / 10);
  if (v >= 1e6) return `$${trim(v / 1e6)}M`;
  if (v >= 1000) return `$${trim(v / 1000)}k`;
  return `$${Math.round(v)}`;
}

/** Round values (1, 2 or 5 times a power of ten) inside [lo, hi]: as many as fit up to five, and at least two when the range allows. */
function niceTicks(lo: number, hi: number, minStep: number): number[] {
  if (!(hi > lo)) return Number.isFinite(lo) ? [lo] : [];
  let best: number[] = [];
  let bestStep = 0;
  const start = Math.floor(Math.log10((hi - lo) / 5)) - 1;
  for (let k = start; k <= start + 4; k++) {
    for (const m of [1, 2, 5]) {
      const step = m * 10 ** k;
      if (step < minStep) continue;
      const first = Math.ceil(lo / step - 1e-9);
      const last = Math.floor(hi / step + 1e-9);
      const n = last - first + 1;
      if (n > 5 || n < 1) continue;
      if (n > best.length || (n === best.length && step > bestStep)) {
        best = Array.from({ length: n }, (_, i) => Math.round((first + i) * step * 1e6) / 1e6);
        bestStep = step;
      }
    }
  }
  return best;
}

/** First of the month (UTC) inside [lo, hi], on a step of 1, 2, 3, 6, 12 ... months: the step that gives the most ticks up to five. */
function monthTicks(lo: number, hi: number): number[] {
  const months: number[] = [];
  const d0 = new Date(lo);
  let y = d0.getUTCFullYear(), m = d0.getUTCMonth();
  for (let guard = 0; guard < 1200; guard++) {
    const t = Date.UTC(y, m, 1);
    if (t > hi) break;
    if (t >= lo) months.push(y * 12 + m);
    if (++m > 11) { m = 0; y++; }
  }
  let best: number[] = [];
  for (const step of [1, 2, 3, 6, 12, 24, 60, 120]) {
    const pick = months.filter((v) => v % step === 0);
    if (pick.length <= 5 && pick.length > best.length) best = pick;
  }
  return best.map((v) => Date.UTC(Math.floor(v / 12), v % 12, 1));
}

/** Drops a tick whose label an earlier tick already has. */
const distinct = (ticks: { value: number; label: string }[]) => {
  const seen = new Set<string>();
  return ticks.filter((t) => (seen.has(t.label) ? false : (seen.add(t.label), true)));
};

const time = (s: string) => { const t = Date.parse(s); return Number.isNaN(t) ? null : t; };

/** What the axis means for a sort, and each role's value on it. `sorted` is already in sort order. */
export function axisFor(sort: AxisSort, sorted: RankedRole[]): SortAxis {
  const values = new Map<string, number | null>();
  const describe = new Map<string, string>();
  const range = () => {
    const v = [...values.values()].filter((x): x is number => x !== null);
    return v.length ? { lo: Math.min(...v), hi: Math.max(...v) } : null;
  };
  const anyNull = () => [...values.values()].some((x) => x === null);

  if (sort === 'newest') {
    for (const r of sorted) {
      const t = time(r.postedAt);
      values.set(r.roleId, t);
      describe.set(r.roleId, t === null ? 'No date listed' : `Added ${dayLabel(t, true)}`);
    }
    const rg = range();
    const raw = rg ? monthTicks(rg.lo, rg.hi) : [];
    const firstYear = raw.length ? new Date(raw[0]).getUTCFullYear() : 0;
    const seenYear = new Set<number>();
    // Under a year, day and month say it all; the tooltip has the full date.
    const long = !!rg && rg.hi - rg.lo > 360 * 86_400_000;
    const ticks = raw.map((value) => {
      const y = new Date(value).getUTCFullYear();
      const first = !seenYear.has(y);
      seenYear.add(y);
      return { value, label: dayLabel(value, long && first && y > firstYear) };
    });
    return { name: 'Date added', top: 'Newer', bottom: 'Older', values, ticks: distinct(ticks), missing: anyNull() ? 'No date listed' : null, describe };
  }

  if (sort === 'pay') {
    for (const r of sorted) {
      const pay = payFor(r);
      values.set(r.roleId, pay);
      describe.set(r.roleId, pay === null ? 'Pay not known' : `Up to ${money(pay)}`);
    }
    const rg = range();
    const ticks = rg ? niceTicks(rg.lo, rg.hi, 1).map((value) => ({ value, label: money(value) })) : [];
    return { name: 'Pay', top: 'Higher', bottom: 'Lower', values, ticks: distinct(ticks), missing: anyNull() ? 'Pay not known' : null, describe };
  }

  if (sort === 'recruiters') {
    for (const r of sorted) {
      const n = recruitersOn(r);
      values.set(r.roleId, -n);
      describe.set(r.roleId, `${n} ${n === 1 ? 'recruiter' : 'recruiters'} in the last 60 days`);
    }
    const rg = range();
    const ticks = rg ? niceTicks(rg.lo, rg.hi, 1).map((value) => ({ value, label: String(Math.abs(value)) })) : [];
    return { name: 'Recruiters on it, last 60 days', top: 'Fewer', bottom: 'More', values, ticks: distinct(ticks), missing: null, describe };
  }

  // company: evenly spaced, one value per distinct company, in the order given
  let v = 0;
  let prev: string | null = null;
  for (const r of sorted) {
    if (prev !== null && r.company.localeCompare(prev, 'en', { sensitivity: 'base' }) !== 0) v -= 1;
    prev = r.company;
    values.set(r.roleId, v);
    describe.set(r.roleId, '');
  }
  const ticks = v === 0 ? [] : [{ value: 0, label: 'A' }]; // Z is the word at the end of the axis
  return { name: 'Company', top: 'A', bottom: 'Z', values, ticks, missing: null, describe };
}

// ---------------------------------------------------------------------------------------------------------------------

export interface AxisDot {
  roleId: string;
  /** Number on the circle, or null for a small dot. */
  order: number | null;
  passed: boolean;
}
export type AxisKind = 'num' | 'dot' | 'hollow';

const BREAK = 16;
const GAP = 2;
const BIG = 22;
const MAX_SHIFT = 28;

/**
 * Places the dots on a value axis. Along the axis a dot sits where its value puts it (linear, largest at A0).
 * Many roles share one value, so a circle that would stack too far sideways moves a little along the axis instead,
 * smallest move first, and the stack becomes a compact block around its true place.
 */
export function layoutAxis<T extends AxisDot>(p: {
  /** The roles drawn, in place order. May be fewer than `values` when filters hide some. */
  dots: T[];
  values: Map<string, number | null>;
  len: number;
  /** Room kept at both ends of the axis. */
  A0: number;
  /** Room kept at the strong end only, when it differs (the tall chart starts level with the first card). */
  top?: number;
  maxStack: number;
  dotD: number;
  zone: number;
}) {
  const { dots, values, len, A0, maxStack, dotD, zone } = p;
  const top = p.top ?? A0;
  const vOf = (d: T) => values.get(d.roleId) ?? null;
  // The scale covers every value given, so it stays put when a filter hides roles.
  const listed = [...values.values()].filter((x): x is number => x !== null);
  const anyNull = listed.length < values.size;
  const hasBreak = anyNull && listed.length > 0;
  const mainEnd = hasBreak ? len - A0 - zone - BREAK : len - A0;
  const missingAt = anyNull ? len - A0 - zone / 2 : null;
  const hi = listed.length ? Math.max(...listed) : 0;
  const lo = listed.length ? Math.min(...listed) : 0;
  const dOf = (v: number) => (hi === lo ? (top + mainEnd) / 2 : top + ((hi - v) / (hi - lo)) * (mainEnd - top));
  const baseOf = (d: T) => { const v = vOf(d); return v === null ? (missingAt as number) : dOf(v); };

  const order = [...dots.filter((d) => d.order !== null && !d.passed), ...dots.filter((d) => d.order === null || d.passed)];
  type P = { dot: T; along: number; off: number; d: number; kind: AxisKind };

  /** One pass. With `limit` = Infinity nothing shifts and the circles go as far out as they need. Returns null if some circle does not fit. */
  const build = (big: number, limit: number): P[] | null => {
    const placed: P[] = [];
    for (const dot of order) {
      const kind: AxisKind = dot.passed ? 'hollow' : dot.order !== null ? 'num' : 'dot';
      const d = kind === 'dot' ? dotD : big;
      const isMissing = vOf(dot) === null;
      const lowB = hasBreak && isMissing ? mainEnd + BREAK : top - 8;
      const highB = hasBreak && !isMissing ? mainEnd : len - A0 + 8;
      const base = baseOf(dot);
      /** The free sideways place nearest the axis at this position. */
      const spotAt = (along: number) => {
        const near: P[] = [];
        for (let i = 0; i < placed.length; i++) { const q = placed[i]; if (Math.abs(q.along - along) < (q.d + d) / 2 + GAP) near.push(q); }
        if (near.length === 0) return 0;
        const free = (off: number) => near.every((q) => Math.hypot(q.along - along, q.off + q.d / 2 - off - d / 2) >= (q.d + d) / 2 + GAP - 0.01);
        const spots = [0, ...near.map((q) => q.off + q.d / 2 - d / 2 + Math.sqrt(((q.d + d) / 2 + GAP) ** 2 - (q.along - along) ** 2))].filter((o) => o >= 0).sort((a, b) => a - b);
        return spots.find(free) ?? spots[spots.length - 1];
      };
      let done: P | null = null;
      const maxS = limit === Infinity ? 0 : MAX_SHIFT;
      for (let s = 0; s <= maxS && !done; s++) {
        for (const dir of s === 0 ? [1] : [1, -1]) {
          const along = base + dir * s;
          if (along < lowB - 1e-9 || along > highB + 1e-9) continue;
          const off = spotAt(along);
          if (off + d <= limit + 1e-9) { done = { dot, along, off, d, kind }; break; }
        }
      }
      if (!done) return null;
      placed.push(done);
    }
    return placed;
  };

  // The largest numbered size that fits: 22, else 16 (the smallest allowed) as a quick test, else the sizes between.
  let placed: P[] | null = build(BIG, maxStack);
  if (!placed) {
    const small = build(16, maxStack);
    if (small) {
      placed = small;
      for (const big of [20, 18]) { const t = build(big, maxStack); if (t) { placed = t; break; } }
    }
  }
  let squeezed = false;
  if (!placed) {
    // Last resort, as dotLayout does: circles stay at their true place and their offsets are squeezed evenly.
    squeezed = true;
    const raw = build(16, Infinity) as P[];
    const maxOff = Math.max(...raw.map((q) => q.off));
    const dMax = Math.max(...raw.map((q) => q.d));
    const f = maxOff > 0 ? Math.max(0, (maxStack - dMax) / maxOff) : 1;
    placed = raw.map((q) => ({ ...q, off: q.off * f }));
  }

  // The pointing area of a dot: half the distance to the nearest other one, 5 to 14px.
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
  // Back to place order.
  const rank = new Map(dots.map((d, i) => [d.roleId, i]));
  placed.sort((a, b) => (rank.get(a.dot.roleId) as number) - (rank.get(b.dot.roleId) as number));
  const stack = placed.length ? Math.max(...placed.map((q) => q.off + q.d)) : 0;
  return {
    placed,
    stack,
    dOf,
    breakAt: hasBreak ? mainEnd + BREAK / 2 : null,
    missingAt,
    hitR,
    alongOf: new Map(placed.map((q) => [q.dot.roleId, q.along])),
    /** True when the last resort ran and circles may overlap. */
    squeezed,
  };
}

/**
 * Positions for the drag handles, one per place. The closest ones (least squares) to `alongs` that rise by at least `minGap`
 * from each place to the next: subtract i*minGap, make the result non-decreasing (pool adjacent violators), add it back.
 * So every place in a stack of equal values can be reached by dragging.
 */
export function spreadPlaces(alongs: number[], minGap = 1.5): number[] {
  const blocks: { sum: number; n: number }[] = [];
  alongs.forEach((a, i) => {
    blocks.push({ sum: a - i * minGap, n: 1 });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1], a2 = blocks[blocks.length - 2];
      if (a2.sum / a2.n <= b.sum / b.n) break;
      blocks.pop();
      a2.sum += b.sum;
      a2.n += b.n;
    }
  });
  const out: number[] = [];
  for (const b of blocks) for (let k = 0; k < b.n; k++) out.push(b.sum / b.n + out.length * minGap);
  return out;
}
