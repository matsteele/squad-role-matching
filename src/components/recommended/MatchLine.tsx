'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import { INK, LEVEL_GUTTER, SET_LINE, LevelHandle, SetBells, bellPlaces, type LevelProps } from './LevelLine';
import RangeControl, { gripCross } from './RangeControl';
import { LABEL_LINE, LABEL_SIZE, popLabels, type Rect } from './popLabels';
import type { Range } from './range';
import { layoutDots } from './dotLayout';
import { layoutAxis, spreadPlaces, type SortAxis } from './sortAxis';
import { chartLine, otherLine, sentence, type PopResult } from '@/matching/popularity';
import { GOLD, GOLD_EDGE } from '../starred/StarIcon';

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
  starred: boolean;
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

/** What popularity did to each role, and which role the chart shows it for. */
export interface PopChart {
  res: PopResult;
  /** The role whose card's Popularity fact is pointed at, focused or tapped; null shows nothing. */
  active: string | null;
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
  dots, loading, caption, highlight, onSelect, animateToken = 0, vertical = false, range = null, level = null, viewing, pop = null, scaleDots, axis = null, corner,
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
  /** Popularity: a ring where fit alone would place a role and a line to its place, for one role at a time and only while asked for. */
  pop?: PopChart | null;
  /** The whole ranked list, for the scale: it stays put when roles are hidden. Default: the dots given. */
  scaleDots?: { roleId: string; score: number }[];
  /** A sort other than the recommended one: the dots sit on this axis. The parent then passes no level and no pop. */
  axis?: SortAxis | null;
  /** Vertical: bottom left of the plot, on the line of the bottom word. Horizontal: under the chart, at the left. */
  corner?: ReactNode;
}) {
  const [ref, width, height] = useBox<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[]; id?: string; note?: string[] } | null>(null);
  const pointer = useRef<string>('mouse');
  /** Touch: the first tap on a dot names it, the second goes to it. */
  const tapped = useRef<string | null>(null);
  const len = vertical ? height : width;
  /** Vertical: the axis is the chart's right edge, next to the cards; dots grow left from just beside it. */
  const AXIS_X = width - 1;
  /** Tick gutter between the axis and the dots on a sorted vertical chart. */
  const TG = 44;
  const DOT0 = axis && vertical ? 8 + TG : 8;
  /** Horizontal chart: gap between the line and the first dot. */
  const BASE = 5;
  const GUT = level ? LEVEL_GUTTER : 0;
  // With a level line the axis ends keep room for the line to sit just past the last dot, clear of the end texts.
  const A0 = vertical ? (level ? 42 : 30) : (level ? 30 : 16);
  const END = vertical ? 22 : 1;
  // Vertical: the axis starts at the top of the plot, level with the first card, so the strong end keeps only room for a circle.
  const A1 = vertical ? 16 : A0;
  // Vertical: a 14px strip for the popularity lane sits between the stacks and the bell gutter.
  const LANE_X = GUT + 7;
  const maxStack = vertical ? (axis ? Math.min(150, Math.max(40, width - DOT0 - 34)) : Math.max(40, width - DOT0 - LANE_X - 7)) : width < 600 ? 120 : 110;
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [winDrag, setWinDrag] = useState(false);

  const layout = useMemo(() => {
    if (!width || !len || dots.length === 0) return null;
    if (axis) {
      const ax = layoutAxis({ dots, values: axis.values, len, A0, top: A1, maxStack, dotD: DOT, zone: vertical ? 46 : 80 }); // vertical: room for the group's label above its circles
      const placed: Placed[] = ax.placed.map((q) => ({ ...q.dot, along: q.along, off: q.off, d: q.d, kind: q.kind }));
      return { placed, stack: ax.stack, dOf: (v: number) => ax.dOf(v), levelD: (v: number) => ax.dOf(v), breakAt: ax.breakAt, hitR: ax.hitR, outIds: new Set<string>(), alongOf: ax.alongOf, missingAt: ax.missingAt };
    }
    const fits = pop?.res.mode === 'on' ? new Map([...pop.res.roles].map(([id, r]) => [id, r.fit])) : undefined;
    const flatFit = pop?.res.mode === 'flat' ? pop.res.flatFit : null;
    const r = layoutDots({ dots, fits, flatFit, len, A0, top: A1, maxStack, dotD: DOT, scaleDots });
    const placed: Placed[] = r.placed.map((q) => ({ ...q.dot, along: q.along, off: q.off, d: q.d, kind: q.kind }));
    return { placed, stack: r.stack, dOf: r.dOf, levelD: r.levelD, breakAt: r.breakAt, hitR: r.hitR, outIds: r.outIds, alongOf: r.alongOf, missingAt: null as number | null };
  }, [dots, scaleDots, width, len, maxStack, A0, A1, pop?.res, axis, vertical]);

  const TOP = vertical ? 0 : level ? LEVEL_GUTTER : 18; // horizontal: the handle's gutter above the plot, or room for the axis name
  const lineY = (layout?.stack ?? 0) + BASE + 8 + TOP; // horizontal: distance from the top of the svg to the line
  const pt = useCallback((p: Placed) => (vertical
    ? { x: width - DOT0 - p.off - p.d / 2, y: p.along }
    : { x: width - p.along, y: lineY - BASE - p.off - p.d / 2 }), [vertical, width, lineY, DOT0]);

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
  // Sorted chart: the roles with no value sit in their own group; its words show only when a dot is in it.
  const missingDots = axis && axis.missing ? placed.filter((q) => axis.values.get(q.roleId) == null) : [];
  const tickRow = !!axis && !vertical && (axis.ticks.length > 0 || missingDots.length > 0);
  const axisY = lineY + 51 + (flatRow ? 16 : 0) + (tickRow ? 16 : 0); // below the window's grips, which hang under the popularity lane
  const BOT = lineY + 15; // horizontal: bottom of the window band, under the lane
  const H = vertical ? height : axisY + 8;
  const nums = placed.filter((p) => p.kind === 'num').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const R = 11;
  // The window: a soft band over the score range in view, at least one circle tall, padded so circles sit inside it.
  let band: { a0: number; a1: number } | null = null;
  if (range) {
    let dA = layout.dOf(range.hi), dB = layout.dOf(range.lo);
    if (axis) {
      const inR = dots.filter((d) => d.place >= range.range.from && d.place <= range.range.to).map((d) => layout.alongOf.get(d.roleId) ?? 0);
      if (inR.length) { dA = Math.min(...inR); dB = Math.max(...inR); }
    }
    let a0 = Math.min(dA, dB) - R - 5, a1 = Math.max(dA, dB) + R + 5;
    if (a1 - a0 < 2 * R + 6) { const c = (a0 + a1) / 2; a0 = c - R - 3; a1 = c + R + 3; }
    band = { a0, a1 };
  }
  const alongs = dots.map((d) => layout.alongOf.get(d.roleId) ?? 0);
  const desc = (id: string) => axis?.describe.get(id) ?? '';
  const bandRect = band && (vertical
    ? { x: GUT, y: band.a0, w: width - 1 - GUT, h: band.a1 - band.a0 }
    : { x: width - band.a1, y: TOP, w: band.a1 - band.a0, h: BOT - TOP });
  // Axis line: one piece, or two with a break mark when the weakest roles sit apart.
  const seg = (d0: number, d1: number) => (vertical
    ? { x1: AXIS_X, x2: AXIS_X, y1: d0, y2: d1 }
    : { x1: width - d0, x2: width - d1, y1: lineY, y2: lineY });
  const axisX = vertical ? AXIS_X : 0;
  const cross = (d: number) => (vertical ? { x: axisX, y: d } : { x: width - d, y: lineY });
  const start = vertical ? 0 : END;
  const axisParts = layout.breakAt === null ? [seg(start, len - END)] : [seg(start, layout.breakAt - 3), seg(layout.breakAt + 3, len - END)];
  const brk = layout.breakAt === null ? null : [cross(layout.breakAt - 3), cross(layout.breakAt + 3)];

  // The level line and its label.
  const posMin = A1 - 15, posMax = len - A0 + 15;
  const draft = level?.draft ?? null;
  const levelAtD = draft ? layout.levelD(draft.score) : 0;
  const lineD = dragPos ?? levelAtD;
  // Set alerts keep their line at the true level; their bells spread along the gutter and away from the draft's handle.
  const setLines = level?.lines ?? [];
  const setDs = setLines.map((l) => layout.levelD(l.score));
  const setBells = bellPlaces(setDs, len, draft ? lineD : null);
  const lx = vertical ? 0 : width - lineD;

  // Popularity: nothing until the recruiter is on a card's Popularity fact, then that role only.
  const shownId = pop?.active && pop.res.roles.has(pop.active) && placed.some((q) => q.roleId === pop.active) ? pop.active : null;
  let popMarks: ReactNode = null;
  if (pop && pop.res.mode === 'on' && shownId) {
    const info = pop.res.roles.get(shownId)!;
    const p = placed.find((q) => q.roleId === shownId);
    if (p) {
      const zone = layout.outIds.has(shownId);
      const df = layout.dOf(info.fit, zone), dp = layout.dOf(info.score, zone);
      const at = (d: number) => (vertical ? { x: LANE_X, y: d } : { x: width - d, y: lineY + 8 });
      const a = at(df), b = at(dp), c = pt(p);
      // What the two labels must stay clear of: the circles, the marker itself, the window's grips, the bell and its line, the end words.
      const box = (x: number, y: number, rx: number, ry = rx): Rect => ({ l: x - rx, t: y - ry, r: x + rx, b: y + ry });
      const taken: Rect[] = [
        ...placed.map((q) => { const o = pt(q); return box(o.x, o.y, q.d / 2 + (q.starred ? 7 : q.kind === 'num' ? 3 : 1)); }),
        box(a.x, a.y, 5), box(b.x, b.y, 4),
        vertical ? { l: b.x, t: b.y - 2, r: c.x, b: b.y + 2 } : { l: b.x - 1, t: c.y, r: b.x + 1, b: b.y },
        ...(band ? [band.a0, band.a1].map((e) => (vertical
          ? box(gripCross(true, width, BOT, axis ? 0 : undefined), e, 15, 6)
          : box(width - e, gripCross(false, width, BOT), 6, 15))) : []),
        ...(draft ? (vertical
          ? [box(LEVEL_GUTTER / 2, lineD, 16), { l: 0, t: lineD - 2, r: width, b: lineD + 2 }]
          : [box(width - lineD, LEVEL_GUTTER / 2, 16), { l: width - lineD - 2, t: 0, r: width - lineD + 2, b: lineY + 4 }]) : []),
        // Set alerts: each bell, and its line at the true level.
        ...setLines.flatMap((_, i) => (vertical
          ? [box(LEVEL_GUTTER / 2, setBells[i], 14), { l: 0, t: setDs[i] - 1, r: width, b: setDs[i] + 1 }]
          : [box(width - setBells[i], LEVEL_GUTTER / 2, 14), { l: width - setDs[i] - 1, t: 0, r: width - setDs[i] + 1, b: lineY + 4 }])),
        ...(vertical ? [{ l: width - 46, t: H - 16, r: width, b: H }] : [{ l: 0, t: axisY - 11, r: 48, b: H }, { l: width - 54, t: axisY - 11, r: width, b: H }]),
      ];
      const labels = popLabels({ a, b, vertical, width, height: H, taken });
      popMarks = (
        <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
          {vertical
            ? <line x1={c.x - p.d / 2} y1={b.y} x2={b.x} y2={b.y} stroke={PRI_D} strokeWidth={1} strokeOpacity={0.45} />
            : <line x1={b.x} y1={c.y + p.d / 2} x2={b.x} y2={b.y} stroke={PRI_D} strokeWidth={1} strokeOpacity={0.45} />}
          {Math.abs(df - dp) > 4 && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={PRI_D} strokeWidth={1.5} />}
          <circle cx={b.x} cy={b.y} r={2.5} fill={PRI_D} />
          <circle cx={a.x} cy={a.y} r={3.5} fill="#fff" stroke={PRI_D} strokeWidth={1.5} />
          {labels.map((l) => (
            <text key={l.lines[0]} data-pop-label x={l.x} y={l.y} textAnchor={l.anchor} fontSize={LABEL_SIZE} fill={PRI_D} stroke="#fff" strokeWidth={3} paintOrder="stroke">
              {l.lines.map((s, i) => <tspan key={s} x={l.x} dy={i ? LABEL_LINE : 0}>{s}</tspan>)}
            </text>
          ))}
        </g>
      );
    }
  }
  // No history: one ring on the axis at the fit every role shares.
  if (pop && pop.res.mode === 'flat' && pop.res.flatFit !== null && shownId) {
    const d = layout.dOf(pop.res.flatFit, false);
    const x = vertical ? AXIS_X : width - d, y = vertical ? d : lineY;
    const room = vertical && !placed.some((q) => Math.abs(q.along - d) < 12);
    popMarks = (
      <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
        <circle cx={x} cy={y} r={4.5} fill="#fff" stroke={PRI_D} strokeWidth={1.5} />
        {room && <text x={AXIS_X - 12} y={y + 4} textAnchor="end" fontSize={font} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">Same fit for every role</text>}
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
      {vertical ? (
        // As tall as the "Sort by" row beside it, so the axis below starts where the first card does.
        <Box sx={{ flex: 'none', height: 48, '@media (pointer: coarse)': { height: 56 }, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', pb: 0.5, boxSizing: 'border-box' }}>
          <Box>{rangeLine}</Box>
          <Box component="p" sx={{ m: 0, fontSize: 12, textAlign: 'right', color: INK2 }}>{axis ? axis.name : 'Strength of match'}</Box>
        </Box>
      ) : rangeLine}
      <Box ref={ref} sx={vertical ? { position: 'relative', flex: 1, minHeight: 0 } : { position: 'relative' }}>
        <svg
          width={width} height={H} role="group"
          aria-label={`Your ${dots.length} open roles on a line for ${axis ? `${axis.name}, from ${axis.top} at the ${vertical ? 'top' : 'right'} to ${axis.bottom} at the ${vertical ? 'bottom' : 'left'}` : `strength of match, from ${vertical ? 'stronger at the top to weaker at the bottom' : 'weaker on the left to stronger on the right'}`}. The top ${nums.length} are numbered buttons in order; the rest are small dots.`}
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
              {setLines.map((l, i) => {
                const d = setDs[i], b = setBells[i];
                return vertical ? (
                  <g key={l.id}>
                    <line x1={GUT} x2={width} y1={d} y2={d} stroke={SET_LINE} strokeWidth={1} />
                    {Math.abs(b - d) > 1 && <line x1={GUT} x2={GUT - 10} y1={d} y2={b} stroke={SET_LINE} strokeWidth={1} />}
                  </g>
                ) : (
                  <g key={l.id}>
                    <line x1={width - d} x2={width - d} y1={TOP} y2={lineY + 4} stroke={SET_LINE} strokeWidth={1} />
                    {Math.abs(b - d) > 1 && <line x1={width - d} x2={width - b} y1={TOP} y2={TOP - 10} stroke={SET_LINE} strokeWidth={1} />}
                  </g>
                );
              })}
              {draft && (
                <g className={dragPos !== null ? 'lvl drag' : 'lvl'} style={{ transform: vertical ? `translate(0px, ${lineD}px)` : `translate(${lx}px, 0px)` }}>
                  {vertical
                    ? <line x1={GUT / 2} x2={width} y1={0} y2={0} stroke={INK} strokeWidth={2} strokeDasharray="6 4" />
                    : <line x1={0} x2={0} y1={TOP / 2} y2={lineY + 4} stroke={INK} strokeWidth={2} strokeDasharray="6 4" />}
                </g>
              )}
            </g>
          )}
          {popMarks}
          {[...placed.filter((p) => p.kind !== 'num'), ...nums].map((p) => {
            const base = pt(p);
            const at = active.current ? shown.current.get(p.roleId) : undefined;
            const px = at?.x ?? base.x;
            const c = at?.y ?? base.y;
            if (p.kind === 'dot') {
              const tipHere = { x: px, y: c - p.d / 2 - 6, lines: [`${p.place}. ${p.title}`, p.company, ...(desc(p.roleId) ? [desc(p.roleId)] : [])], note: popNote(p.roleId), id: p.roleId };
              return (
                <g key={p.roleId} style={{ cursor: 'pointer' }} pointerEvents="all"
                  onPointerDown={(e) => { pointer.current = e.pointerType; }}
                  onMouseEnter={() => setTip(tipHere)} onMouseLeave={() => setTip((t) => (t?.id === p.roleId ? null : t))}
                  onClick={() => { if (pointer.current === 'touch' && tapped.current !== p.roleId) { tapped.current = p.roleId; setTip(tipHere); return; } tapped.current = null; onSelect(p.roleId); }}>
                  <circle cx={px} cy={c} r={layout.hitR.get(p.roleId) ?? p.d / 2} fill="transparent" />
                  <circle cx={px} cy={c} r={p.d / 2} fill={GREY} stroke="#fff" strokeWidth={1} paintOrder="stroke" />
                </g>
              );
            }
            if (p.kind === 'hollow') {
              const k = (p.d / 2 - 1) * 0.62;
              return (
                <g key={p.roleId} pointerEvents="all" onMouseEnter={() => setTip({ x: px, y: c - p.d / 2 - 6, lines: [`${p.title} (not for you)`] })} onMouseLeave={() => setTip(null)}>
                  <circle cx={px} cy={c} r={p.d / 2 - 1} fill="#fff" stroke={GREY} strokeWidth={1.5} />
                  {/* A short strike keeps "not for you" apart from "misses a filter". */}
                  <line x1={px - k} y1={c + k} x2={px + k} y2={c - k} stroke={GREY} strokeWidth={1.5} strokeLinecap="round" />
                </g>
              );
            }
            const on = highlight.has(p.roleId);
            const showNum = p.d >= 16;
            const show = () => setTip({ x: px, y: c - p.d / 2 - 6, id: p.roleId, lines: [`${p.place}. ${p.title}`, p.company, ...(p.location ? [p.location] : []), ...(desc(p.roleId) ? [desc(p.roleId)] : [])], note: popNote(p.roleId) });
            return (
              <g
                key={p.roleId} role="button" tabIndex={0} pointerEvents="all" aria-label={`Number ${p.order}: ${p.title} at ${p.company}${p.starred ? ', bookmarked' : ''}. ${desc(p.roleId) ? `${desc(p.roleId)}. ` : ''}${popLabel(p.roleId)} Go to this role.`}
                style={{ cursor: 'pointer', outline: 'none' }}
                onMouseEnter={show} onMouseLeave={() => setTip(null)} onFocus={show} onBlur={() => setTip(null)}
                onClick={() => onSelect(p.roleId)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(p.roleId); } }}
              >
                {(on || viewing?.has(p.roleId)) && <circle cx={px} cy={c} r={p.d / 2 + 3} fill="none" stroke={PRI_D} strokeWidth={on ? 2 : 1.5} strokeOpacity={on ? 1 : 0.5} />}
                <circle cx={px} cy={c} r={p.d / 2} fill={PRI} />
                {showNum && <text x={px} y={c + 4} textAnchor="middle" fontSize={p.d >= 20 ? 12 : 10} fontWeight={600} fill="#fff">{p.order}</text>}
                {p.starred && (
                  <g transform={`translate(${px + p.d / 2 - 1},${c - p.d / 2 + 1})`}>
                    <path d="M0,-7 L1.8,-2.4 6.7,-2.2 2.9,0.9 4.1,5.7 0,3 -4.1,5.7 -2.9,0.9 -6.7,-2.2 -1.8,-2.4Z" fill={GOLD} stroke={GOLD_EDGE} strokeWidth={1} strokeLinejoin="round" />
                  </g>
                )}
                <FocusRing cx={px} cy={c} r={p.d / 2 + 4} />
              </g>
            );
          })}
          {axis && (
            <g aria-hidden="true">
              {axis.ticks.map((t, i) => {
                const d = layout.dOf(t.value);
                if (vertical) {
                  return (
                    <g key={i}>
                      <line x1={AXIS_X - 4} x2={AXIS_X} y1={d} y2={d} stroke={LINE} strokeWidth={1.5} />
                      <text x={AXIS_X - 8} y={d + 4} textAnchor="end" fontSize={font} fill={INK2} stroke="#fff" strokeWidth={3} paintOrder="stroke">{t.label}</text>
                    </g>
                  );
                }
                return <line key={i} x1={width - d} x2={width - d} y1={lineY} y2={lineY + 4} stroke={LINE} strokeWidth={1.5} />;
              })}
              {!vertical && (() => {
                // Labels centred on their tick, kept inside the chart; one that would touch the one before it is dropped.
                let right = -Infinity;
                return [...axis.ticks].sort((a, b) => layout.dOf(b.value) - layout.dOf(a.value)).map((t, i) => {
                  const w = t.label.length * 6.6;
                  const x = Math.min(Math.max(width - layout.dOf(t.value), w / 2), width - w / 2);
                  if (x - w / 2 < right + 8) return null;
                  right = x + w / 2;
                  return <text key={i} x={x} y={lineY + 51} textAnchor="middle" fontSize={font} fill={INK2}>{t.label}</text>;
                });
              })()}
              {missingDots.length > 0 && layout.missingAt !== null && (vertical
                ? <text x={AXIS_X - 9} y={layout.missingAt - 14} textAnchor="end" fontSize={font} fill={INK2} stroke="#fff" strokeWidth={3} paintOrder="stroke">{axis.missing}</text>
                : <text x={0} y={lineY + 51} fontSize={font} fill={INK2}>{axis.missing}</text>)}
            </g>
          )}
          {vertical ? (
            <>
              <text x={width} y={H - 4} fontSize={font} fill={INK2} textAnchor="end">{axis ? axis.bottom : 'Weaker'}</text>
            </>
          ) : (
            <>
              <text x={0} y={12} fontSize={font} fill={INK2}>{axis ? axis.name : 'Strength of match'}</text>
              <text x={0} y={axisY} fontSize={font} fill={INK2}>{axis ? axis.bottom : 'Weaker'}</text>
              <text x={width} y={axisY} fontSize={font} fill={INK2} textAnchor="end">{axis ? axis.top : 'Stronger'}</text>
            </>
          )}
        </svg>
        {range && band && (
          <RangeControl
            vertical={vertical} width={width} a0={band.a0} a1={band.a1} bandTop={TOP} bandBottom={BOT} gutter={axis && vertical ? 0 : undefined}
            range={range.range} total={range.total} alongs={axis ? spreadPlaces(alongs) : alongs} cands={range.cands} roleText={range.roleText}
            onChange={range.onChange} dragging={winDrag} setDragging={setWinDrag}
          />
        )}
        {level && setLines.length > 0 && (
          <SetBells lines={setLines} bells={setBells} vertical={vertical} width={width} len={len} onEdit={level.onEdit} onRemove={level.onRemove} onNew={level.onNew} />
        )}
        {draft && (
          <LevelHandle
            draft={draft} vertical={vertical} width={width} len={len} lineD={lineD} posMin={posMin} posMax={posMax}
            alongs={placed.map((p) => p.along)} scores={placed.map((p) => p.score)} dragging={dragPos !== null} setDrag={setDragPos}
          />
        )}
        {vertical && corner && <Box sx={{ position: 'absolute', left: 0, bottom: 0, zIndex: 2, display: 'flex', alignItems: 'center', minHeight: 24 }}>{corner}</Box>}
        {tip && (() => {
          const note = tip.note ?? [];
          const box = { position: 'absolute', bgcolor: '#161A22', color: '#fff', fontSize: 12, lineHeight: 1.33, px: 1, py: 0.5, borderRadius: '6px', pointerEvents: 'none', zIndex: 3 } as const;
          const lines = tip.lines.map((l, i) => <div key={i} style={i === 0 ? { fontWeight: 600 } : undefined}>{l}</div>);
          if (!note.length) return <Box role="tooltip" sx={{ ...box, left: Math.min(Math.max(tip.x, 70), width - 70), top: tip.y, transform: 'translate(-50%, -100%)', width: vertical ? 'max-content' : undefined, maxWidth: 240, textAlign: 'center' }}>{lines}</Box>;
          const body = <>{lines}<div style={{ marginTop: 4 }}>{note[0]}</div><div style={{ color: '#C9CED8' }}>{note[1]}</div></>;
          if (!vertical) return <Box role="tooltip" sx={{ ...box, left: 0, right: 0, top: BOT + 22, py: 1 }}>{body}</Box>;
          // Under the dot, or above it when that would leave the plot.
          const guess = 16 * (note.concat(tip.lines).reduce((n, l) => n + Math.ceil(l.length / 34), 0)) + 24;
          const below = tip.y + 6 + 0 + guess <= H;
          return <Box role="tooltip" sx={{ ...box, left: 8, width: width - 16, py: 1, top: below ? tip.y + 22 : tip.y - 10, transform: below ? 'none' : 'translateY(-100%)' }}>{body}</Box>;
        })()}
      </Box>
      {!vertical && corner && <Box sx={{ mt: 0.5, textAlign: 'left' }}>{corner}</Box>}
      {pop && <Box component="p" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', m: 0 }}>{chartLine(pop.res)}</Box>}
      {caption && <Box component="p" sx={{ m: 0, mt: level ? 1 : 0.5, color: INK2, fontSize: 12, lineHeight: level ? 1.35 : undefined }}>{caption}</Box>}
    </Box>
  );
}

/** Shown only while the group has keyboard focus (CSS :focus-visible on the parent). */
function FocusRing({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return <circle className="focus-ring" cx={cx} cy={cy} r={r} fill="none" stroke="#6B3BF5" strokeWidth={2} strokeDasharray="3 2" />;
}
