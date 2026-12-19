'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import { levelForScores, spreadBells } from '@/matching/alerts';

export const INK = '#161A22';
/** Width of the gutter that holds the bells: to the left of the rail, or above the line under 1000px. */
export const LEVEL_GUTTER = 40;
export const LEVEL_LABEL = 'Alert me above this line';
/** The quiet colour of a set alert's line. */
export const SET_LINE = '#8A93A3';

/** The draft: a dashed line that stores nothing until "Set alert" (or "Save" while editing). */
export interface DraftLevel {
  score: number;
  /** Roles above the line, and all open roles. */
  above: number;
  total: number;
  /** "9 of 70 open roles are above it." */
  aboveText: string;
  /** "About 2 a week at this level." */
  rateText: string;
  /** Number of the alert being edited; null for a new one. */
  editingNo: number | null;
  /** The draft sits at the suggested level. */
  atSuggested: boolean;
  /** A draft with set alerts, or an edit, can be put away. */
  canCancel: boolean;
  /** Set alert is allowed (the ranking is not being refreshed). */
  ready: boolean;
  saving: boolean;
  onDraft: (score: number) => void;
  onSet: () => Promise<unknown> | void;
  onCancel: () => void;
  onSuggested: () => void;
}

/** A set alert drawn on the chart: its own settings equal the ones the shown ranking used. The words are null until the server has counted. */
export interface SetLine { id: number; no: number; score: number; name: string; aboveText: string | null; rateText: string | null }

export interface LevelProps {
  draft: DraftLevel | null;
  lines: SetLine[];
  onNew: () => void;
  onEdit: (id: number) => void;
  onRemove: (id: number) => Promise<unknown> | void;
}

const BELL = 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z';

export function BellIcon({ size = 14, color = INK }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ display: 'block', flex: 'none' }}>
      <path d={BELL} fill={color} />
    </svg>
  );
}

const textBtn = { px: 0.75, py: 0.25, minHeight: 28, minWidth: 0, fontSize: 12, textTransform: 'none', color: '#5025D0', '&:hover': { bgcolor: '#F1ECFE' } } as const;
const darkBtn = { px: 1.25, py: 0, minHeight: 28, minWidth: 0, fontSize: 12, fontWeight: 600, textTransform: 'none', bgcolor: INK, color: '#fff', borderRadius: '14px', boxShadow: 'none', flex: 'none', '&:hover': { bgcolor: '#2A303C', boxShadow: 'none' }, '&.Mui-disabled': { bgcolor: '#C9CED8', color: '#fff' } } as const;

const inside = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('[data-alert-info], #alert-level, [data-set-bell]');

/** Only one popup is open at a time: a popup that opens says so, and the others close. */
const POPUP_EVENT = 'alert-popup-open';
const announce = (owner: string) => window.dispatchEvent(new CustomEvent(POPUP_EVENT, { detail: owner }));
function useExclusive(owner: string, open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent<string>).detail !== owner) closeRef.current(); };
    window.addEventListener(POPUP_EVENT, on);
    return () => window.removeEventListener(POPUP_EVENT, on);
  }, [owner]);
  useEffect(() => { if (open) announce(owner); }, [open, owner]);
  // Escape closes an open popup wherever focus is: a popup opened by the pointer never took it.
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [open]);
}

/**
 * Puts focus on a set bell (or the draft's handle) once the page has it, never leaving it on the page body.
 * `ready` says the change being waited for has landed; `pick` chooses the bell; with none the handle is next, then the list's heading.
 */
function focusSoon(ready: () => boolean, pick: (bells: HTMLElement[]) => HTMLElement | undefined) {
  const t0 = Date.now();
  const go = () => {
    if (ready()) {
      const el = pick([...document.querySelectorAll<HTMLElement>('[data-set-bell]')]) ?? document.getElementById('alert-level');
      if (el) { el.focus({ preventScroll: true }); return; }
    }
    if (Date.now() - t0 < 1500) { setTimeout(go, 50); return; }
    document.getElementById('rec-h')?.focus({ preventScroll: true });
  };
  setTimeout(go, 0);
}
const bellCount = () => document.querySelectorAll('[data-set-bell]').length;
const lastBell = (els: HTMLElement[]) => els.sort((a, b) => Number(a.dataset.setBell) - Number(b.dataset.setBell)).pop();

/** The popup beside a bell: whatever it is given. The owner decides when it is open and where it sits. */
export function BellPopup({ children, sx, onBlur, onEscape, label, boxRef }: { children: React.ReactNode; sx: object; onBlur: (e: React.FocusEvent) => void; onEscape: () => void; label?: string; boxRef?: React.Ref<HTMLDivElement> }) {
  return (
    <Box
      ref={boxRef} data-alert-info role="dialog" aria-label={label} onBlur={onBlur} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onEscape(); } }}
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
 * Where a popup sits beside a bell at distance `d` along the axis. The popup never covers a window handle. On the narrow chart the
 * handles hang under the line, so it opens above the bell. Beside the cards it opens below the bell, else above, else to the right of the
 * handles' column: whichever clears both. The draft's handle and the set bells use this one rule.
 */
function usePopupSpot(open: boolean, vertical: boolean, width: number, len: number, d: number) {
  const box = useRef<HTMLDivElement>(null);
  const tall = useRef(0);
  const [place, setPlace] = useState<'below' | 'above' | 'beside'>('below');
  /** Beside: where its top sits, moved up from the handle when it would run past the bottom of the window. */
  const [besideTop, setBesideTop] = useState<number | null>(null);
  const [, again] = useState(0);
  // The popup's own height changes with its words and buttons: measure it again when it does.
  useEffect(() => {
    const pop = box.current;
    if (!open || !pop || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => again((n) => n + 1));
    ro.observe(pop);
    return () => ro.disconnect();
  }, [open]);
  // Every render: the handles move without any of this component's own values changing. Settles, since the height it tests is fixed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const pop = box.current;
    const bell = document.getElementById('alert-level') ?? document.querySelector('[data-set-bell]');
    if (!open || !vertical || !pop || !bell?.parentElement) return;
    if (place !== 'beside') tall.current = pop.offsetHeight; // its height at full width
    const top = bell.parentElement.getBoundingClientRect().top;
    const grips = ['window-start', 'window-end'].flatMap((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r ? [[r.top - top, r.bottom - top]] : []; });
    // The other controls in the gutter (the draft's handle, other bells) stay uncovered too; this popup's own control is the one centred on d.
    for (const el of document.querySelectorAll('#alert-level, [data-set-bell]')) {
      const r = el.getBoundingClientRect();
      if (Math.abs((r.top + r.bottom) / 2 - top - d) > 2) grips.push([r.top - top, r.bottom - top]);
    }
    const clear = (from: number, to: number) => grips.every(([a, b]) => b <= from || a >= to);
    const half = LEVEL_GUTTER / 2;
    const under = d + half;
    const over = d - half;
    // Before the page scrolls, the sticky rail reaches past the bottom of the window: below must fit on screen too, above under the window's top.
    const room = Math.min(len, window.innerHeight - top - 8);
    const next = under + tall.current <= room && clear(under, under + tall.current) ? 'below'
      : top + over - tall.current >= 8 && clear(over - tall.current, over) ? 'above' : 'beside';
    if (next !== place) setPlace(next);
    const lift = place === 'beside' ? Math.max(0, Math.min(over, room - pop.offsetHeight)) : null;
    if (lift !== besideTop) setBesideTop(lift);
  });
  const panel = Math.min(232, width);
  /** Right edge of a window handle beside the cards, plus a little. */
  const past = LEVEL_GUTTER + 44;
  const spot = !vertical
    ? { width: panel, left: Math.max(0, Math.min(width - panel, width - d - panel / 2)), top: 0, transform: 'translateY(-100%)' }
    : place === 'beside'
      ? { width: width - past, left: past, top: besideTop ?? Math.max(0, d - LEVEL_GUTTER / 2) }
      : { width: panel, left: 0, top: place === 'below' ? d + LEVEL_GUTTER / 2 : d - LEVEL_GUTTER / 2, transform: place === 'below' ? 'none' : 'translateY(-100%)' };
  return { box, spot };
}

const Title = ({ children }: { children: React.ReactNode }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontWeight: 600, color: INK }}>
    <BellIcon />
    {children}
  </Box>
);
const buttons = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, mt: 0.75, ml: -0.75 } as const;

/**
 * The draft's handle. A real element over the plot (so it can take focus, touch-action and pointer capture), 40px square,
 * with a 28px white disc and an outlined bell. `lineD` is the line's distance from the strong end of the axis; dragging reports a
 * position (also a distance from the strong end) and the draft level is the one that puts the dots on the stronger side above it.
 * It is also the popup's button: the words and the buttons show on hover, keyboard focus, click, tap, Enter or Space. A drag closes
 * them, and a press that moves under 4px is a click, which leaves the line where it is.
 * Nothing is stored here: only "Set alert" (or "Save") stores.
 */
export function LevelHandle({
  draft, vertical, width, len, lineD, posMin, posMax, alongs, scores, dragging, setDrag,
}: {
  draft: DraftLevel;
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
  const latest = useRef(draft.score);
  latest.current = draft.score;
  const cb = useRef(draft);
  cb.current = draft;
  const data = useRef({ alongs, scores });
  data.current = { alongs, scores };
  const total = scores.length;
  const aboveNow = scores.filter((x) => x > draft.score).length;
  const levelAt = (n: number) => levelForScores(data.current.scores, n);

  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  /** Opened by a click, tap, Enter or Space: stays until a press elsewhere. */
  const [pinned, setPinned] = useState(false);
  const [moving, setMoving] = useState(false);
  const hide = () => { setHover(false); setFocused(false); setPinned(false); };
  const toggle = () => { if (pinned) hide(); else setPinned(true); };
  const blurred = (e: React.FocusEvent) => { if (!inside(e.relatedTarget)) setFocused(false); };
  const open = !moving && (hover || focused || pinned);
  useExclusive('draft', open, hide);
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

  const posOf = (e: React.PointerEvent<HTMLElement>) => {
    const r = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    return vertical ? e.clientY - r.top : width - (e.clientX - r.left);
  };
  const clamp = (v: number) => Math.min(posMax, Math.max(posMin, v));

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { off: posOf(e) - lineD, n: -1, start: draft.score, y: posOf(e), moved: false };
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
    if (n !== g.n) { g.n = n; cb.current.onDraft(levelAt(n)); }
  };
  const end = (keep: boolean) => {
    const g = grab.current;
    grab.current = null;
    if (g && g.n >= 0 && !keep) cb.current.onDraft(g.start);
    setDrag(null);
    setMoving(false);
    if (keep && g && !g.moved) toggle();
  };

  const focusHandle = () => document.getElementById('alert-level')?.focus({ preventScroll: true });
  /** Set alert, Save and Cancel end the draft: focus goes to the bell of the alert, never to the page body. */
  const finish = async (kind: 'set' | 'cancel') => {
    const d = cb.current;
    const before = bellCount();
    const no = d.editingNo;
    hide();
    if (kind === 'set') await d.onSet(); else d.onCancel();
    if (kind === 'set') focusSoon(() => !document.getElementById('alert-level') && bellCount() > before, (els) => (no ? els.find((x) => x.dataset.setBell === String(no)) : undefined) ?? lastBell(els));
    else focusSoon(() => !document.getElementById('alert-level'), (els) => (no ? els.find((b) => b.dataset.setBell === String(no)) : undefined) ?? els[0]);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    // Escape closes the popup when there is one to close; otherwise it puts a draft away when it can be put away.
    if (e.key === 'Escape') {
      if (open) { hide(); return; }
      if (cb.current.canCancel) { e.preventDefault(); void finish('cancel'); }
      return;
    }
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
    if (e.key === 'Home') next = levelAt(N);
    else if (e.key === 'End') next = levelAt(0);
    else {
      const dir = up || page > 0 ? 1 : -1; // 1 raises the line: fewer roles above it
      const step = page ? 5 : 1;
      // At least one real cut: keep going past tied scores until the count of roles above really changes.
      for (let n = cur - dir * step; n >= 0 && n <= N; n -= dir) {
        const s = levelAt(n);
        const a = aboveOf(s);
        if (dir > 0 ? a < cur : a > cur) { next = s; break; }
      }
      if (next === null) {
        const edge = levelAt(dir > 0 ? 0 : N);
        if (aboveOf(edge) !== cur) next = edge;
      }
    }
    if (next === null || aboveOf(next) === cur) return;
    latest.current = next;
    L.onDraft(next);
  };

  const { box, spot } = usePopupSpot(open, vertical, width, len, lineD);
  const title = draft.editingNo ? `Editing Alert ${draft.editingNo}` : LEVEL_LABEL;
  return (
    <>
    <Box
      id="alert-level" role="slider" tabIndex={0}
      aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-label={LEVEL_LABEL}
      aria-valuemin={0} aria-valuemax={total} aria-valuenow={total - aboveNow}
      aria-valuetext={`${draft.aboveText} ${draft.rateText}`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setFocused(true); }}
      onKeyDown={onKeyDown} onBlur={blurred}
      sx={{
        position: 'absolute', left: 0, top: 0, width: LEVEL_GUTTER, height: LEVEL_GUTTER, zIndex: 3,
        transform: vertical ? `translate(0px, ${lineD - LEVEL_GUTTER / 2}px)` : `translate(${width - lineD - LEVEL_GUTTER / 2}px, 0px)`,
        transition: dragging ? 'none' : 'transform 150ms ease-out',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        touchAction: 'none', cursor: vertical ? 'ns-resize' : 'ew-resize', outline: 'none', userSelect: 'none',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        '&:focus-visible .knob': { boxShadow: '0 0 0 2px #fff, 0 0 0 4.5px #6B3BF5' },
        '&:hover .knob': { bgcolor: '#F6F4FC' },
      }}
    >
      <Box className="knob" sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: '#fff', border: `2px solid ${INK}`, boxSizing: 'border-box', boxShadow: '0 1px 3px rgba(22,26,34,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <NotificationsNoneIcon sx={{ fontSize: 16, color: INK }} />
      </Box>
    </Box>
    {open && (
      <BellPopup
        boxRef={box} label={title} onBlur={blurred} onEscape={() => { hide(); focusHandle(); }}
        sx={spot}
      >
        <Title>{title}</Title>
        <Box component="p" sx={{ m: 0, mt: 0.25 }}>{draft.aboveText}</Box>
        <Box component="p" sx={{ m: 0 }}>{draft.rateText}</Box>
        <Box sx={buttons}>
          <Button size="small" variant="contained" disabled={!draft.ready || draft.saving} onClick={() => void finish('set')} sx={{ ...darkBtn, ml: 0.75 }}>{draft.editingNo ? 'Save' : 'Set alert'}</Button>
          {draft.canCancel && <Button size="small" onClick={() => void finish('cancel')} sx={textBtn}>Cancel</Button>}
          {/* Last: it comes and goes while the line moves, and must not push the other buttons aside. */}
          {!draft.atSuggested && <Button size="small" onClick={() => { draft.onSuggested(); focusHandle(); }} sx={textBtn}>Use the suggested level</Button>}
        </Box>
      </BellPopup>
    )}
    {/* A drag does not open the popup; the count still follows the line. */}
    {moving && (
      <Box aria-hidden sx={{ position: 'absolute', zIndex: 4, left: vertical ? 0 : Math.max(0, Math.min(width - 90, width - lineD - 45)), top: vertical ? lineD + LEVEL_GUTTER / 2 - 2 : LEVEL_GUTTER, px: 0.75, borderRadius: '6px', bgcolor: INK, color: '#fff', fontSize: 12, lineHeight: 1.6, whiteSpace: 'nowrap', pointerEvents: 'none' }}>
        {aboveNow} of {draft.total} above
      </Box>
    )}
    </>
  );
}

/** One set alert's bell: a 40px button that opens the same popup as the draft's handle, with Edit, Remove and New alert. */
function SetBell({
  line, d, vertical, width, len, onEdit, onRemove, onNew,
}: {
  line: SetLine;
  /** Where the bell sits along the axis. */
  d: number;
  vertical: boolean;
  width: number;
  len: number;
  onEdit: (id: number) => void;
  onRemove: (id: number) => Promise<unknown> | void;
  onNew: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement | null>(null);
  const close = () => setOpen(false);
  useExclusive(`bell-${line.id}`, open, close);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!inside(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [open]);
  const blurred = (e: React.FocusEvent) => { if (e.relatedTarget && !inside(e.relatedTarget)) setOpen(false); };
  const { box, spot } = usePopupSpot(open, vertical, width, len, d);
  return (
    <>
      <Box
        ref={btn} component="button" type="button" data-set-bell={line.no} aria-haspopup="dialog" aria-expanded={open}
        aria-label={`${line.name}. Edit or remove`}
        onClick={() => setOpen((v) => !v)} onBlur={blurred}
        onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Escape' && open) { setOpen(false); } }}
        sx={{
          position: 'absolute', left: 0, top: 0, width: LEVEL_GUTTER, height: LEVEL_GUTTER, p: 0, zIndex: 2, border: 0, bgcolor: 'transparent', cursor: 'pointer',
          transform: vertical ? `translate(0px, ${d - LEVEL_GUTTER / 2}px)` : `translate(${width - d - LEVEL_GUTTER / 2}px, 0px)`,
          transition: 'transform 150ms ease-out', '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          display: 'flex', alignItems: 'center', justifyContent: 'center', outline: 'none',
          '&:hover .bell, &[aria-expanded=true] .bell': { bgcolor: '#E3E6EC' },
          '&:focus-visible .bell': { boxShadow: '0 0 0 2px #fff, 0 0 0 4.5px #6B3BF5' },
        }}
      >
        <Box className="bell" sx={{ width: 24, height: 24, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <BellIcon size={14} color="#5C6575" />
        </Box>
      </Box>
      {open && (
        <BellPopup
          boxRef={box} label={line.name} onBlur={blurred} onEscape={() => { setOpen(false); btn.current?.focus({ preventScroll: true }); }}
          sx={spot}
        >
          <Title>{line.name}</Title>
          <Box component="p" sx={{ m: 0, mt: 0.25 }}>{line.aboveText ?? 'Counting roles...'}</Box>
          {line.rateText && <Box component="p" sx={{ m: 0 }}>{line.rateText}</Box>}
          <Box sx={buttons}>
            <Button size="small" onClick={() => { setOpen(false); onEdit(line.id); }} sx={textBtn}>Edit</Button>
            <Button
              size="small"
              onClick={() => {
                setOpen(false);
                const no = String(line.no);
                void Promise.resolve(onRemove(line.id)).then(() =>
                  focusSoon(() => !document.querySelector(`[data-set-bell="${no}"]`), (els) => els[0]));
              }}
              sx={textBtn}
            >
              Remove
            </Button>
            <Button size="small" onClick={() => { setOpen(false); onNew(); }} sx={textBtn}>New alert</Button>
          </Box>
        </BellPopup>
      )}
    </>
  );
}

/**
 * The bells of the set alerts, in the same gutter as the draft's handle. A bell is a 40px button; bells of lines that sit close are
 * spread along the gutter (and away from the draft's handle), the line itself stays at its true level.
 */
export function SetBells({
  lines, bells, vertical, width, len, onEdit, onRemove, onNew,
}: {
  lines: SetLine[];
  /** Where each line's bell sits along the axis. */
  bells: number[];
  vertical: boolean;
  width: number;
  len: number;
  onEdit: (id: number) => void;
  onRemove: (id: number) => Promise<unknown> | void;
  onNew: () => void;
}) {
  return (
    <>
      {lines.map((l, i) => (
        <SetBell key={l.id} line={l} d={bells[i]} vertical={vertical} width={width} len={len} onEdit={onEdit} onRemove={onRemove} onNew={onNew} />
      ))}
    </>
  );
}

/** Where the bells go: spread along the gutter, clear of the draft's handle. */
export const bellPlaces = (ds: number[], len: number, draftD: number | null) =>
  spreadBells(ds, LEVEL_GUTTER, LEVEL_GUTTER / 2, len - LEVEL_GUTTER / 2, draftD === null ? null : [draftD - LEVEL_GUTTER / 2, draftD + LEVEL_GUTTER / 2]);
