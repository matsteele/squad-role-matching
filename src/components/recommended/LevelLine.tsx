'use client';
import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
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
  onSet: () => void;
  onCancel: () => void;
  onSuggested: () => void;
}

/** A set alert drawn on the chart: its own settings equal the ones the shown ranking used. */
export interface SetLine { id: number; no: number; score: number; name: string }

export interface LevelProps {
  draft: DraftLevel | null;
  lines: SetLine[];
  /** How many alerts are set, and the numbers of the ones whose line is not drawn (other settings). */
  setCount: number;
  /** Pins are in use: the count also says how many roles meet them. */
  pinned: boolean;
  notDrawn: number[];
  onNew: () => void;
  onEdit: (id: number) => void;
  onRemove: (id: number) => void;
}

const BELL = 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z';

export function BellIcon({ size = 14, color = INK }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ display: 'block', flex: 'none' }}>
      <path d={BELL} fill={color} />
    </svg>
  );
}

/** Height of the text block above the chart. It is fixed while the line is dragged, so the chart never moves; with pins the count takes two lines. */
export const levelTextH = (pinned: boolean) => (pinned ? 110 : 92);
const ROW = 20;
const oneLine = { m: 0, height: ROW - 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
const twoLines = { m: 0, height: 2 * (ROW - 2) } as const;
const textBtn = { px: 0.75, py: 0.25, minHeight: 28, minWidth: 0, fontSize: 12, textTransform: 'none', color: '#5025D0', '&:hover': { bgcolor: '#F1ECFE' } } as const;
const darkBtn = { px: 1.25, py: 0, minHeight: 28, minWidth: 0, fontSize: 12, fontWeight: 600, textTransform: 'none', bgcolor: INK, color: '#fff', borderRadius: '14px', boxShadow: 'none', flex: 'none', '&:hover': { bgcolor: '#2A303C', boxShadow: 'none' }, '&.Mui-disabled': { bgcolor: '#C9CED8', color: '#fff' } } as const;

/**
 * The words above the chart. Three short lines and one for the quiet buttons; the main button sits at the end of the first line.
 * Draft:    "Alert me above this line" [Set alert] / "9 of 70 open roles are above it." / "About 2 a week" / [Cancel] [Use the suggested level]
 * Editing:  "Editing Alert 2" [Save] / same / same / [Cancel] [Use the suggested level]
 * No draft: "Your alerts" [New alert] / "2 alerts are set." / "Alert 2 has other settings: open the bell." / blank
 */
export function LevelText({ level }: { level: LevelProps }) {
  const d = level.draft;
  const title = d ? (d.editingNo ? `Editing Alert ${d.editingNo}` : LEVEL_LABEL) : 'Your alerts';
  return (
    <Box sx={{ height: levelTextH(level.pinned), flex: 'none', mb: 0.5, fontSize: 12, lineHeight: `${ROW - 2}px`, color: '#4E5665', overflow: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, height: ROW + 6, fontWeight: 600, color: INK }}>
        <Box component="span" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{title}</Box>
        {d ? (
          <Button size="small" variant="contained" disabled={!d.ready || d.saving} onClick={d.onSet} sx={darkBtn}>{d.editingNo ? 'Save' : 'Set alert'}</Button>
        ) : (
          <Button size="small" variant="contained" onClick={level.onNew} sx={darkBtn}>New alert</Button>
        )}
      </Box>
      {d ? (
        <>
          <Box component="p" sx={level.pinned ? twoLines : oneLine}>{d.aboveText}</Box>
          <Box component="p" sx={oneLine}>{d.rateText.replace(' at this level', '')}</Box>
          <Box sx={{ height: 28, display: 'flex', alignItems: 'center', gap: 0.5, ml: -0.75 }}>
            {/* Cancel first: the other button comes and goes while the line moves, and must not push it aside. */}
            {d.canCancel && <Button size="small" onClick={d.onCancel} sx={textBtn}>Cancel</Button>}
            {!d.atSuggested && <Button size="small" onClick={d.onSuggested} sx={textBtn}>Use the suggested level</Button>}
          </Box>
        </>
      ) : (
        <>
          <Box component="p" sx={oneLine}>{level.setCount} {level.setCount === 1 ? 'alert is' : 'alerts are'} set.</Box>
          <Box component="p" sx={twoLines}>
            {level.notDrawn.length > 0 ? `${level.notDrawn.length === 1 ? `Alert ${level.notDrawn[0]} has` : `${level.notDrawn.length} alerts have`} other settings: open the bell.` : ''}
          </Box>
        </>
      )}
    </Box>
  );
}

/**
 * The draft's handle. A real element over the plot (so it can take focus, touch-action and pointer capture), 40px square,
 * with a 28px white disc and an outlined bell. `lineD` is the line's distance from the strong end of the axis; dragging reports a
 * position (also a distance from the strong end) and the draft level is the one that puts the dots on the stronger side above it.
 * Nothing is stored here: only "Set alert" stores.
 */
export function LevelHandle({
  draft, vertical, width, lineD, posMin, posMax, alongs, scores, dragging, setDrag,
}: {
  draft: DraftLevel;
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
  const latest = useRef(draft.score);
  latest.current = draft.score;
  const cb = useRef(draft);
  cb.current = draft;
  const data = useRef({ alongs, scores });
  data.current = { alongs, scores };
  const total = scores.length;
  const aboveNow = scores.filter((x) => x > draft.score).length;
  const levelAt = (n: number) => levelForScores(data.current.scores, n);

  const posOf = (e: React.PointerEvent<HTMLElement>) => {
    const r = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    return vertical ? e.clientY - r.top : width - (e.clientX - r.left);
  };
  const clamp = (v: number) => Math.min(posMax, Math.max(posMin, v));

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { off: posOf(e) - lineD, n: -1, start: draft.score };
    setDrag(lineD);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = grab.current;
    if (!g) return;
    const pos = clamp(posOf(e) - g.off);
    const n = data.current.alongs.filter((a) => a < pos).length;
    setDrag(pos);
    if (n !== g.n) { g.n = n; cb.current.onDraft(levelAt(n)); }
  };
  const end = (keep: boolean) => {
    const g = grab.current;
    grab.current = null;
    if (g && !keep) cb.current.onDraft(g.start);
    setDrag(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && cb.current.canCancel) { e.preventDefault(); cb.current.onCancel(); return; }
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

  return (
    <Box
      id="alert-level" role="slider" tabIndex={0}
      aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-label={LEVEL_LABEL}
      aria-valuemin={0} aria-valuemax={total} aria-valuenow={total - aboveNow}
      aria-valuetext={`${draft.aboveText} ${draft.rateText}`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)}
      onKeyDown={onKeyDown}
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
  );
}

/**
 * The bells of the set alerts, in the same gutter as the draft's handle. A bell is a 40px button; bells of lines that sit close are
 * spread along the gutter (and away from the draft's handle), the line itself stays at its true level.
 * Pressing a bell offers Edit and Remove.
 */
export function SetBells({
  lines, bells, vertical, width, onEdit, onRemove,
}: {
  lines: SetLine[];
  /** Where each line's bell sits along the axis. */
  bells: number[];
  vertical: boolean;
  width: number;
  onEdit: (id: number) => void;
  onRemove: (id: number) => void;
}) {
  const [open, setOpen] = useState<{ id: number; el: HTMLElement } | null>(null);
  return (
    <>
      {lines.map((l, i) => (
        <Box
          key={l.id} component="button" type="button" aria-haspopup="menu" aria-expanded={open?.id === l.id}
          aria-label={`${l.name}. Edit or remove`}
          onClick={(e: React.MouseEvent<HTMLElement>) => setOpen({ id: l.id, el: e.currentTarget })}
          sx={{
            position: 'absolute', left: 0, top: 0, width: LEVEL_GUTTER, height: LEVEL_GUTTER, p: 0, zIndex: 2, border: 0, bgcolor: 'transparent', cursor: 'pointer',
            transform: vertical ? `translate(0px, ${bells[i] - LEVEL_GUTTER / 2}px)` : `translate(${width - bells[i] - LEVEL_GUTTER / 2}px, 0px)`,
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
      ))}
      <Menu open={!!open} anchorEl={open?.el} onClose={() => setOpen(null)} transitionDuration={0} slotProps={{ list: { dense: true } }}>
        <MenuItem sx={{ minHeight: 40 }} onClick={() => { const id = open!.id; setOpen(null); onEdit(id); }}>Edit</MenuItem>
        <MenuItem sx={{ minHeight: 40 }} onClick={() => { const id = open!.id; setOpen(null); onRemove(id); }}>Remove</MenuItem>
      </Menu>
    </>
  );
}

/** Where the bells go: spread along the gutter, clear of the draft's handle. */
export const bellPlaces = (ds: number[], len: number, draftD: number | null) =>
  spreadBells(ds, LEVEL_GUTTER, LEVEL_GUTTER / 2, len - LEVEL_GUTTER / 2, draftD === null ? null : [draftD - LEVEL_GUTTER / 2, draftD + LEVEL_GUTTER / 2]);
