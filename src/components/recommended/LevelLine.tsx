'use client';
import { useEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';

export const INK = '#161A22';
/** Width of the gutter that holds the handle: to the right of the rail, or above the line under 1000px. */
export const LEVEL_GUTTER = 40;
export const LEVEL_LABEL = 'Alert me above this line';

export interface LevelProps {
  /** Current level (draft while dragging). */
  score: number;
  /** Roles above it. */
  above: number;
  total: number;
  /** "9 of 70 open roles are above it." */
  aboveText: string;
  /** "About 2 a week at this level." */
  rateText: string;
  /** True when no level is stored. */
  suggested: boolean;
  /** Level that puts the top n roles above it, settled midway between scores. */
  levelAt: (n: number) => number;
  onDraft: (score: number) => void;
  onCommit: (score: number) => void;
  onReset: () => void;
}

const BELL = 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z';

export function BellIcon({ size = 14, color = INK }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ display: 'block', flex: 'none' }}>
      <path d={BELL} fill={color} />
    </svg>
  );
}

/** Rows of the text block above the chart. Its height is fixed so the chart never moves when the words change. */
export const LEVEL_TEXT_H = 88;
const ROW = 20;

/** The words above the chart: what the line does, how many roles are above it, how often, and the way back. Three short lines and one for the button. */
export function LevelText({ level }: { level: LevelProps }) {
  return (
    <Box sx={{ height: LEVEL_TEXT_H, flex: 'none', mb: 0.5, fontSize: 12, lineHeight: `${ROW - 2}px`, color: '#4E5665', overflow: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, height: ROW + 2, fontWeight: 600, color: INK }}>
        <BellIcon />
        {LEVEL_LABEL}
      </Box>
      <Box component="p" sx={{ m: 0, height: ROW - 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{level.aboveText}</Box>
      <Box component="p" sx={{ m: 0, height: ROW - 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{level.rateText.replace(' at this level', '')}</Box>
      <Box sx={{ height: 28, display: 'flex', alignItems: 'center' }}>
        {!level.suggested && (
          <Button
            size="small" onClick={level.onReset}
            sx={{ ml: -0.75, px: 0.75, py: 0.25, minHeight: 28, minWidth: 0, fontSize: 12, textTransform: 'none', color: '#5025D0', '&:hover': { bgcolor: '#F1ECFE' } }}
          >
            Use the suggested level
          </Button>
        )}
      </Box>
    </Box>
  );
}

/**
 * The slider handle. A real element over the plot (so it can take focus, touch-action and pointer capture), 40px square,
 * with a 28px dark disc inside. `lineD` is the line's distance from the strong end of the axis; dragging reports a
 * position (also a distance from the strong end) and the level is the one that puts the dots on the stronger side above it.
 */
export function LevelHandle({
  level, vertical, width, lineD, posMin, posMax, alongs, scores, dragging, setDrag,
}: {
  level: LevelProps;
  vertical: boolean;
  width: number;
  lineD: number;
  posMin: number;
  posMax: number;
  /** Position of every dot along the axis. */
  alongs: number[];
  /** Score of every dot. */
  scores: number[];
  dragging: boolean;
  setDrag: (pos: number | null) => void;
}) {
  const grab = useRef<{ off: number; n: number; start: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(level.score);
  latest.current = level.score;
  const cb = useRef(level);
  cb.current = level;
  const data = useRef({ alongs, scores });
  data.current = { alongs, scores };

  // A key press stores 500 ms after the last one; leaving the handle stores at once.
  const flush = () => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    cb.current.onCommit(latest.current);
  };
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; cb.current.onCommit(latest.current); } }, []);

  const posOf = (e: React.PointerEvent<HTMLElement>) => {
    const r = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    return vertical ? e.clientY - r.top : width - (e.clientX - r.left);
  };
  const clamp = (v: number) => Math.min(posMax, Math.max(posMin, v));

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    flush();
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { off: posOf(e) - lineD, n: -1, start: level.score };
    setDrag(lineD);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = grab.current;
    if (!g) return;
    const pos = clamp(posOf(e) - g.off);
    const n = data.current.alongs.filter((a) => a < pos).length;
    setDrag(pos);
    if (n !== g.n) { g.n = n; cb.current.onDraft(cb.current.levelAt(n)); }
  };
  const end = (commit: boolean) => {
    const g = grab.current;
    grab.current = null;
    if (g && g.n >= 0) {
      if (commit) cb.current.onCommit(cb.current.levelAt(g.n));
      else cb.current.onDraft(g.start);
    }
    setDrag(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const up = e.key === 'ArrowUp' || e.key === 'ArrowRight';
    const down = e.key === 'ArrowDown' || e.key === 'ArrowLeft';
    const page = e.key === 'PageUp' ? 1 : e.key === 'PageDown' ? -1 : 0;
    if (!up && !down && !page && e.key !== 'Home' && e.key !== 'End') return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const L = cb.current;
    const all = data.current.scores;
    const N = all.length;
    const aboveOf = (s: number) => all.filter((x) => x > s).length;
    const cur = aboveOf(latest.current);
    let next: number | null = null;
    if (e.key === 'Home') next = L.levelAt(N);
    else if (e.key === 'End') next = L.levelAt(0);
    else {
      const dir = up || page > 0 ? 1 : -1; // 1 raises the line: fewer roles above it
      const step = page ? 5 : 1;
      // At least one real cut: keep going past tied scores until the count of roles above really changes.
      for (let n = cur - dir * step; n >= 0 && n <= N; n -= dir) {
        const s = L.levelAt(n);
        const a = aboveOf(s);
        if (dir > 0 ? a < cur : a > cur) { next = s; break; }
      }
      if (next === null) {
        const edge = L.levelAt(dir > 0 ? 0 : N);
        if (aboveOf(edge) !== cur) next = edge;
      }
    }
    if (next === null || aboveOf(next) === cur) return;
    latest.current = next;
    L.onDraft(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; cb.current.onCommit(latest.current); }, 500);
  };

  return (
    <Box
      id="alert-level" role="slider" tabIndex={0}
      aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-label={LEVEL_LABEL}
      aria-valuemin={0} aria-valuemax={level.total} aria-valuenow={level.total - level.above}
      aria-valuetext={`${level.aboveText} ${level.rateText}`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)}
      onKeyDown={onKeyDown} onBlur={flush}
      sx={{
        position: 'absolute', left: 0, top: 0, width: LEVEL_GUTTER, height: LEVEL_GUTTER, zIndex: 2,
        transform: vertical ? `translate(${width - LEVEL_GUTTER}px, ${lineD - LEVEL_GUTTER / 2}px)` : `translate(${width - lineD - LEVEL_GUTTER / 2}px, 0px)`,
        transition: dragging ? 'none' : 'transform 150ms ease-out',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        touchAction: 'none', cursor: vertical ? 'ns-resize' : 'ew-resize', outline: 'none', userSelect: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        '&:focus-visible .knob': { boxShadow: '0 0 0 2px #fff, 0 0 0 4.5px #6B3BF5' },
        '&:hover .knob': { bgcolor: '#2A303C' },
      }}
    >
      <Box className="knob" sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: INK, border: '2px solid #fff', boxSizing: 'border-box', boxShadow: '0 1px 3px rgba(22,26,34,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <BellIcon size={14} color="#fff" />
      </Box>
    </Box>
  );
}
