'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import { useWidth } from '../performance/useWidth';

export interface LineRole {
  roleId: string;
  title: string;
  company: string;
  location: string | null;
  score: number;
}
export interface LineDot extends LineRole {
  /** Number on the circle (1-based) for the roles shown as cards, else null. */
  order: number | null;
  passed: boolean;
  saved: boolean;
  good: boolean;
}

const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const INK2 = '#4E5665';
const GREY = '#98A0AE';
const LINE = '#C5CAD3';
const MAX_STACK = 110;
const cut = (s: string, n = 28) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

interface Placed extends LineDot { x: number; bottom: number; d: number; kind: 'num' | 'dot' | 'hollow' }

export default function MatchLine({
  dots, loading, caption, highlight, onSelect, animateToken = 0,
}: {
  dots: LineDot[];
  loading: boolean;
  caption: string;
  /** Role ids to outline (card hovered or expanded). */
  highlight: Set<string>;
  onSelect: (roleId: string) => void;
  /** Changes when the list was re-ranked: dots then glide to their new places (about 400 ms; none with reduced motion). */
  animateToken?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);
  const narrow = width > 0 && width < 600;

  const layout = useMemo(() => {
    if (!width || dots.length === 0) return null;
    const padX = 16;
    const scores = dots.map((d) => d.score);
    const lo = Math.min(...scores), hi = Math.max(...scores);
    const xOf = (s: number) => (hi === lo ? width / 2 : padX + ((s - lo) / (hi - lo)) * (width - 2 * padX));
    const build = (big: number, small: number, gap: number) => {
      const placed: Placed[] = [];
      const ordered = [...dots].sort((a, b) => b.score - a.score);
      for (const dd of ordered) {
        const kind: Placed['kind'] = dd.passed ? 'hollow' : dd.order !== null ? 'num' : 'dot';
        // Under 600px only the first three keep the big numbered circle; 4 to 10 are plain accent dots.
        const d = kind === 'hollow' ? big : kind === 'num' ? (narrow && (dd.order ?? 99) > 3 ? Math.round(big * 0.5) : big) : small;
        const x = xOf(dd.score);
        let bottom = 4;
        for (const p of placed) if (Math.abs(p.x - x) < (p.d + d) / 2 + 1) bottom = Math.max(bottom, p.bottom + p.d + gap);
        placed.push({ ...dd, x, bottom, d, kind });
      }
      return placed;
    };
    const height = (ps: Placed[]) => Math.max(...ps.map((p) => p.bottom + p.d));
    // Shrink everything together until the stack fits; no dot is ever hidden.
    let scale = 1, placed = build(22, 8, 2);
    while (height(placed) > MAX_STACK && scale > 0.3) {
      scale -= 0.1;
      placed = build(Math.max(16, 22 * scale), Math.max(2, 8 * scale), Math.max(0.5, 2 * scale));
    }
    return { placed, stack: height(placed) };
  }, [dots, width, narrow]);

  // Re-rank animation: positions are interpolated in state so the DOM order (tab order) never changes.
  const shown = useRef<Map<string, { x: number; y: number }>>(new Map());
  const active = useRef(false);
  const lastToken = useRef(animateToken);
  const prevTargets = useRef<Map<string, { x: number; y: number }>>(new Map());
  const [, force] = useState(0);
  useEffect(() => {
    if (!layout) return;
    const lineYv = layout.stack + 8;
    const target = new Map(layout.placed.map((p) => [p.roleId, { x: p.x, y: lineYv - p.bottom - p.d / 2 }]));
    const from = new Map(prevTargets.current);
    prevTargets.current = target;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animateToken === lastToken.current || reduce || from.size === 0) {
      lastToken.current = animateToken;
      active.current = false;
      return;
    }
    lastToken.current = animateToken;
    active.current = true;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 400);
      const e = 1 - (1 - k) ** 3;
      const next = new Map<string, { x: number; y: number }>();
      for (const [id, tg] of target) {
        const f = from.get(id) ?? tg;
        next.set(id, { x: f.x + (tg.x - f.x) * e, y: f.y + (tg.y - f.y) * e });
      }
      shown.current = next;
      if (k >= 1) active.current = false;
      force((n) => n + 1);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [layout, animateToken]);

  if (loading || !layout) {
    return (
      <Box ref={ref} sx={{ mb: 2 }} aria-hidden={loading}>
        <Skeleton variant="rounded" height={96} />
      </Box>
    );
  }

  const { placed, stack } = layout;
  const lineY = stack + 8; // distance from top of svg to the line
  const font = 12;
  // Labels: below the line, only for the first three numbered roles, only with a free vertical leader.
  const labelable = placed.filter((p) => p.kind === 'num' && (p.order ?? 99) <= 3).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const labels: { p: Placed; text: string; x0: number; x1: number; row: number }[] = [];
  const maxLabels = narrow ? 1 : 3;
  const rows: { x0: number; x1: number }[][] = [[], []];
  for (const p of labelable) {
    if (labels.length >= maxLabels) break;
    if (p.bottom > 4) continue; // stacked above another dot: leader would cross it
    const text = cut(p.title);
    const w = text.length * 6.4 + 6;
    const left = p.x + w > width - 8;
    const x0 = left ? p.x + 4 - w : p.x - 4;
    const x1 = x0 + w;
    if (x0 < 4) continue;
    let row = -1;
    for (let r = 0; r < rows.length; r++) if (rows[r].every((b) => x1 + 8 < b.x0 || x0 - 8 > b.x1)) { row = r; break; }
    if (row < 0) continue;
    rows[row].push({ x0, x1 });
    labels.push({ p, text, x0, x1, row });
  }
  const rowY = (r: number) => lineY + 22 + r * 16;
  const axisY = lineY + 22 + (rows[1].length ? 2 : rows[0].length ? 1 : 0) * 16 + 4;
  const H = axisY + 8;
  const nums = placed.filter((p) => p.kind === 'num').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const cyOf = (p: Placed) => lineY - p.bottom - p.d / 2;

  return (
    <Box ref={ref} sx={{ position: 'relative', mb: 2 }}>
      <svg
        width={width} height={H} role="group"
        aria-label={`Your ${dots.length} open roles on a line from weaker to stronger match. The top ${nums.length} are numbered buttons in order; the rest are small dots.`}
        style={{ display: 'block', overflow: 'visible' }}
      >
        <line x1={8} x2={width - 8} y1={lineY} y2={lineY} stroke={LINE} strokeWidth={1.5} strokeLinecap="round" />
        {labels.map(({ p, text, x0, row }) => (
          <g key={p.roleId} aria-hidden="true">
            <line x1={p.x} x2={p.x} y1={lineY} y2={rowY(row) - font + 2} stroke={LINE} strokeWidth={1} />
            <text x={x0} y={rowY(row)} fontSize={font} fill="#161A22">{text}</text>
          </g>
        ))}
        {[...placed.filter((p) => p.kind !== 'num'), ...nums].map((p) => {
          const at = active.current ? shown.current.get(p.roleId) : undefined;
          const px = at?.x ?? p.x;
          const c = at?.y ?? cyOf(p);
          if (p.kind === 'dot') {
            return (
              <circle key={p.roleId} cx={px} cy={c} r={p.d / 2} fill={GREY}
                onMouseEnter={() => setTip({ x: px, y: c - p.d / 2 - 6, lines: [p.title] })} onMouseLeave={() => setTip(null)} />
            );
          }
          if (p.kind === 'hollow') {
            return (
              <circle key={p.roleId} cx={px} cy={c} r={p.d / 2 - 1} fill="#fff" stroke={GREY} strokeWidth={1.5}
                onMouseEnter={() => setTip({ x: px, y: c - p.d / 2 - 6, lines: [`${p.title} (not for you)`] })} onMouseLeave={() => setTip(null)} />
            );
          }
          const on = highlight.has(p.roleId);
          const showNum = !(narrow && (p.order ?? 99) > 3) && p.d >= 16;
          const show = () => setTip({ x: px, y: c - p.d / 2 - 6, lines: [p.title, p.company, ...(p.location ? [p.location] : [])] });
          return (
            <g
              key={p.roleId} role="button" tabIndex={0} aria-label={`Number ${p.order}: ${p.title} at ${p.company}${p.saved ? ', saved' : ''}${p.good ? ', marked a good match' : ''}. Go to this role.`}
              style={{ cursor: 'pointer', outline: 'none' }}
              onMouseEnter={show} onMouseLeave={() => setTip(null)} onFocus={show} onBlur={() => setTip(null)}
              onClick={() => onSelect(p.roleId)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(p.roleId); } }}
            >
              {on && <circle cx={px} cy={c} r={p.d / 2 + 3} fill="none" stroke={PRI_D} strokeWidth={2} />}
              <circle cx={px} cy={c} r={p.d / 2} fill={PRI} />
              {showNum && <text x={px} y={c + 4} textAnchor="middle" fontSize={p.d >= 20 ? 12 : 10} fontWeight={600} fill="#fff">{p.order}</text>}
              {p.saved && <path d="M0,-4.2 1.2,-1.4 4.2,-1.2 1.9,0.7 2.6,3.7 0,2 -2.6,3.7 -1.9,0.7 -4.2,-1.2 -1.2,-1.4Z" transform={`translate(${px + p.d / 2 - 1},${c - p.d / 2 + 1})`} fill="#F5B301" stroke="#fff" strokeWidth={1} />}
              {p.good && (
                <g transform={`translate(${px + p.d / 2 - 1},${c + p.d / 2 - 1})`}>
                  <circle r={5.5} fill="#fff" stroke="#15663F" strokeWidth={1} />
                  <path d="M-2.6,0.4 -0.9,2.2 2.8,-2.1" fill="none" stroke="#15663F" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
                </g>
              )}
              <FocusRing cx={px} cy={c} r={p.d / 2 + 4} />
            </g>
          );
        })}
        <text x={8} y={axisY} fontSize={font} fill={INK2}>Weaker match</text>
        <text x={width - 8} y={axisY} fontSize={font} fill={INK2} textAnchor="end">Stronger match</text>
      </svg>
      {tip && (
        <Box role="tooltip" sx={{ position: 'absolute', left: Math.min(Math.max(tip.x, 70), width - 70), top: tip.y, transform: 'translate(-50%, -100%)', bgcolor: '#161A22', color: '#fff', fontSize: 12, lineHeight: 1.33, px: 1, py: 0.5, borderRadius: '6px', pointerEvents: 'none', zIndex: 3, maxWidth: 240, textAlign: 'center' }}>
          {tip.lines.map((l, i) => <div key={i} style={i === 0 ? { fontWeight: 600 } : undefined}>{l}</div>)}
        </Box>
      )}
      <Box component="p" sx={{ m: 0, mt: 0.5, color: INK2, fontSize: 12 }}>{caption}</Box>
    </Box>
  );
}

/** Shown only while the group has keyboard focus (CSS :focus-visible on the parent). */
function FocusRing({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return <circle className="focus-ring" cx={cx} cy={cy} r={r} fill="none" stroke="#6B3BF5" strokeWidth={2} strokeDasharray="3 2" />;
}
