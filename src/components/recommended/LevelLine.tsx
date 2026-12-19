'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';

export const INK = '#161A22';
/** Width of the gutter that holds the handle: to the left of the rail, or above the line under 1000px. */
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

/** What the line does, how many roles are above it, how often, and the way back. Shown beside the handle. */
/** `onReset(byKey)`: the button was used, by keyboard or by pointer. */
function LevelInfo({ level, onReset }: { level: LevelProps; onReset: (byKey: boolean) => void }) {
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontWeight: 600, color: INK }}>
        <BellIcon />
        {LEVEL_LABEL}
      </Box>
      <Box component="p" sx={{ m: 0, mt: 0.25 }}>{level.aboveText}</Box>
      <Box component="p" sx={{ m: 0 }}>{level.rateText}</Box>
      {!level.suggested && (
        <Button
          size="small" onClick={(e) => onReset(e.detail === 0)}
          sx={{ mt: 0.25, ml: -0.75, px: 0.75, py: 0.25, minHeight: 28, minWidth: 0, fontSize: 12, textTransform: 'none', color: '#5025D0', '&:hover': { bgcolor: '#F1ECFE' } }}
        >
          Use the suggested level
        </Button>
      )}
    </>
  );
}

/** The popup beside the bell: whatever it is given. The handle decides when it is open and where it sits. */
export function BellPopup({ children, sx, onBlur, onEscape, boxRef }: { children: React.ReactNode; sx: object; onBlur: (e: React.FocusEvent) => void; onEscape: () => void; boxRef?: React.Ref<HTMLDivElement> }) {
  return (
    <Box
      ref={boxRef} data-alert-info onBlur={onBlur} onKeyDown={(e) => { if (e.key === 'Escape') onEscape(); }}
      sx={{
        position: 'absolute', zIndex: 4, boxSizing: 'border-box', p: 1.25, textAlign: 'left',
        bgcolor: '#fff', border: '1px solid #E3E6EC', borderRadius: '10px', boxShadow: '0 6px 18px rgba(22,26,34,0.18)', fontSize: 12, lineHeight: 1.4, color: '#4E5665', ...sx,
      }}
    >
      {children}
    </Box>
  );
}

/**
 * The slider handle. A real element over the plot (so it can take focus, touch-action and pointer capture), 40px square,
 * with a 28px dark disc inside. `lineD` is the line's distance from the strong end of the axis; dragging reports a
 * position (also a distance from the strong end) and the level is the one that puts the dots on the stronger side above it.
 * It is also the popup's button: the words show on hover, keyboard focus, click, tap, Enter or Space. A drag closes them, and a
 * press that moves under 4px is a click, which leaves the line where it is.
 */
export function LevelHandle({
  level, vertical, width, len, lineD, posMin, posMax, alongs, scores, dragging, setDrag,
}: {
  level: LevelProps;
  vertical: boolean;
  width: number;
  /** Length of the axis in px. */
  len: number;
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
  const grab = useRef<{ off: number; n: number; start: number; y: number; moved: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(level.score);
  latest.current = level.score;
  const cb = useRef(level);
  cb.current = level;
  const data = useRef({ alongs, scores });
  data.current = { alongs, scores };

  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  /** Opened by a click, tap, Enter or Space: stays until a press elsewhere. */
  const [pinned, setPinned] = useState(false);
  const [moving, setMoving] = useState(false);
  const inside = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('[data-alert-info], #alert-level');
  const hide = () => { setHover(false); setFocused(false); setPinned(false); };
  const toggle = () => { if (pinned) hide(); else setPinned(true); };
  const blurred = (e: React.FocusEvent) => { if (!inside(e.relatedTarget)) setFocused(false); };
  // Leaving is read from where the pointer goes next, not from a leave event: content that removes itself sends none.
  // The short wait lets the pointer cross from the handle to the popup.
  useEffect(() => {
    if (!hover) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const over = (e: PointerEvent) => { clearTimeout(t); if (!inside(e.target)) t = setTimeout(() => setHover(false), 200); };
    document.addEventListener('pointerover', over);
    return () => { clearTimeout(t); document.removeEventListener('pointerover', over); };
  }, [hover]);
  useEffect(() => {
    if (!pinned) return;
    const down = (e: PointerEvent) => { if (!inside(e.target)) setPinned(false); };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [pinned]);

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
    grab.current = { off: posOf(e) - lineD, n: -1, start: level.score, y: posOf(e), moved: false };
    setDrag(lineD);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = grab.current;
    if (!g) return;
    if (!g.moved) {
      if (Math.abs(posOf(e) - g.y) < 4) return;
      g.moved = true;
      hide();
      setMoving(true);
    }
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
    setMoving(false);
    if (commit && g && !g.moved) toggle();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') { hide(); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); return; }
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

  const open = !moving && (hover || focused || pinned);
  // The popup never covers a window handle. On the narrow chart the handles hang under the line, so it opens above the bell.
  // Beside the cards it opens below the bell, else above, else to the right of the handles' column: whichever clears both.
  const box = useRef<HTMLDivElement>(null);
  const tall = useRef(0);
  const [place, setPlace] = useState<'below' | 'above' | 'beside'>('below');
  useLayoutEffect(() => {
    const pop = box.current;
    const bell = document.getElementById('alert-level');
    if (!open || !vertical || !pop || !bell?.parentElement) return;
    if (place !== 'beside') tall.current = pop.offsetHeight; // its height at full width
    const top = bell.parentElement.getBoundingClientRect().top;
    const grips = ['window-start', 'window-end'].flatMap((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r ? [[r.top - top, r.bottom - top]] : []; });
    const clear = (from: number, to: number) => grips.every(([a, b]) => b <= from || a >= to);
    const half = LEVEL_GUTTER / 2;
    const under = lineD + half;
    const over = lineD - half;
    const next = under + tall.current <= len && clear(under, under + tall.current) ? 'below' : clear(over - tall.current, over) ? 'above' : 'beside';
    if (next !== place) setPlace(next);
    // Every render: the handles move without any of this component's own values changing. Settles, since the height it tests is fixed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });
  const panel = Math.min(232, width);
  /** Right edge of a window handle beside the cards, plus a little. */
  const past = LEVEL_GUTTER + 44;
  const spot = !vertical
    ? { width: panel, left: Math.max(0, Math.min(width - panel, width - lineD - panel / 2)), top: 0, transform: 'translateY(-100%)' }
    : place === 'beside'
      ? { width: width - past, left: past, top: Math.max(0, lineD - LEVEL_GUTTER / 2) }
      : { width: panel, left: 0, top: place === 'below' ? lineD + LEVEL_GUTTER / 2 : lineD - LEVEL_GUTTER / 2, transform: place === 'below' ? 'none' : 'translateY(-100%)' };
  return (
    <>
    <Box
      id="alert-level" role="slider" tabIndex={0}
      aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-label={LEVEL_LABEL}
      aria-valuemin={0} aria-valuemax={level.total} aria-valuenow={level.total - level.above}
      aria-valuetext={`${level.aboveText} ${level.rateText}`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setFocused(true); }}
      onKeyDown={onKeyDown} onBlur={(e) => { flush(); blurred(e); }}
      sx={{
        position: 'absolute', left: 0, top: 0, width: LEVEL_GUTTER, height: LEVEL_GUTTER, zIndex: 2,
        transform: vertical ? `translate(0px, ${lineD - LEVEL_GUTTER / 2}px)` : `translate(${width - lineD - LEVEL_GUTTER / 2}px, 0px)`,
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
    {open && (
      <BellPopup
        boxRef={box} onBlur={blurred} onEscape={() => { document.getElementById('alert-level')?.focus(); hide(); }}
        sx={spot}
      >
        {/* Closes when used. Keyboard users get the words back with the handle. */}
        <LevelInfo level={level} onReset={(byKey) => { hide(); level.onReset(); if (byKey) document.getElementById('alert-level')?.focus({ preventScroll: true }); }} />
      </BellPopup>
    )}
    {/* A drag does not open the popup; the count still follows the line. */}
    {moving && (
      <Box aria-hidden sx={{ position: 'absolute', zIndex: 4, left: vertical ? 0 : Math.max(0, Math.min(width - 90, width - lineD - 45)), top: vertical ? lineD + LEVEL_GUTTER / 2 - 2 : LEVEL_GUTTER, px: 0.75, borderRadius: '6px', bgcolor: INK, color: '#fff', fontSize: 12, lineHeight: 1.6, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
        {level.above} of {level.total} above
      </Box>
    )}
    </>
  );
}
