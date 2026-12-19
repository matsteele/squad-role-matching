'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import { INK, LEVEL_GUTTER, LEVEL_LABEL, LevelHandle, LevelText, type LevelProps } from './LevelLine';
import RangeControl from './RangeControl';
import type { Range } from './range';
import { layoutDots } from './dotLayout';
import { chartLine, otherLine, sentence, type PopResult } from '@/matching/popularity';

export interface LineRole {
  roleId: string;
  title: string;
  company: string;
  location: string | null;
  score: number;
}
export interface LineDot extends LineRole {
  /** Place in the list (1-based). */
  place: number;
  /** Number on the circle: every role listed as a card, and places 1 to 10 outside the window; else null. */
  order: number | null;
  passed: boolean;
  saved: boolean;
  good: boolean;
  /** Pins are set and this role misses one (or lists nothing for it): drawn as an outline. */
  missesPin?: boolean;
}

const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';
const INK2 = '#4E5665';
const GREY = '#6B7380'; // 4.8:1 on white
/** Unnumbered dots: 9px across at every size. */
const DOT = 9;
const LINE = '#C5CAD3';

/** The window: which places are listed, the score range they cover (the purple band), the sentence that says it, and how to change it. */
export interface RangeWindow {
  lo: number; hi: number; text: string;
  range: Range; total: number;
  /** Places a handle may rest on (roles that meet the pins when pins are set). */
  cands: number[];
  roleText: (place: number) => string;
  onChange: (r: Range) => void;
}

/** What popularity did to each role, and which role the chart shows when no dot is pointed at. */
export interface PopChart {
  res: PopResult;
  /** The card pointed at or focused, or whose Popularity fact is open. */
  active: string | null;
  /** The listed role with the largest move (null when none moved). */
  fallback: string | null;
}

interface Placed extends LineDot { along: number; off: number; d: number; kind: 'num' | 'dot' | 'hollow' }

function useBox<T extends HTMLElement>(): [(el: T | null) => void, number, number] {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const obs = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    obs.current?.disconnect();
    obs.current = null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setBox({ w: Math.floor(r.width), h: Math.floor(r.height) });
    obs.current = new ResizeObserver(([e]) => setBox({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    obs.current.observe(el);
  }, []);
  useEffect(() => () => obs.current?.disconnect(), []);
  return [ref, box.w, box.h];
}

export default function MatchLine({
  dots, loading, caption, highlight, onSelect, animateToken = 0, vertical = false, range = null, level = null, viewing, pop = null, scaleDots,
}: {
  dots: LineDot[];
  loading: boolean;
  caption: string;
  /** Role ids to outline (card hovered or expanded). */
  highlight: Set<string>;
  onSelect: (roleId: string) => void;
  /** Changes when the list was re-ranked: dots then glide to their new places (about 400 ms; none with reduced motion). */
  animateToken?: number;
  /** Vertical rail (strongest at the top) instead of the horizontal line (strongest at the right). */
  vertical?: boolean;
  /** Cards in view: their circles get a light outline. */
  viewing?: Set<string>;
  /** The window of listed roles, drawn as a band and used as a control. */
  range?: RangeWindow | null;
  /** The alert level line. Without it the rail looks exactly as before. */
  level?: LevelProps | null;
  /** Popularity: a ring where fit alone would place a role and a line to its place, for one role at a time. */
  pop?: PopChart | null;
  /** The whole ranked list, for the scale: it stays put when roles are hidden. Default: the dots given. */
  scaleDots?: { roleId: string; score: number }[];
}) {
  const [ref, width, height] = useBox<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[]; id?: string; note?: string[] } | null>(null);
  const pointer = useRef<string>('mouse');
  /** Touch: the first tap on a dot names it, the second goes to it. */
  const tapped = useRef<string | null>(null);
  const len = vertical ? height : width;
  /** The axis is the chart's left edge; dots grow right from just beside it. */
  const AXIS_X = 1;
  const DOT0 = 8;
  /** Horizontal chart: gap between the line and the first dot. */
  const BASE = 5;
  const GUT = level ? LEVEL_GUTTER : 0;
  // With a level line the axis ends keep room for the line to sit just past the last dot, clear of the end texts.
  const A0 = vertical ? (level ? 42 : 30) : (level ? 30 : 16);
  const END = vertical ? 22 : 1;
  // Vertical: a 14px strip for the popularity lane sits between the stacks and the bell gutter.
  const LANE_X = width - GUT - 7;
  const maxStack = vertical ? Math.max(40, LANE_X - 7 - DOT0) : width < 600 ? 120 : 110;
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [winDrag, setWinDrag] = useState(false);

  const layout = useMemo(() => {
    if (!width || !len || dots.length === 0) return null;
    const fits = pop?.res.mode === 'on' ? new Map([...pop.res.roles].map(([id, r]) => [id, r.fit])) : undefined;
    const flatFit = pop?.res.mode === 'flat' ? pop.res.flatFit : null;
    const r = layoutDots({ dots, fits, flatFit, len, A0, maxStack, dotD: DOT, scaleDots });
    const placed: Placed[] = r.placed.map((q) => ({ ...q.dot, along: q.along, off: q.off, d: q.d, kind: q.kind }));
    return { placed, stack: r.stack, dOf: r.dOf, levelD: r.levelD, breakAt: r.breakAt, hitR: r.hitR, outIds: r.outIds, alongOf: r.alongOf };
  }, [dots, scaleDots, width, len, maxStack, A0, pop?.res]);

  const TOP = vertical ? 0 : level ? LEVEL_GUTTER : 18; // horizontal: the handle's gutter above the plot, or room for the axis name
  const lineY = (layout?.stack ?? 0) + BASE + 8 + TOP; // horizontal: distance from the top of the svg to the line
  const pt = useCallback((p: Placed) => (vertical
    ? { x: DOT0 + p.off + p.d / 2, y: p.along }
    : { x: width - p.along, y: lineY - BASE - p.off - p.d / 2 }), [vertical, width, lineY]);

  // Re-rank animation: positions are interpolated in state so the DOM order (tab order) never changes.
  const shown = useRef<Map<string, { x: number; y: number }>>(new Map());
  const active = useRef(false);
  const lastToken = useRef(animateToken);
  const prevTargets = useRef<Map<string, { x: number; y: number }>>(new Map());
  const [, force] = useState(0);
  useEffect(() => {
    if (!layout) return;
    const target = new Map(layout.placed.map((p) => [p.roleId, pt(p)]));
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
  }, [layout, pt, animateToken]);

  const ready = !loading && !!layout && (!vertical || height > 0);
  const rangeLine = range ? <Box component="p" role="status" sx={{ m: 0, mb: 0.5, fontSize: 12, fontWeight: 600, color: PRI_D }}>{range.text}</Box> : null;

  if (!ready || !layout) {
    return (
      <Box sx={vertical ? { height: '100%', display: 'flex', flexDirection: 'column' } : { mb: 2 }} aria-hidden={loading}>
        <Box ref={ref} sx={vertical ? { flex: 1, minHeight: 0 } : undefined}>
          <Skeleton variant="rounded" height={vertical ? '100%' : 96} sx={vertical ? { minHeight: 200 } : undefined} />
        </Box>
      </Box>
    );
  }

  const { placed } = layout;
  const font = 12;
  const flatRow = !vertical && pop?.res.mode === 'flat' && pop.res.flatFit !== null;
  const axisY = lineY + 51 + (flatRow ? 16 : 0); // below the window's grips, which hang under the popularity lane
  const BOT = lineY + 15; // horizontal: bottom of the window band, under the lane
  const H = vertical ? height : axisY + 8;
  const nums = placed.filter((p) => p.kind === 'num').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const R = 11;
  // The window: a soft band over the score range in view, at least one circle tall, padded so circles sit inside it.
  let band: { a0: number; a1: number } | null = null;
  if (range) {
    const dA = layout.dOf(range.hi), dB = layout.dOf(range.lo);
    let a0 = Math.min(dA, dB) - R - 5, a1 = Math.max(dA, dB) + R + 5;
    if (a1 - a0 < 2 * R + 6) { const c = (a0 + a1) / 2; a0 = c - R - 3; a1 = c + R + 3; }
    band = { a0, a1 };
  }
  const alongs = dots.map((d) => layout.alongOf.get(d.roleId) ?? 0);
  const bandRect = band && (vertical
    ? { x: 1, y: band.a0, w: width - 1 - GUT, h: band.a1 - band.a0 }
    : { x: width - band.a1, y: TOP, w: band.a1 - band.a0, h: BOT - TOP });
  // Axis line: one piece, or two with a break mark when the weakest roles sit apart.
  const seg = (d0: number, d1: number) => (vertical
    ? { x1: AXIS_X, x2: AXIS_X, y1: d0, y2: d1 }
    : { x1: width - d0, x2: width - d1, y1: lineY, y2: lineY });
  const axisX = vertical ? AXIS_X : 0;
  const cross = (d: number) => (vertical ? { x: axisX, y: d } : { x: width - d, y: lineY });
  const axisParts = layout.breakAt === null ? [seg(END, len - END)] : [seg(END, layout.breakAt - 3), seg(layout.breakAt + 3, len - END)];
  const brk = layout.breakAt === null ? null : [cross(layout.breakAt - 3), cross(layout.breakAt + 3)];

  // The level line and its label.
  const posMin = A0 - 15, posMax = len - A0 + 15;
  const levelAtD = level ? layout.levelD(level.score) : 0;
  const lineD = dragPos ?? levelAtD;
  type R = { x0: number; x1: number; y0: number; y1: number };
  let label: { x: number; y: number; anchor: 'start' | 'end' } | null = null;
  if (level) {
    const LW = 152, LH = 15;
    if (vertical) {
      const x1 = width - GUT - 6;
      const obst: R[] = placed.map((p) => { const c = pt(p); const r = p.d / 2 + (p.kind === 'num' ? 8 : 3); return { x0: c.x - r, x1: c.x + r, y0: c.y - r, y1: c.y + r }; });
      if (band) for (const e of [band.a0, band.a1]) obst.push({ x0: width - GUT - 44, x1: width - GUT, y0: e - 17, y1: e + 17 });
      obst.push({ x0: 0, x1: 108, y0: 2, y1: 19 }, { x0: 0, x1: 108, y0: H - 17, y1: H });
      for (const dy of [-LH - 4, 4]) {
        const r: R = { x0: x1 - LW, x1, y0: lineD + dy, y1: lineD + dy + LH };
        if (r.y0 < 0 || r.y1 > H) continue;
        if (!obst.some((o) => o.x0 < r.x1 && o.x1 > r.x0 && o.y0 < r.y1 && o.y1 > r.y0)) { label = { x: x1, y: r.y0 + 12, anchor: 'end' }; break; }
      }
    } else {
      const hx = width - lineD;
      label = hx - 28 - LW > 0 ? { x: hx - 24, y: 25, anchor: 'end' } : { x: hx + 24, y: 25, anchor: 'start' };
    }
  }
  const lx = vertical ? 0 : width - lineD;

  // Popularity: one role at a time, the dot pointed at or focused, else the card in focus, else the listed role that moved most.
  const shownId = pop && pop.res.mode === 'on' ? [tip?.id, pop.active, pop.fallback].find((id) => id && pop.res.roles.has(id)) ?? null : null;
  let popMarks: ReactNode = null;
  if (pop && pop.res.mode === 'on' && shownId) {
    const info = pop.res.roles.get(shownId)!;
    const p = placed.find((q) => q.roleId === shownId);
    if (p) {
      const zone = layout.outIds.has(shownId);
      const df = layout.dOf(info.fit, zone), dp = layout.dOf(info.score, zone);
      const at = (d: number) => (vertical ? { x: LANE_X, y: d } : { x: width - d, y: lineY + 8 });
      const a = at(df), b = at(dp), c = pt(p);
      popMarks = (
        <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
          {vertical
            ? <line x1={c.x + p.d / 2} y1={b.y} x2={b.x} y2={b.y} stroke={PRI_D} strokeWidth={1} strokeOpacity={0.45} />
            : <line x1={b.x} y1={c.y + p.d / 2} x2={b.x} y2={b.y} stroke={PRI_D} strokeWidth={1} strokeOpacity={0.45} />}
          {Math.abs(df - dp) > 4 && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={PRI_D} strokeWidth={1.5} />}
          <circle cx={b.x} cy={b.y} r={2.5} fill={PRI_D} />
          <circle cx={a.x} cy={a.y} r={3.5} fill="#fff" stroke={PRI_D} strokeWidth={1.5} />
        </g>
      );
    }
  }
  // No history: one ring on the axis at the fit every role shares.
  if (pop && pop.res.mode === 'flat' && pop.res.flatFit !== null) {
    const d = layout.dOf(pop.res.flatFit, false);
    const x = vertical ? AXIS_X : width - d, y = vertical ? d : lineY;
    const room = vertical && !placed.some((q) => Math.abs(q.along - d) < 12);
    popMarks = (
      <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
        <circle cx={x} cy={y} r={4.5} fill="#fff" stroke={PRI_D} strokeWidth={1.5} />
        {room && <text x={AXIS_X + 12} y={y + 4} fontSize={font} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">Same fit for every role</text>}
        {!vertical && <text x={Math.min(Math.max(x, 70), width - 70)} y={lineY + 47} fontSize={font} fill={INK} textAnchor="middle">Same fit for every role</text>}
      </g>
    );
  }
  /** The popover lines for one role: what popularity did, and what the count is. */
  const popNote = (id: string) => { const r = pop?.res.roles.get(id); return pop && r ? [sentence(r, pop.res), otherLine(r)] : []; };
  const popLabel = (id: string) => popNote(id).join(' ');

  return (
    <Box
      sx={{
        position: 'relative', mb: vertical ? 0 : 2, ...(vertical ? { height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 } : {}),
        '& .win': { transition: 'all 150ms ease-out' },
        '& .win.drag': { transition: 'none' },
        '& .lvl': { transition: 'transform 150ms ease-out' },
        '& .lvl.drag': { transition: 'none' },
        '@media (prefers-reduced-motion: reduce)': { '& .win': { transition: 'none' }, '& .lvl': { transition: 'none' } },
      }}
    >
      {rangeLine}
      <Box ref={ref} sx={vertical ? { position: 'relative', flex: 1, minHeight: 0 } : { position: 'relative' }}>
        <svg
          width={width} height={H} role="group"
          aria-label={`Your ${dots.length} open roles on a line for strength of match, from ${vertical ? 'stronger at the top to weaker at the bottom' : 'weaker on the left to stronger on the right'}. The top ${nums.length} are numbered buttons in order; the rest are small dots.`}
          style={{ display: 'block', overflow: 'visible', pointerEvents: 'none', zIndex: 1, ...(vertical ? { position: 'absolute', inset: 0 } : { position: 'relative' }) }}
        >
          {bandRect && (
            <rect className={winDrag ? 'win drag' : 'win'} aria-hidden="true" style={{ x: bandRect.x, y: bandRect.y, width: bandRect.w, height: bandRect.h }}
              rx={Math.min(14, bandRect.h / 2, bandRect.w / 2)} fill={PRI_L} stroke={PRI} strokeOpacity={0.5} strokeWidth={1} />
          )}
          {axisParts.map((a, i) => <line key={i} {...a} stroke={LINE} strokeWidth={1.5} strokeLinecap="round" />)}
          {brk && brk.map((c, i) => (
            <line key={i} x1={c.x - (vertical ? 5 : 2)} y1={c.y + (vertical ? 2 : 5)} x2={c.x + (vertical ? 5 : 2)} y2={c.y - (vertical ? 2 : 5)} stroke={INK2} strokeWidth={1.25} strokeLinecap="round" />
          ))}
          {level && (
            <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
              <g className={dragPos !== null ? 'lvl drag' : 'lvl'} style={{ transform: vertical ? `translate(0px, ${lineD}px)` : `translate(${lx}px, 0px)` }}>
                {vertical
                  ? <line x1={0} x2={width - GUT / 2} y1={0} y2={0} stroke={INK} strokeWidth={2} />
                  : <line x1={0} x2={0} y1={TOP / 2} y2={lineY + 4} stroke={INK} strokeWidth={2} />}
              </g>
              {label && <text x={label.x} y={label.y} textAnchor={label.anchor} fontSize={font} fontWeight={600} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">{LEVEL_LABEL}</text>}
            </g>
          )}
          {popMarks}
          {[...placed.filter((p) => p.kind !== 'num'), ...nums].map((p) => {
            const base = pt(p);
            const at = active.current ? shown.current.get(p.roleId) : undefined;
            const px = at?.x ?? base.x;
            const c = at?.y ?? base.y;
            if (p.kind === 'dot') {
              const name = p.missesPin ? `${p.title} (misses a pin)` : p.title;
              const tipHere = { x: px, y: c - p.d / 2 - 6, lines: [`${p.place}. ${name}`, p.company], note: popNote(p.roleId), id: p.roleId };
              return (
                <g key={p.roleId} style={{ cursor: 'pointer' }} pointerEvents="all"
                  onPointerDown={(e) => { pointer.current = e.pointerType; }}
                  onMouseEnter={() => setTip(tipHere)} onMouseLeave={() => setTip((t) => (t?.id === p.roleId ? null : t))}
                  onClick={() => { if (pointer.current === 'touch' && tapped.current !== p.roleId) { tapped.current = p.roleId; setTip(tipHere); return; } tapped.current = null; onSelect(p.roleId); }}>
                  <circle cx={px} cy={c} r={layout.hitR.get(p.roleId) ?? p.d / 2} fill="transparent" />
                  <circle cx={px} cy={c} r={p.missesPin ? p.d / 2 - 0.75 : p.d / 2} fill={p.missesPin ? '#fff' : GREY} stroke={p.missesPin ? GREY : '#fff'} strokeWidth={p.missesPin ? 1.5 : 1} paintOrder="stroke" />
                </g>
              );
            }
            if (p.kind === 'hollow') {
              const k = (p.d / 2 - 1) * 0.62;
              return (
                <g key={p.roleId} pointerEvents="all" onMouseEnter={() => setTip({ x: px, y: c - p.d / 2 - 6, lines: [`${p.title} (not for you)`] })} onMouseLeave={() => setTip(null)}>
                  <circle cx={px} cy={c} r={p.d / 2 - 1} fill="#fff" stroke={GREY} strokeWidth={1.5} />
                  {/* A short strike keeps "not for you" apart from "misses a pin". */}
                  <line x1={px - k} y1={c + k} x2={px + k} y2={c - k} stroke={GREY} strokeWidth={1.5} strokeLinecap="round" />
                </g>
              );
            }
            const on = highlight.has(p.roleId);
            const showNum = p.d >= 16;
            const show = () => setTip({ x: px, y: c - p.d / 2 - 6, id: p.roleId, lines: [`${p.place}. ${p.title}`, p.company, ...(p.location ? [p.location] : []), ...(p.missesPin ? ['Misses a pin'] : [])], note: popNote(p.roleId) });
            return (
              <g
                key={p.roleId} role="button" tabIndex={0} pointerEvents="all" aria-label={`Number ${p.order}: ${p.title} at ${p.company}${p.saved ? ', saved' : ''}${p.good ? ', marked a good match' : ''}${p.missesPin ? ', misses a pin' : ''}. ${popLabel(p.roleId)} Go to this role.`}
                style={{ cursor: 'pointer', outline: 'none' }}
                onMouseEnter={show} onMouseLeave={() => setTip(null)} onFocus={show} onBlur={() => setTip(null)}
                onClick={() => onSelect(p.roleId)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(p.roleId); } }}
              >
                {(on || viewing?.has(p.roleId)) && <circle cx={px} cy={c} r={p.d / 2 + 3} fill="none" stroke={PRI_D} strokeWidth={on ? 2 : 1.5} strokeOpacity={on ? 1 : 0.5} />}
                <circle cx={px} cy={c} r={p.missesPin ? p.d / 2 - 0.75 : p.d / 2} fill={p.missesPin ? '#fff' : PRI} stroke={p.missesPin ? PRI : 'none'} strokeWidth={1.5} />
                {showNum && <text x={px} y={c + 4} textAnchor="middle" fontSize={p.d >= 20 ? 12 : 10} fontWeight={600} fill={p.missesPin ? PRI_D : '#fff'}>{p.order}</text>}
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
          {vertical ? (
            <>
              <text x={0} y={14} fontSize={font} fill={INK2}>Strength of match</text>
              <text x={0} y={H - 4} fontSize={font} fill={INK2}>Weaker</text>
            </>
          ) : (
            <>
              <text x={0} y={12} fontSize={font} fill={INK2}>Strength of match</text>
              <text x={0} y={axisY} fontSize={font} fill={INK2}>Weaker</text>
              <text x={width} y={axisY} fontSize={font} fill={INK2} textAnchor="end">Stronger</text>
            </>
          )}
        </svg>
        {range && band && (
          <RangeControl
            vertical={vertical} width={width} a0={band.a0} a1={band.a1} bandTop={TOP} bandBottom={BOT}
            range={range.range} total={range.total} alongs={alongs} cands={range.cands} roleText={range.roleText}
            onChange={range.onChange} dragging={winDrag} setDragging={setWinDrag}
          />
        )}
        {level && (
          <LevelHandle
            level={level} vertical={vertical} width={width} lineD={lineD} posMin={posMin} posMax={posMax}
            alongs={placed.map((p) => p.along)} scores={placed.map((p) => p.score)} dragging={dragPos !== null} setDrag={setDragPos}
          />
        )}
        {tip && (() => {
          const note = tip.note ?? [];
          const box = { position: 'absolute', bgcolor: '#161A22', color: '#fff', fontSize: 12, lineHeight: 1.33, px: 1, py: 0.5, borderRadius: '6px', pointerEvents: 'none', zIndex: 3 } as const;
          const lines = tip.lines.map((l, i) => <div key={i} style={i === 0 ? { fontWeight: 600 } : undefined}>{l}</div>);
          if (!note.length) return <Box role="tooltip" sx={{ ...box, left: Math.min(Math.max(tip.x, 70), width - 70), top: tip.y, transform: 'translate(-50%, -100%)', maxWidth: 240, textAlign: 'center' }}>{lines}</Box>;
          const body = <>{lines}<div style={{ marginTop: 4 }}>{note[0]}</div><div style={{ color: '#C9CED8' }}>{note[1]}</div></>;
          if (!vertical) return <Box role="tooltip" sx={{ ...box, left: 0, right: 0, top: BOT + 22, py: 1 }}>{body}</Box>;
          // Under the dot, or above it when that would leave the plot.
          const guess = 16 * (note.concat(tip.lines).reduce((n, l) => n + Math.ceil(l.length / 34), 0)) + 24;
          const below = tip.y + 6 + 0 + guess <= H;
          return <Box role="tooltip" sx={{ ...box, left: 8, width: width - 16, py: 1, top: below ? tip.y + 22 : tip.y - 10, transform: below ? 'none' : 'translateY(-100%)' }}>{body}</Box>;
        })()}
      </Box>
      {pop && <Box component="p" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', m: 0 }}>{chartLine(pop.res)}</Box>}
      {level && <LevelText level={level} />}
      {caption && <Box component="p" sx={{ m: 0, mt: level ? 1 : 0.5, color: INK2, fontSize: 12, lineHeight: level ? 1.35 : undefined }}>{caption}</Box>}
    </Box>
  );
}

/** Shown only while the group has keyboard focus (CSS :focus-visible on the parent). */
function FocusRing({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return <circle className="focus-ring" cx={cx} cy={cy} r={r} fill="none" stroke="#6B3BF5" strokeWidth={2} strokeDasharray="3 2" />;
}
