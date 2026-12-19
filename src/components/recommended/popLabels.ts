// Where the words at the two ends of the popularity marker go: clear of the circles, the window's grips and the bell.
// Pure (no React): rectangles in, places out. Text widths are estimates, on the generous side.

export interface Rect { l: number; t: number; r: number; b: number }
export interface Point { x: number; y: number }
export interface PopLabel { x: number; y: number; anchor: 'start' | 'end'; lines: string[] }
/** A place to try: `x` is where the text starts or ends, `y` the point it names. */
interface Spot { x: number; anchor: 'start' | 'end'; side: 'above' | 'below' | 'beside'; y: number; gap: number }

export const LABEL_SIZE = 11;
export const LABEL_LINE = 13;
const CHAR = 6;
/** Ends closer than this get one label for both. */
const NEAR = 12;
const EQUAL = [['Fit alone and with popularity are nearly equal'], ['Fit alone and with popularity', 'are nearly equal'], ['Fit alone and with', 'popularity are', 'nearly equal']];

const hit = (a: Rect, b: Rect) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

function fit(variants: string[][], spots: Spot[], taken: Rect[], width: number, height: number): PopLabel | null {
  for (const lines of variants) {
    const w = Math.max(...lines.map((s) => s.length)) * CHAR;
    const h = lines.length * LABEL_LINE;
    if (w > width) continue;
    for (const s of spots) {
      const l = Math.max(0, Math.min(width - w, s.anchor === 'start' ? s.x : s.x - w));
      const t = s.side === 'above' ? s.y - s.gap - h : s.side === 'below' ? s.y + s.gap : s.y - h / 2;
      const box = { l, t, r: l + w, b: t + h };
      if (t < 0 || box.b > height || taken.some((o) => hit(box, o))) continue;
      taken.push(box);
      return { x: s.anchor === 'start' ? l : box.r, y: t + 10, anchor: s.anchor, lines };
    }
  }
  return null;
}

/**
 * `a` is the ring (fit alone), `b` the dot (with popularity). Vertical chart: the ends are one above the other in a lane.
 * Horizontal chart: side by side under the line. Returns no labels when they cannot be kept clear.
 */
export function popLabels({ a, b, vertical, width, height, taken }: { a: Point; b: Point; vertical: boolean; width: number; height: number; taken: Rect[] }): PopLabel[] {
  const near = Math.hypot(a.x - b.x, a.y - b.y) < NEAR;
  if (vertical) {
    const out = (p: Point, side: 'above' | 'below'): Spot[] => [4, 18].flatMap((gap) => [p.x - 4, 2].map((x) => ({ x, anchor: 'start' as const, side, y: p.y, gap })));
    const beside = (p: Point): Spot => ({ x: p.x + 8, anchor: 'start', side: 'beside', y: p.y, gap: 0 });
    const [hi, lo] = a.y <= b.y ? [a, b] : [b, a];
    if (near) {
      const one = fit(EQUAL, [...out(hi, 'above'), ...out(lo, 'below'), beside(a)], taken, width, height);
      return one ? [one] : [];
    }
    const at = (p: Point) => [...out(p, p === hi ? 'above' : 'below'), beside(p)];
    const first = fit([['Fit alone']], at(a), taken, width, height);
    const second = fit([['With popularity']], at(b), taken, width, height);
    return first && second ? [first, second] : [];
  }
  const rows = [6, 20];
  if (near) {
    const x = (a.x + b.x) / 2;
    const one = fit(EQUAL, rows.flatMap((gap) => EQUAL[0].flatMap((s) => [x - (s.length * CHAR) / 2, x - 90, x - 4].map((l) => ({ x: l, anchor: 'start' as const, side: 'below' as const, y: a.y, gap })))), taken, width, height);
    return one ? [one] : [];
  }
  // Each label reaches away from the other end, so the two never cross.
  const at = (p: Point, other: Point): Spot[] => {
    const left = p.x < other.x;
    return rows.flatMap((gap) => (left ? [4, -8] : [-4, 8]).map((dx) => ({ x: p.x + dx, anchor: left ? 'end' : 'start', side: 'below', y: p.y, gap })));
  };
  const first = fit([['Fit alone']], at(a, b), taken, width, height);
  const second = fit([['With popularity']], at(b, a), taken, width, height);
  return first && second ? [first, second] : [];
}
