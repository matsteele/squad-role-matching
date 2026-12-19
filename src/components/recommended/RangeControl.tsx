'use client';
import { useRef } from 'react';
import Box from '@mui/material/Box';
import { LEVEL_GUTTER } from './LevelLine';
import { nearest, setEnd, slide, stepPlace, type Range } from './range';

const PRI = '#6B3BF5';
const GRIP_W = 40;
const GRIP_H = 34;

export interface RangeControlProps {
  vertical: boolean;
  width: number;
  /** Distance of the band's two edges from the strong end of the axis. */
  a0: number;
  a1: number;
  /** Plot band bounds across the axis (horizontal chart: top and bottom of the band). */
  bandTop: number;
  bandBottom: number;
  range: Range;
  total: number;
  /** Position along the axis of each place, by place - 1. */
  alongs: number[];
  /** Places a handle may rest on (roles that meet the pins when pins are set). */
  cands: number[];
  roleText: (place: number) => string;
  onChange: (r: Range) => void;
  dragging: boolean;
  setDragging: (on: boolean) => void;
  /** Vertical: room left of the band (default: the level handle's gutter). */
  gutter?: number;
}

/** Where the grips sit across the axis: vertical rail, at the band's left end past the bell gutter; horizontal line, hanging below the band. */
export const gripCross = (vertical: boolean, width: number, bandBottom: number, gutter = LEVEL_GUTTER) => (vertical ? gutter + 22 : bandBottom + 7);

/**
 * The window as a control: two grips (sliders) on the band's edges and the band itself as the drag area for sliding it whole.
 * Pointer capture, keys and touch-action on the grips and the band only, as the alert handle does. The drag area sits under the chart's svg,
 * so dots and numbered circles keep their own clicks.
 */
export default function RangeControl(p: RangeControlProps) {
  const { vertical, width, a0, a1, bandTop, bandBottom, range, total, alongs, cands, roleText, onChange, dragging, setDragging, gutter = LEVEL_GUTTER } = p;
  const grab = useRef<{ kind: 'from' | 'to' | 'mid'; d0: number; along0: number; r0: Range; alongs: number[] } | null>(null);
  const live = useRef(p);
  live.current = p;
  const posOf = (e: React.PointerEvent<HTMLElement>) => {
    const r = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    return vertical ? e.clientY - r.top : width - (e.clientX - r.left);
  };

  const down = (kind: 'from' | 'to' | 'mid') => (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r0 = live.current.range;
    // Positions as they were when the drag started: on a sorted chart, circles move a little as the window numbers them.
    const alongs = live.current.alongs;
    grab.current = { kind, d0: posOf(e), along0: alongs[(kind === 'to' ? r0.to : r0.from) - 1] ?? 0, r0, alongs };
    setDragging(true);
  };
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const g = grab.current;
    if (!g) return;
    const L = live.current;
    const target = g.along0 + (posOf(e) - g.d0);
    // The place it started on counts first, so pressing or a nudge never moves it to a neighbour at the same spot.
    const place = nearest(g.alongs, [g.kind === 'to' ? g.r0.to : g.r0.from, ...L.cands], target);
    const next = g.kind === 'mid' ? slide(g.r0, place - g.r0.from, L.total) : setEnd(g.r0, g.kind, place, L.total);
    if (next.from !== L.range.from || next.to !== L.range.to) L.onChange(next);
  };
  const up = (cancel: boolean) => () => {
    const g = grab.current;
    grab.current = null;
    setDragging(false);
    if (cancel && g) live.current.onChange(g.r0);
  };
  const common = (kind: 'from' | 'to' | 'mid') => ({ onPointerDown: down(kind), onPointerMove: move, onPointerUp: up(false), onPointerCancel: up(true), onLostPointerCapture: () => { if (grab.current) up(false)(); } });

  const onKey = (which: 'from' | 'to') => (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const L = live.current;
    const cur = which === 'from' ? L.range.from : L.range.to;
    let place: number | null = null;
    const toward = vertical ? { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: -1 };
    if (e.key in toward) place = stepPlace(L.cands, cur, toward[e.key as keyof typeof toward]);
    else if (e.key === 'PageUp') place = stepPlace(L.cands, cur, -5);
    else if (e.key === 'PageDown') place = stepPlace(L.cands, cur, 5);
    else if (e.key === 'Home') place = which === 'from' ? L.cands[0] : L.range.from;
    else if (e.key === 'End') place = which === 'from' ? L.range.to : L.cands[L.cands.length - 1];
    if (place === null) return;
    e.preventDefault();
    const next = setEnd(L.range, which, place, L.total);
    if (next.from !== L.range.from || next.to !== L.range.to) L.onChange(next);
  };

  const cross = gripCross(vertical, width, bandBottom, gutter);
  const grip = (which: 'from' | 'to', edge: number) => {
    const place = which === 'from' ? range.from : range.to;
    const x = vertical ? cross : width - edge;
    const y = vertical ? edge : cross;
    return (
      <Box
        key={which} id={`window-${which === 'from' ? 'start' : 'end'}`} role="slider" tabIndex={0}
        aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-label={which === 'from' ? 'First role listed' : 'Last role listed'}
        aria-valuemin={1} aria-valuemax={total} aria-valuenow={place} aria-valuetext={roleText(place)}
        {...common(which)} onKeyDown={onKey(which)}
        sx={{
          position: 'absolute', left: 0, top: 0, width: vertical ? GRIP_W : GRIP_H, height: vertical ? GRIP_H : GRIP_W,
          zIndex: 3, // above the corner button: on a sorted chart the last place's handle sits on it
          transform: `translate(${x - (vertical ? GRIP_W : GRIP_H) / 2}px, ${y - (vertical ? GRIP_H : GRIP_W) / 2}px)`,
          transition: dragging ? 'none' : 'transform 150ms ease-out',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          touchAction: 'none', cursor: vertical ? 'ns-resize' : 'ew-resize', outline: 'none', userSelect: 'none', WebkitUserSelect: 'none',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          '&:hover .grip': { bgcolor: '#5025D0' },
          '&:focus-visible .grip': { boxShadow: '0 0 0 2px #fff, 0 0 0 4.5px #161A22' },
        }}
      >
        <Box className="grip" sx={{ width: vertical ? 26 : 8, height: vertical ? 8 : 26, borderRadius: '4px', bgcolor: PRI, border: '2px solid #fff', boxSizing: 'border-box', boxShadow: '0 1px 3px rgba(22,26,34,0.35)' }} />
      </Box>
    );
  };

  const area = vertical
    ? { left: gutter, top: a0, width: Math.max(0, width - 1 - gutter), height: a1 - a0 }
    : { left: width - a1, top: bandTop, width: a1 - a0, height: bandBottom - bandTop };
  return (
    <>
      <Box
        aria-hidden="true" data-window-drag {...common('mid')}
        sx={{
          position: 'absolute', zIndex: 0, left: area.left, top: area.top, width: area.width, height: area.height,
          touchAction: 'none', cursor: dragging ? 'grabbing' : 'grab', userSelect: 'none', WebkitUserSelect: 'none',
        }}
      />
      {grip('from', vertical ? a0 : a0)}
      {grip('to', a1)}
    </>
  );
}
