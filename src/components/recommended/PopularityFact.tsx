'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import Popper from '@mui/material/Popper';
import type { RankedRole } from '@/app/_data/types';
import { cardValue, otherLine, sentence, type PopResult, type PopRole } from '@/matching/popularity';

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';

export interface PopularityValue {
  res: PopResult;
  /** The recruiter is on (or has left) this card's Popularity fact: the chart shows the marker for that role only then. */
  setActive: (roleId: string, on: boolean) => void;
  /** The chart draws the marker (the recommended sort only), so the popover says what its two ends are. */
  marker: boolean;
}
export const PopularityContext = createContext<PopularityValue | null>(null);

/** Ring (fit alone), line, dot (its place with popularity). Not a fit mark. */
export function PopGlyph({ w = 22 }: { w?: number }) {
  return (
    <svg width={w} height={(w * 8) / 22} viewBox="0 0 22 8" aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <line x1="4.5" y1="4" x2="18" y2="4" stroke={PRI_D} strokeWidth="1.5" />
      <circle cx="3.75" cy="4" r="3" fill="#fff" stroke={PRI_D} strokeWidth="1.5" />
      <circle cx="18.5" cy="4" r="2.5" fill={PRI_D} />
    </svg>
  );
}

/** What the ring and the dot on the chart stand for. */
function MarkerKey({ res, info }: { res: PopResult; info: PopRole }) {
  const ring = <circle cx="5" cy="5" r="3.5" fill="#fff" stroke={PRI_D} strokeWidth="1.5" />;
  const dot = <circle cx="5" cy="5" r="3" fill={PRI_D} />;
  const row = (mark: React.ReactNode, words: string) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><svg width="10" height="10" aria-hidden="true" style={{ flex: 'none' }}>{mark}</svg>{words}</Box>
  );
  // Closer than this share of the chart's scale, the ring and the dot sit on top of each other.
  const all = [...res.roles.values()].flatMap((r) => [r.score, r.fit]);
  const near = Math.abs(info.score - info.fit) < 0.02 * (Math.max(...all) - Math.min(...all));
  return (
    <Box sx={{ fontSize: 12, mb: 0.75 }}>
      {res.mode === 'flat' ? row(ring, 'Same fit for every role') : near ? row(<>{ring}<circle cx="5" cy="5" r="1.5" fill={PRI_D} /></>, 'Fit alone and with popularity are nearly equal') : <>{row(ring, 'Fit alone')}{row(dot, 'With popularity')}</>}
    </Box>
  );
}

/** The last column of a card's fact strip: a 1px divider, the glyph, "Popularity", and what it did to this role. Full width on its own row under 600px. */
export default function PopularityFact({ role }: { role: RankedRole }) {
  const ctx = useContext(PopularityContext);
  const info = ctx?.res.roles.get(role.roleId);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const wrap = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setActive = ctx?.setActive;
  const id = role.roleId;
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const show = () => { clear(); setOpen(true); setActive?.(id, true); };
  const close = () => { clear(); setOpen(false); setActive?.(id, false); };
  const later = (fn: () => void, ms: number) => { clear(); timer.current = setTimeout(fn, ms); };
  // A card that leaves the list while its fact is open takes its marker with it.
  useEffect(() => () => { clear(); setActive?.(id, false); }, [setActive, id]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); anchor.current?.focus({ preventScroll: true }); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ctx || !info) return null;

  const value = cardValue(info, ctx.res.mode);
  return (
    <ClickAwayListener onClickAway={() => open && close()}>
      <Box
        ref={wrap}
        sx={{
          minWidth: 0, position: 'relative', gridColumn: { xs: '1 / -1', sm: 'auto' },
          borderTop: { xs: `1px solid ${LINE}`, sm: 0 }, borderLeft: { xs: 0, sm: `1px solid ${LINE}` }, pt: { xs: 0.5, sm: 0 }, pl: { xs: 0, sm: 0.5 },
        }}
        onMouseEnter={() => later(show, 150)} onMouseLeave={() => later(close, 200)}
        onBlur={(e: React.FocusEvent) => { if (!wrap.current?.contains(e.relatedTarget as Node | null)) close(); }}
      >
        <Box
          ref={anchor} component="button" type="button" aria-haspopup="dialog" aria-expanded={open}
          onFocus={show} onClick={show}
          sx={{
            all: 'unset', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, width: '100%', p: '6px 8px', borderRadius: '10px', cursor: 'help',
            '@media (max-width:599px)': { minHeight: 40 },
            '&:hover, &[aria-expanded=true]': { bgcolor: PRI_L, boxShadow: `inset 0 0 0 1px ${PRI}` }, '&:hover b, &[aria-expanded=true] b': { textDecoration: 'underline', textUnderlineOffset: '2px' },
            '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: -2, bgcolor: PRI_L },
          }}
        >
          <PopGlyph />
          <Box component="b" sx={{ fontSize: 12, lineHeight: 1.333, fontWeight: 600 }}>Popularity</Box>
          <Box component="span" sx={{ fontSize: 12, lineHeight: 1.333, color: INK2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{value}</Box>
        </Box>
        <Popper
          open={open} anchorEl={anchor.current} placement="bottom-end" disablePortal style={{ zIndex: 5 }}
          modifiers={[{ name: 'flip', enabled: true }, { name: 'preventOverflow', options: { padding: 8, boundary: 'viewport', altAxis: true } }]}
          popperOptions={{ strategy: 'fixed' }}
        >
          <Box role="dialog" aria-label={`Popularity: ${value}`} sx={{ width: 'min(300px, calc(100vw - 16px))', bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '12px', boxShadow: '0 8px 24px rgba(22,26,34,0.16)', p: 1.5, mt: '2px', fontSize: 14 }}>
            <b style={{ display: 'block', fontSize: 14 }}>Popularity</b>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12, color: INK2, mt: '2px', mb: 0.75 }}><PopGlyph />{value}</Box>
            {ctx.marker && ctx.res.mode !== 'off' && <MarkerKey res={ctx.res} info={info} />}
            <p style={{ margin: 0 }}>{sentence(info, ctx.res)}</p>
            <p style={{ margin: '6px 0 0', fontSize: 12, color: INK2 }}>{otherLine(info)}</p>
          </Box>
        </Popper>
      </Box>
    </ClickAwayListener>
  );
}
