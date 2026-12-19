'use client';
import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import Popper from '@mui/material/Popper';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import PushPinIcon from '@mui/icons-material/PushPin';
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined';
import type { RankedRole } from '@/app/_data/types';
import { formatArrangement, formatComp } from '../format';
import { bookmarkRows, toggleBookmark, type FeedbackEvent, type FeedbackInput } from './useFeedback';
import AddToCart from '../cart/AddToCart';
import { announce, arriving, land } from '../cart/fly';
import { FIT_GROUPS, Mark, QUESTIONS, fitOf, wordOf, type Fit } from './marks';

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';
const OK = '#15663F';
const EDGE = '#8A93A3';

const REASONS: { key: NonNullable<FeedbackInput['reason']>; label: string }[] = [
  { key: 'wrong_kind', label: 'Wrong kind of role' },
  { key: 'pay', label: 'Pay' },
  { key: 'client', label: 'Client' },
  { key: 'crowded', label: 'Crowded' },
  { key: 'no_candidates', label: 'No candidates' },
];

const btn = {
  font: 'inherit', fontWeight: 600, height: 32, px: 2, borderRadius: '999px', border: `1px solid ${EDGE}`, bgcolor: '#fff', color: '#161A22', cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', gap: 0.75,
  '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&:disabled': { opacity: 0.6, cursor: 'default' },
} as const;
const card = { bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '16px', mb: 1.5, scrollMarginTop: 16 } as const;
const WORDS: Record<string, string> = { location: 'location', setup: 'work setup', function: 'kind of work' };

/** The one line a card shows when pins are set: why it meets them, or which it misses. Null without pins. */
function pinLine(role: RankedRole, groupOf: Map<string, string>): { meets: boolean; text: string } | null {
  const st = role.pins;
  if (!st) return null;
  if (role.meetsPins) return { meets: true, text: 'Meets your pins' };
  const bits: string[] = [];
  if (st.missed.length) bits.push(`${st.missed.length === 1 ? 'Misses your pin' : 'Misses your pins'}: ${st.missed.join(', ')}`);
  if (st.unknown.length) {
    const words = [...new Set(st.unknown.map((v) => (WORDS[groupOf.get(v) ?? ''] ?? 'value')))];
    bits.push(`Not listed: ${words.join(', ')}`);
  }
  return { meets: false, text: bits.join('. ') || 'Misses your pins' };
}

const flag = {
  font: 'inherit', fontSize: 13, fontWeight: 600, height: 32, minWidth: { xs: 40, sm: 0 }, px: { xs: 0, sm: 1.5 }, borderRadius: '999px', border: `1px solid ${EDGE}`, bgcolor: '#fff', color: '#161A22', cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, flex: 'none', whiteSpace: 'nowrap',
  '@media (max-width:599px)': { height: 40 },
  '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&:disabled': { opacity: 0.6, cursor: 'default' },
} as const;

/** The strength word with what it compares with. */
const strength = (l: Fit['level']) =>
  l === null ? 'No data yet. There is nothing to compare this role with.'
    : l === 0 ? 'None. Nothing in what you told us matches this role.'
    : `${wordOf(l)} compared with your other open roles`;

/** Only one fact popover is open at a time. */
let closeOpenPopover: (() => void) | null = null;

export interface Feedback {
  events: FeedbackEvent[];
  send: (i: FeedbackInput) => Promise<FeedbackEvent | null>;
  undo: (id: number) => Promise<boolean>;
}

function Chips({ chips }: { chips: NonNullable<Fit['chips']> }) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px', mt: 0.5 }}>
      {chips.map((c) => (
        <Box key={c.name} component="span" sx={{ fontSize: 12, lineHeight: '20px', px: 1, borderRadius: '999px', bgcolor: c.on ? PRI_L : '#fff', color: c.on ? PRI_D : INK2, boxShadow: c.on ? 'none' : `inset 0 0 0 1px ${LINE}` }}>
          {c.on ? '✓ ' : ''}{c.name}
        </Box>
      ))}
    </Box>
  );
}

export default function RoleRow({
  role, order, flash, onHover, historyRoles, prefsStated, fb, pinGroups, placeNote,
}: {
  role: RankedRole;
  /** Number shown on the card: position among roles not passed. */
  order: number;
  /** Outline the card for a moment after the rail sent the recruiter here. */
  flash: boolean;
  onHover: (id: string | null) => void;
  historyRoles: number;
  prefsStated: boolean;
  fb: Feedback;
  /** Pinned value -> its group, to word "Not listed: location". */
  pinGroups?: Map<string, string>;
  /** Set when the list is not in the recommended order: where the role sits in the recommendations. */
  placeNote?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try { await f(); } finally { setBusy(false); }
  };

  const mine = fb.events.filter((e) => e.roleId === role.roleId);
  const bookmarked = bookmarkRows(mine, role.roleId).length > 0;
  const passed = [...mine].reverse().find((e) => e.kind === 'pass');
  const strip = FIT_GROUPS.map((g) => fitOf(role, g.key, g.label, historyRoles)).filter((f) => f.group !== 'company' || (f.level !== null && f.level !== 0));

  const locDetail = role.signals?.preferences?.detail;
  const locStated = (locDetail?.locationsStated as string[] | undefined) ?? [];
  // With a location pin the matched labels may be the pinned ones; "in your locations" speaks only of stated ones.
  const locHit = ((locDetail?.locationsMatched as string[] | undefined) ?? []).filter((l) => locStated.includes(l));
  const pay = role.compText?.trim() || (role.maxComp ? formatComp(role.compText, role.maxComp).text : null);
  const arrangement = formatArrangement(role.workArrangement);
  const popEv = role.signals?.popularity?.evidence as { recent?: number; windowDays?: number } | undefined;
  const recent = Number(popEv?.recent ?? 0);
  const windowDays = Number(popEv?.windowDays ?? 60);

  if (passed) {
    return (
      <Box component="article" id={`role-${role.roleId}`} sx={card}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, px: '14px', py: 1.25, color: INK2 }}>
          <span>
            <b style={{ color: '#161A22' }}>{role.title}</b> · Noted: not for you ({REASONS.find((r) => r.key === passed.reason)?.label.toLowerCase() ?? 'other'})
          </span>
          <Box component="button" disabled={busy} sx={btn} onClick={() => run(() => fb.undo(passed.id))}>Undo</Box>
        </Box>
      </Box>
    );
  }

  const pl = pinLine(role, pinGroups ?? new Map());
  const showFit = historyRoles > 0 || prefsStated;
  const verdictOf = (g: Fit['group']) => [...mine].reverse().find((e) => e.kind === 'fact' && e.factGroup === g);
  const press = (f: Fit, verdict: 'right' | 'not_right') => {
    const ev = verdictOf(f.group);
    return run(async () => {
      if (ev && ev.verdict === verdict) return void (await fb.undo(ev.id));
      const next = await fb.send({ kind: 'fact', roleId: role.roleId, position: role.rank, factGroup: f.group, verdict });
      if (next && ev) await fb.undo(ev.id);
    });
  };
  const bookmark = () => run(async () => {
    const key = `bookmark:${role.roleId}`;
    if (!bookmarked) arriving.add(key);
    const now = await toggleBookmark(fb, role.roleId, role.rank);
    if (now) {
      announce(`Bookmarked: ${role.title}`);
      await land(key, null, role.title, false);
    } else {
      arriving.delete(key);
      if (bookmarked) announce(`Bookmark removed: ${role.title}`);
    }
  });
  return (
    <Box component="article" id={`role-${role.roleId}`} onMouseEnter={() => onHover(role.roleId)} onMouseLeave={() => onHover(null)} sx={{ ...card, ...(pl && !pl.meets ? { border: `1px dashed ${EDGE}`, bgcolor: '#FAFAFB' } : {}), ...(flash ? { outline: `2px solid ${PRI}`, outlineOffset: 2 } : {}), px: '14px', py: '11px' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '40px minmax(0, 1fr)' } }}>
        <Box component="span" sx={{ display: { xs: 'none', sm: 'block' }, fontSize: 12, fontWeight: 600, color: INK2, pt: '4px' }}>{order}</Box>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px 10px' }}>
            <Box component="h3" sx={{ fontSize: 16, lineHeight: '24px', fontWeight: 600, m: 0, overflowWrap: 'anywhere', minWidth: 0, flex: { xs: '1 1 100%', sm: '1 1 0' }, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              <Box component="span" aria-hidden sx={{ display: { xs: 'inline', sm: 'none' }, fontSize: 12, color: INK2, mr: 1 }}>{order}</Box>{role.title}
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 'none', mt: { xs: 0, sm: '-2px' }, ml: { xs: 0, sm: 'auto' } }}>
              <AddToCart role={role} />
              <Box
                component="button" disabled={busy} aria-pressed={bookmarked} aria-label={`${bookmarked ? 'Bookmarked' : 'Bookmark'}: ${role.title}`} title={bookmarked ? 'Bookmarked. Press to remove' : 'Bookmark'}
                sx={{ ...flag, ...(bookmarked ? { bgcolor: PRI, borderColor: PRI, color: '#fff', '&:hover': { bgcolor: PRI_D } } : {}) }}
                onClick={bookmark}
              >
                {bookmarked ? <BookmarkIcon aria-hidden sx={{ fontSize: 18 }} /> : <BookmarkBorderIcon aria-hidden sx={{ fontSize: 18 }} />}
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{bookmarked ? 'Bookmarked' : 'Bookmark'}</Box>
              </Box>
              <Box
                component="button" aria-expanded={asking} aria-label="Not for me" title="Not for me" sx={flag}
                onClick={() => setAsking((x) => !x)}
              >
                <BlockOutlinedIcon aria-hidden sx={{ fontSize: 18 }} />
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Not for me</Box>
              </Box>
            </Box>
          </Box>
          {asking && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mt: 0.5, mb: 0.5 }}>
              <Box component="span" sx={{ color: INK2, mr: 0.25 }}>Pick a reason to save this:</Box>
              {REASONS.map((r) => (
                <Box key={r.key} component="button" disabled={busy} sx={{ ...btn, height: 28, px: 1.5, fontWeight: 400 }}
                  onClick={() => run(async () => { const ok = await fb.send({ kind: 'pass', roleId: role.roleId, position: role.rank, reason: r.key }); if (ok) setAsking(false); })}>
                  {r.label}
                </Box>
              ))}
            </Box>
          )}
          <Box component="p" sx={{ m: 0, color: INK2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{role.company}{pay ? ` · ${pay}` : ''}</Box>
          {placeNote && <Box component="p" sx={{ m: 0, fontSize: 12, fontWeight: 600, color: INK2 }}>{placeNote}</Box>}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, rowGap: '2px', mt: '2px', minWidth: 0 }}>
            <Box component="span" sx={{ fontWeight: 600, minWidth: 0, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{role.location ?? 'Location not listed'}</Box>
            {arrangement && <Box component="span" sx={{ fontWeight: 500, fontSize: 12, px: 1, py: '1px', borderRadius: '999px', bgcolor: '#FFF1DC', color: '#8A4B00', whiteSpace: 'nowrap' }}>{arrangement}</Box>}
            {pl && (
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'flex-start', gap: 0.5, fontSize: 13, fontWeight: 600, color: pl.meets ? PRI_D : '#161A22', ...(pl.meets ? {} : { border: `1px dashed ${EDGE}`, borderRadius: '999px', px: 1 }) }}>
                {pl.meets ? <PushPinIcon aria-hidden sx={{ fontSize: 15, mt: '2px', flex: 'none' }} /> : <PushPinOutlinedIcon aria-hidden sx={{ fontSize: 15, mt: '2px', flex: 'none' }} />}
                <span>{pl.text}</span>
              </Box>
            )}
            {locStated.length > 0 && (locHit.length > 0
              ? <Box component="span" sx={{ fontWeight: 400, fontSize: 12, color: OK }}>✓ in your locations ({locHit.join(', ')})</Box>
              : <Box component="span" sx={{ fontWeight: 400, fontSize: 12, color: INK2 }}>not in your stated locations</Box>)}
            {recent > 0 && (
              <Box component="span" title="This also affects the order." sx={{ fontWeight: 400, fontSize: 12, color: INK2 }}>{recent} other {recent === 1 ? 'recruiter' : 'recruiters'} in the last {windowDays} days</Box>
            )}
          </Box>

          {showFit && (
            // Each fact is one column; a column added as a last child joins the strip with no change here.
            <Box sx={{ display: 'grid', gridAutoFlow: { sm: 'column' }, gridAutoColumns: { sm: 'minmax(0, 1fr)' }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'none' }, gap: '10px', mt: '10px', ml: '-8px' }}>
              {strip.map((f) => <Fact key={f.group} f={f} ev={verdictOf(f.group)} busy={busy} onPress={(v) => press(f, v)} />)}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}

/** One fact in the strip. Pointing at it, focusing it or tapping it opens a popover with the evidence and Right / Not right. */
function Fact({ f, ev, busy, onPress }: { f: Fit; ev: FeedbackEvent | undefined; busy: boolean; onPress: (v: 'right' | 'not_right') => void }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const wrap = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const close = () => { clear(); setOpen(false); if (closeOpenPopover === close) closeOpenPopover = null; };
  const show = () => {
    clear();
    if (closeOpenPopover && closeOpenPopover !== close) closeOpenPopover();
    closeOpenPopover = close;
    setOpen(true);
  };
  const later = (fn: () => void, ms: number) => { clear(); timer.current = setTimeout(fn, ms); };
  useEffect(() => () => { clear(); if (closeOpenPopover === close) closeOpenPopover = null; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); anchor.current?.focus({ preventScroll: true }); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const notRight = ev?.verdict === 'not_right';
  return (
    <ClickAwayListener onClickAway={() => open && close()}>
      <Box ref={wrap} sx={{ minWidth: 0, position: 'relative' }} onMouseEnter={() => later(show, 150)} onMouseLeave={() => later(close, 200)}
        onBlur={(e: React.FocusEvent) => { if (!wrap.current?.contains(e.relatedTarget as Node | null)) close(); }}>
        <Box
          ref={anchor} component="button" type="button" aria-haspopup="dialog" aria-expanded={open}
          onFocus={show} onClick={show}
          sx={{
            all: 'unset', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0, width: '100%', p: '6px 8px', borderRadius: '10px', cursor: 'help',
            '&:hover, &[aria-expanded=true]': { bgcolor: PRI_L, boxShadow: `inset 0 0 0 1px ${PRI}` }, '&:hover b, &[aria-expanded=true] b': { textDecoration: 'underline', textUnderlineOffset: '2px' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: -2, bgcolor: PRI_L },
          }}
        >
          <Mark level={f.level} label={f.label} />
          <Box component="b" sx={{ fontSize: 12, lineHeight: 1.333, fontWeight: 600 }}>
            {f.label}
          </Box>
          {notRight && <Box component="span" sx={{ fontSize: 11, lineHeight: '14px', color: INK2 }}>Marked wrong</Box>}
          <Box component="span" sx={{ fontSize: 12, lineHeight: 1.333, color: INK2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{f.short}</Box>
        </Box>
        <Popper
          open={open} anchorEl={anchor.current} placement="bottom-start" disablePortal style={{ zIndex: 5 }}
          modifiers={[{ name: 'flip', enabled: true }, { name: 'preventOverflow', options: { padding: 8, boundary: 'viewport', altAxis: true } }]}
          popperOptions={{ strategy: 'fixed' }}
        >
          <Box role="dialog" tabIndex={-1} aria-label={`${f.label}: ${wordOf(f.level)}`} sx={{ outline: 0, width: 'min(300px, calc(100vw - 16px))', bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '12px', boxShadow: '0 8px 24px rgba(22,26,34,0.16)', p: 1.5, mt: '2px', fontSize: 14 }}>
            <Box component="b" sx={{ display: 'block', fontSize: 14, color: '#161A22', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.label}</Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12, color: INK2, mt: '2px', mb: 0.75 }}>
              <Mark level={f.level} label={f.label} />{strength(f.level)}
            </Box>
            <p style={{ margin: 0 }}>{f.text}</p>
            {f.chips && <Chips chips={f.chips} />}
            {f.stated && (
              <Box role="group" aria-label={QUESTIONS[f.group]} sx={{ mx: '-12px', mb: '-12px', mt: 1.5, px: '12px', py: 1, bgcolor: '#F6F7F9', borderTop: `1px solid ${LINE}`, borderRadius: '0 0 12px 12px' }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px 12px' }}>
                  <Box component="span" sx={{ fontSize: 13, fontWeight: 600, color: '#161A22', flex: '1 1 140px' }}>{QUESTIONS[f.group]}</Box>
                  <Box sx={{ display: 'flex', gap: '6px', flex: { xs: '1 1 100%', sm: 'none' } }}>
                    {/* aria-disabled, not disabled: a disabled button loses focus, and the popover closes when focus leaves it. */}
                    {(['right', 'not_right'] as const).map((v) => {
                      const on = ev?.verdict === v;
                      return (
                        <Box key={v} component="button" type="button" aria-disabled={busy} aria-pressed={on} onClick={() => { if (!busy) onPress(v); }}
                          sx={{ font: 'inherit', fontSize: 13, fontWeight: 600, height: 28, minWidth: 52, px: 1.5, borderRadius: '999px', cursor: 'pointer', border: `1px solid ${on ? PRI : EDGE}`, bgcolor: on ? PRI : '#fff', color: on ? '#fff' : '#161A22', flex: { xs: 1, sm: 'none' },
                            '@media (pointer: coarse)': { height: 40 }, '&:hover': { bgcolor: on ? PRI_D : '#F1ECFE' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&[aria-disabled=true]': { opacity: 0.6, cursor: 'default' } }}
                        >{v === 'right' ? 'Yes' : 'No'}</Box>
                      );
                    })}
                  </Box>
                </Box>
                <Box component="span" aria-live="polite" sx={{ display: 'block', color: INK2, fontSize: 12, mt: ev ? 0.5 : 0 }}>{ev ? 'Saved. This does not change your list.' : ''}</Box>
              </Box>
            )}
          </Box>
        </Popper>
      </Box>
    </ClickAwayListener>
  );
}
