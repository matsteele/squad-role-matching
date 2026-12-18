'use client';
import { useState } from 'react';
import Box from '@mui/material/Box';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import type { RankedRole } from '@/app/_data/types';
import { formatArrangement, formatComp } from '../format';
import type { FeedbackEvent, FeedbackInput } from './useFeedback';
import { FIT_GROUPS, Mark, fitOf, wordOf, type Fit } from './marks';

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';
const OK = '#15663F';
const EDGE = '#8A93A3';
const STAR = '#F5B301';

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
const quiet = {
  font: 'inherit', fontSize: 12, lineHeight: '20px', px: 1, borderRadius: '999px', border: '1px solid transparent', bgcolor: 'transparent', color: INK2, cursor: 'pointer', whiteSpace: 'nowrap',
  '&:hover': { bgcolor: '#F6F4FC', borderColor: LINE, color: '#161A22' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 1 },
  '&[aria-pressed=true]': { bgcolor: PRI_L, color: PRI_D, fontWeight: 600 },
} as const;
const card = { bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '16px', mb: 1.5, scrollMarginTop: 16 } as const;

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
  role, order, expanded, onToggle, onHover, historyRoles, prefsStated, fb,
}: {
  role: RankedRole;
  /** Number shown on the card: position among roles not passed. */
  order: number;
  expanded: boolean;
  onToggle: () => void;
  onHover: (id: string | null) => void;
  historyRoles: number;
  prefsStated: boolean;
  fb: Feedback;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try { await f(); } finally { setBusy(false); }
  };

  const mine = fb.events.filter((e) => e.roleId === role.roleId);
  const saved = [...mine].reverse().find((e) => e.kind === 'save');
  const good = [...mine].reverse().find((e) => e.kind === 'good_match');
  const passed = [...mine].reverse().find((e) => e.kind === 'pass');
  const fitAll = FIT_GROUPS.map((g) => fitOf(role, g.key, g.label, historyRoles));
  const strip = fitAll.filter((f) => f.group !== 'company' || (f.level !== null && f.level !== 0));

  const locDetail = role.signals?.preferences?.detail;
  const locStated = (locDetail?.locationsStated as string[] | undefined) ?? [];
  const locHit = (locDetail?.locationsMatched as string[] | undefined) ?? [];
  const pay = role.compText?.trim() || (role.maxComp ? formatComp(role.compText, role.maxComp).text : null);
  const arrangement = formatArrangement(role.workArrangement);
  const popEv = role.signals?.popularity?.evidence as { recent?: number; windowDays?: number } | undefined;
  const recent = Number(popEv?.recent ?? 0);
  const windowDays = Number(popEv?.windowDays ?? 60);

  if (passed) {
    return (
      <Box component="article" id={`role-${role.roleId}`} sx={card}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, px: 2, py: 1.25, color: INK2 }}>
          <span>
            <b>Noted.</b> Not for you: {role.title} at {role.company} ({REASONS.find((r) => r.key === passed.reason)?.label.toLowerCase() ?? 'other'})
          </span>
          <Box component="button" disabled={busy} sx={btn} onClick={() => run(() => fb.undo(passed.id))}>Undo</Box>
        </Box>
      </Box>
    );
  }

  const factRow = (f: Fit) => {
    const ev = [...mine].reverse().find((e) => e.kind === 'fact' && e.factGroup === f.group);
    const press = (verdict: 'right' | 'not_right') =>
      run(async () => {
        if (ev && ev.verdict === verdict) return void (await fb.undo(ev.id));
        const next = await fb.send({ kind: 'fact', roleId: role.roleId, position: role.rank, factGroup: f.group, verdict });
        if (next && ev) await fb.undo(ev.id);
      });
    return (
      <Box key={f.group} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '150px 1fr auto' }, gap: { xs: 0.5, sm: 1.5 }, py: 1.25, borderTop: `1px solid ${LINE}` }}>
        <Box component="dt" sx={{ display: 'flex', flexDirection: { xs: 'row', sm: 'column' }, justifyContent: 'space-between', alignItems: { xs: 'center', sm: 'flex-start' }, gap: '3px' }}>
          <b>{f.label}</b>
          <Box component="span" sx={{ fontSize: 12, color: INK2, display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Mark level={f.level} label={f.label} />{wordOf(f.level)}
          </Box>
        </Box>
        <Box component="dd" sx={{ m: 0, minWidth: 0 }}>
          <p style={{ margin: 0 }}>{f.text}</p>
          {f.chips && <Chips chips={f.chips} />}
        </Box>
        {f.stated && (
          <Box role="group" aria-label={`Is this right for you, ${f.label}`} sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', justifySelf: { sm: 'end' }, alignSelf: 'start' }}>
            <Box component="button" disabled={busy} aria-pressed={ev?.verdict === 'right'} sx={quiet} onClick={() => press('right')}>✓ Right</Box>
            <Box component="button" disabled={busy} aria-pressed={ev?.verdict === 'not_right'} sx={quiet} onClick={() => press('not_right')}>✕ Not right</Box>
            <Box component="span" aria-live="polite" sx={{ color: INK2, fontSize: 12 }}>{ev ? 'Noted' : ''}</Box>
          </Box>
        )}
      </Box>
    );
  };

  const showFit = historyRoles > 0 || prefsStated;
  return (
    <Box component="article" id={`role-${role.roleId}`} onMouseEnter={() => onHover(role.roleId)} onMouseLeave={() => onHover(null)} sx={card}>
      <Box sx={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: '0 8px', px: 2, pt: 2 }}>
        <Box component="span" sx={{ fontSize: 12, fontWeight: 600, color: INK2, pt: '3px' }}>{order}</Box>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
            <Box component="h3" sx={{ fontSize: 16, lineHeight: 1.375, fontWeight: 600, m: 0, overflowWrap: 'anywhere', minWidth: 0 }}>{role.title}</Box>
            <Box
              component="button" disabled={busy} aria-pressed={!!saved} aria-label={saved ? `Saved: ${role.title}. Press to unsave` : `Save ${role.title}`} title={saved ? 'Saved' : 'Save'}
              onClick={() => run(async () => (saved ? fb.undo(saved.id) : fb.send({ kind: 'save', roleId: role.roleId, position: role.rank })))}
              sx={{ flex: 'none', mt: '-4px', width: 32, height: 32, display: 'grid', placeItems: 'center', border: 0, borderRadius: '50%', bgcolor: 'transparent', cursor: 'pointer', color: saved ? STAR : INK2, '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 1 } }}
            >
              {saved ? <StarIcon sx={{ fontSize: 22, color: STAR }} /> : <StarBorderIcon sx={{ fontSize: 22 }} />}
            </Box>
          </Box>
          <Box component="p" sx={{ m: 0, color: INK2, overflowWrap: 'anywhere' }}>{role.company}{pay ? ` · ${pay}` : ''}</Box>
          <Box component="p" sx={{ m: 0, mt: 0.75, fontWeight: 600, overflowWrap: 'anywhere' }}>
            {role.location ?? 'Location not listed'}
            {arrangement && <Box component="span" sx={{ ml: 1, fontWeight: 500, fontSize: 12, px: 1, py: '1px', borderRadius: '999px', bgcolor: '#FFF1DC', color: '#8A4B00', whiteSpace: 'nowrap' }}>{arrangement}</Box>}
            {locStated.length > 0 && (locHit.length > 0
              ? <Box component="span" sx={{ fontWeight: 400, fontSize: 12, color: OK }}> ✓ in your locations ({locHit.join(', ')})</Box>
              : <Box component="span" sx={{ fontWeight: 400, fontSize: 12, color: INK2 }}> not in your stated locations</Box>)}
          </Box>
        </Box>
      </Box>

      {showFit ? (
        <Box
          component="button"
          aria-expanded={expanded}
          aria-label={`Why this role, ${role.title}`}
          onClick={onToggle}
          sx={{
            all: 'unset', boxSizing: 'border-box', display: 'grid', gridTemplateColumns: { xs: 'repeat(3, minmax(0, 1fr)) 20px', sm: `repeat(${strip.length}, minmax(0, 1fr)) 20px` },
            gap: 1, width: '100%', pt: 1.5, pb: 1.5, pl: { xs: 2, sm: '52px' }, pr: 2, cursor: 'pointer', borderRadius: '16px',
            '&:hover': { bgcolor: '#F9F8FD' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: '-2px' },
          }}
        >
          {strip.map((f) => (
            <Box key={f.group} component="span" sx={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
              <Mark level={f.level} label={f.label} />
              <Box component="b" sx={{ fontSize: 12, lineHeight: 1.333, fontWeight: 600 }}>{f.label}</Box>
              <Box component="span" sx={{ fontSize: 12, lineHeight: 1.333, color: INK2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{f.short}</Box>
            </Box>
          ))}
          <Box component="span" sx={{ alignSelf: 'center', justifySelf: 'end', gridColumn: { xs: 4, sm: 'auto' }, gridRow: { xs: 1, sm: 'auto' }, width: 8, height: 8, borderRight: `2px solid ${INK2}`, borderBottom: `2px solid ${INK2}`, transform: expanded ? 'rotate(-135deg)' : 'rotate(45deg)', mt: expanded ? '4px' : '-4px' }} />
        </Box>
      ) : <Box sx={{ height: 12 }} />}

      {expanded && showFit && (
        <Box>
          <Box component="dl" sx={{ m: 0, px: 2, pl: { xs: 2, sm: '52px' }, pb: 0.5 }}>{fitAll.map(factRow)}</Box>
          {recent > 0 && (
            <Box component="p" sx={{ m: 0, py: 1.25, px: 2, pl: { xs: 2, sm: '52px' }, borderTop: `1px solid ${LINE}`, color: INK2, fontSize: 12 }}>
              {recent} other {recent === 1 ? 'recruiter' : 'recruiters'} picked this up in the last {windowDays} days. This also affects the order.
            </Box>
          )}
        </Box>
      )}

      <Box sx={{ display: 'flex', gap: 1, px: 2, pl: { xs: 2, sm: '52px' }, pb: asking ? 1 : 2 }}>
        <Box
          component="button" disabled={busy} aria-pressed={!!good}
          sx={{ ...btn, minWidth: 132, justifyContent: 'center', ...(good ? { bgcolor: PRI, borderColor: PRI, color: '#fff', '&:hover': { bgcolor: PRI_D } } : {}) }}
          onClick={() => run(async () => (good ? fb.undo(good.id) : fb.send({ kind: 'good_match', roleId: role.roleId, position: role.rank })))}
        >
          {good ? '✓ Good match' : 'Good match'}
        </Box>
        <Box component="button" sx={{ ...btn, minWidth: 132, justifyContent: 'center' }} aria-expanded={asking} onClick={() => setAsking((a) => !a)}>Not for me</Box>
      </Box>
      {asking && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, px: 2, pl: { xs: 2, sm: '52px' }, pb: 2 }}>
          <Box component="span" sx={{ color: INK2, mr: 0.25 }}>What is off?</Box>
          {REASONS.map((r) => (
            <Box key={r.key} component="button" disabled={busy} sx={{ ...btn, height: 28, px: 1.5, fontWeight: 400 }}
              onClick={() => run(async () => { const ok = await fb.send({ kind: 'pass', roleId: role.roleId, position: role.rank, reason: r.key }); if (ok) setAsking(false); })}>
              {r.label}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
