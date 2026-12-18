'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import type { RankResponse, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import MatchLine, { type LineDot } from './MatchLine';
import RoleRow from './RoleRow';
import { Mark } from './marks';
import { useFeedback } from './useFeedback';

export interface RecommendedState {
  recruiterId: string;
  /** The whole candidate list, ranked by the hybrid ranker. */
  data: RankResponse | null;
  loading: boolean;
  error: string | null;
  /** Changes each time the list is re-ranked from "Update my list" (drives the dots' glide). */
  token: number;
  /** One line saying what the last update did. */
  notice: string | null;
}

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const POOL = 10;
const FIRST = 3;
/** A card counts as shown once this much of it is above the bottom of the window. */
const SEEN_PX = 120;

function Skeletons() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Box key={i} sx={{ bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '16px', p: 2, mb: 1.5 }}>
          <Skeleton variant="rounded" width="55%" height={22} />
          <Skeleton variant="rounded" width="40%" height={18} sx={{ mt: 0.5 }} />
          <Skeleton variant="rounded" width="100%" height={48} sx={{ mt: 1.5 }} />
        </Box>
      ))}
    </>
  );
}

/** Recruiter-facing recommendations: hybrid ranker, how good each match is, and a way to say so. */
export default function RecommendedTab({
  recruiter, detail, ranking, onRetry, onUpdate, actions,
}: {
  recruiter: RecruiterSummary | null;
  detail: RecruiterDetail | null;
  ranking: RecommendedState;
  onRetry: () => void;
  /** Re-rank with the recruiter's current good matches. */
  onUpdate: () => void;
  /** Shown at the right of the section heading. */
  actions?: ReactNode;
}) {
  const data = ranking.recruiterId === recruiter?.id ? ranking.data : null;
  const all = useMemo(() => data?.results ?? [], [data]);
  // The list on offer. Roles are logged as shown only when their card comes into view (below).
  const list = useMemo(
    () => (data && recruiter ? { ranker: 'hybrid', asOf: data.asOf, roles: all.slice(0, POOL).map((r) => ({ roleId: r.roleId, position: r.rank })) } : null),
    [data, recruiter, all],
  );
  const fb = useFeedback(recruiter?.id ?? null, list);

  const [showAll, setShowAll] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [hovered, setHovered] = useState<string | null>(null);
  const scrollTo = useRef<string | null>(null);

  // Reset the view when the list changes (another recruiter).
  const firstId = all[0]?.roleId;
  useEffect(() => {
    setShowAll(false);
    setExpanded(new Set(firstId ? [firstId] : []));
  }, [recruiter?.id, firstId]);

  const passedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'pass' && e.roleId).map((e) => e.roleId as string)), [fb.events]);
  const savedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'save' && e.roleId).map((e) => e.roleId as string)), [fb.events]);

  const goodIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'good_match' && e.roleId).map((e) => e.roleId as string)), [fb.events]);

  const appliedGood = useMemo(() => new Set(data?.goodMatchRoleIds ?? []), [data]);
  const pendingGood = goodIds.size !== appliedGood.size || [...goodIds].some((id) => !appliedGood.has(id));

  const pool = useMemo(() => all.filter((r) => !passedIds.has(r.roleId)).slice(0, POOL), [all, passedIds]);
  const order = useMemo(() => new Map(pool.map((r, i) => [r.roleId, i + 1])), [pool]);
  const shownCount = showAll ? POOL : FIRST;
  const visible = pool.slice(0, shownCount);
  const lastRank = visible.length ? visible[visible.length - 1].rank : 0;
  const visibleIds = new Set(visible.map((r) => r.roleId));

  const { markShown } = fb;
  const visibleKey = visible.map((r) => `${r.roleId}:${r.rank}`).join(',');
  useEffect(() => {
    if (!visibleKey) return;
    const io = new IntersectionObserver((entries) => {
      const items = entries
        .filter((e) => e.isIntersecting)
        .map((e) => ({ roleId: e.target.id.slice('role-'.length), position: rankOf.get(e.target.id.slice('role-'.length))! }));
      if (items.length) markShown(items);
    }, { rootMargin: `0px 0px -${SEEN_PX}px 0px` });
    const rankOf = new Map(visibleKey.split(',').map((s) => { const [id, rank] = s.split(':'); return [id, Number(rank)] as const; }));
    for (const id of rankOf.keys()) {
      const el = document.getElementById(`role-${id}`);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [visibleKey, markShown]);
  const cards = all.filter((r) => r.rank <= lastRank && (visibleIds.has(r.roleId) || passedIds.has(r.roleId)));

  const dots: LineDot[] = useMemo(
    () => all.map((r) => ({ roleId: r.roleId, title: r.title, company: r.company, location: r.location, score: r.score, order: order.get(r.roleId) ?? null, passed: passedIds.has(r.roleId), saved: savedIds.has(r.roleId), good: goodIds.has(r.roleId) })),
    [all, order, passedIds, savedIds, goodIds],
  );

  const select = (id: string) => {
    const idx = pool.findIndex((r) => r.roleId === id);
    if (idx >= FIRST) setShowAll(true);
    setExpanded((s) => new Set(s).add(id));
    scrollTo.current = id;
  };
  useEffect(() => {
    const id = scrollTo.current;
    if (!id) return;
    const el = document.getElementById(`role-${id}`);
    if (el) {
      scrollTo.current = null;
      el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  });

  if (!recruiter) return <Typography color="text.secondary">Choose a recruiter to see recommendations.</Typography>;

  const first = recruiter.name.split(' ')[0];
  const p = detail?.id === recruiter.id ? detail.preferences : recruiter.preferences;
  const prefParts = [p.roleTypes.join(', '), p.locations.join(', '), p.functions.join(', ')].filter(Boolean);
  const prefsStated = prefParts.length > 0;
  const history = detail?.id === recruiter.id ? detail.historyRoles : recruiter.historyRoles;
  const prefEv = [...fb.events].reverse().find((e) => e.kind === 'preferences');
  const answer = (verdict: 'right' | 'not_right') =>
    void (async () => {
      if (prefEv?.verdict === verdict) return void (await fb.undo(prefEv.id));
      const next = await fb.send({ kind: 'preferences', verdict });
      if (next && prefEv) await fb.undo(prefEv.id);
    })();

  const q = { font: 'inherit', fontSize: 12, lineHeight: '20px', px: 1, borderRadius: '999px', border: '1px solid transparent', bgcolor: 'transparent', color: INK2, cursor: 'pointer', '&:hover': { bgcolor: '#F6F4FC', borderColor: LINE }, '&[aria-pressed=true]': { bgcolor: '#F1ECFE', color: '#5025D0', fontWeight: 600 } } as const;
  const nOpen = data?.candidates ?? all.length;

  return (
    <Box component="section" aria-labelledby="rec-h">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
        <Box sx={{ minWidth: 0, flex: '1 1 320px' }}>
          <Box component="h2" id="rec-h" sx={{ fontSize: 20, lineHeight: 1.2, fontWeight: 600, m: 0, mb: 0.5 }}>Recommended for you</Box>
          {history > 0 || appliedGood.size > 0 ? (
            <Typography variant="body2" sx={{ color: INK2 }}>
              {first}, ordered by {[
                ...(history > 0 ? [`your ${history} past ${history === 1 ? 'role' : 'roles'}`] : []),
                ...(appliedGood.size > 0 ? [`${appliedGood.size} good ${appliedGood.size === 1 ? 'match' : 'matches'}`] : []),
                ...(prefsStated ? ['your preferences'] : []),
              ].join(', ')} and how many recruiters picked each role up.
            </Typography>
          ) : (
            <Typography variant="body2" sx={{ color: INK2 }}>
              You have no history yet, so these are the roles other recruiters are picking up. Nothing here is personal.
            </Typography>
          )}
        </Box>
        {actions}
      </Box>

      {fb.error && <Alert severity="error" sx={{ mt: 1.5 }}>Could not save that: {fb.error}</Alert>}

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px', mt: 1.5, px: 2, py: 1.25, bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '16px' }}>
        <Box component="p" sx={{ m: 0, flex: '1 1 260px', overflowWrap: 'anywhere' }}>
          {prefsStated ? <><b>You told Squad:</b> {prefParts.join(' · ')}</> : 'You have not told Squad your preferences.'}
        </Box>
        {prefsStated && (
          <Box component="span" role="group" aria-label="Are your preferences still right" sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: INK2, fontSize: 12 }}>
            Still right?
            <Box component="button" aria-pressed={prefEv?.verdict === 'right'} sx={q} onClick={() => answer('right')}>Yes</Box>
            <Box component="button" aria-pressed={prefEv?.verdict === 'not_right'} sx={q} onClick={() => answer('not_right')}>No</Box>
            {prefEv && <b style={{ fontWeight: 600 }}>Noted.</b>}
          </Box>
        )}
      </Box>

      {(pendingGood || ranking.notice) && (
        <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
          {pendingGood && (
            <>
              <Button variant="contained" size="small" disabled={ranking.loading} onClick={onUpdate} sx={{ bgcolor: '#6B3BF5', '&:hover': { bgcolor: '#5025D0' } }}>Update my list</Button>
              <Typography variant="body2" sx={{ color: INK2 }}>
                {goodIds.size > 0 ? `${goodIds.size} good ${goodIds.size === 1 ? 'match' : 'matches'} to use` : 'A good match was removed'}
              </Typography>
            </>
          )}
          {!pendingGood && ranking.notice && <Typography variant="body2" role="status" sx={{ color: INK2 }}>{ranking.notice}</Typography>}
        </Box>
      )}
      <Box sx={{ mt: 2 }}>
        <MatchLine
          animateToken={ranking.token}
          dots={dots}
          loading={!data}
          caption={`Each dot is one of your ${nOpen} open roles, placed by ${history === 0 && !prefsStated && appliedGood.size === 0 ? 'how many recruiters picked each role up' : "the model's score"}. Dots close together are nearly equal.`}
          highlight={new Set([...expanded, ...(hovered ? [hovered] : [])])}
          onSelect={select}
        />
      </Box>

      {(history > 0 || appliedGood.size > 0 || prefsStated) && (
        <Box component="ul" aria-label="Key" sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', m: 0, mb: 1.5, p: 0, listStyle: 'none', color: INK2, fontSize: 12 }}>
          {([[3, 'Strong for your list'], [2, 'Typical'], [1, 'Weak'], [0, 'None'], [null, 'No data yet']] as const).map(([l, t]) => (
            <Box component="li" key={t} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Mark level={l} label={t} />{t}</Box>
          ))}
        </Box>
      )}

      {ranking.error && ranking.recruiterId === recruiter.id ? (
        <Alert severity="error" action={<Button size="small" onClick={onRetry}>Retry</Button>}>{ranking.error}</Alert>
      ) : !data ? (
        <Skeletons />
      ) : all.length === 0 ? (
        <Typography color="text.secondary">No open roles to recommend right now.</Typography>
      ) : (
        <>
          {cards.map((r) => (
            <RoleRow
              key={r.roleId} role={r} order={order.get(r.roleId) ?? 0} expanded={expanded.has(r.roleId)} historyRoles={history + appliedGood.size} prefsStated={prefsStated} fb={fb}
              onToggle={() => setExpanded((s) => { const n = new Set(s); if (!n.delete(r.roleId)) n.add(r.roleId); return n; })}
              onHover={setHovered}
            />
          ))}
          {pool.length > FIRST && (
            <Box sx={{ textAlign: 'center', mt: 1 }}>
              <Button variant="outlined" onClick={() => setShowAll((s) => !s)} sx={{ borderColor: '#8A93A3', color: '#161A22' }}>
                {showAll ? 'Show fewer' : `Show ${pool.length - FIRST} more`}
              </Button>
            </Box>
          )}
          {(history > 0 || appliedGood.size > 0 || prefsStated) && (
            <Typography variant="caption" sx={{ display: 'block', color: INK2, mt: 2 }}>
              Each mark compares a role with the other open roles on your list. It is not a chance of placing a candidate.
            </Typography>
          )}
        </>
      )}
    </Box>
  );
}
