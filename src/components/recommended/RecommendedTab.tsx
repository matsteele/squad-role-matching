'use client';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { RankResponse, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import MatchLine, { type LineDot, type RangeWindow } from './MatchLine';
import RoleRow from './RoleRow';
import PinBar, { type PinBarProps } from './PinBar';
import type { LevelProps } from './LevelLine';
import { Mark } from './marks';
import type { useFeedback } from './useFeedback';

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
export const POOL = 10;
const FIRST = 5;
/** A card counts as shown once this much of it is above the bottom of the window. */
const SEEN_PX = 120;
/** From this window width the match line becomes a sticky rail beside the cards. */
const RAIL_MIN = 1000;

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
  recruiter, detail, ranking, fb, goTo, onRetry, onUpdate, actions, pinBar, level,
}: {
  recruiter: RecruiterSummary | null;
  detail: RecruiterDetail | null;
  ranking: RecommendedState;
  fb: ReturnType<typeof useFeedback>;
  /** Show this role's card, growing the list to reach it. `n` changes on each request. */
  goTo: { roleId: string; n: number } | null;
  onRetry: () => void;
  /** Re-rank with the recruiter's current good matches. */
  onUpdate: () => void;
  /** Shown at the right of the section heading. */
  actions?: ReactNode;
  /** Pins under the heading; absent until the options are known. */
  pinBar?: PinBarProps;
  /** The alert level line on the match line. */
  level?: LevelProps | null;
}) {
  const data = ranking.recruiterId === recruiter?.id ? ranking.data : null;
  const all = useMemo(() => data?.results ?? [], [data]);
  const [showAll, setShowAll] = useState(false);
  // Cards needed to reach a role beyond the first POOL (from an alert).
  const [reach, setReach] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const selectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const touch = useMediaQuery('(hover: none)');
  const wide = useMediaQuery(`(min-width:${RAIL_MIN}px)`);
  const railBox = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState<Set<string>>(new Set());
  const lastWin = useRef<RangeWindow | null>(null);
  const scrollTo = useRef<string | null>(null);

  // Reset the view when the list changes (another recruiter).
  const firstId = all[0]?.roleId;
  useEffect(() => {
    setShowAll(false);
    setReach(0);
    setSelected(null);
  }, [recruiter?.id, firstId]);
  // The rail takes the room left under it: from its own top (or the 16px sticky offset, whichever is lower) to the bottom of the window less 16px.
  const recruiterId = recruiter?.id;
  useEffect(() => {
    const el = railBox.current;
    if (!wide || !el) return;
    let raf = 0;
    let last = -1;
    const apply = () => {
      raf = 0;
      const top = Math.max(16, el.getBoundingClientRect().top);
      const h = Math.round(Math.min(640, Math.max(360, window.innerHeight - top - 16)));
      if (h !== last) { last = h; el.style.height = `${h}px`; }
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const ro = new ResizeObserver(queue);
    ro.observe(document.body);
    return () => { window.removeEventListener('scroll', queue); window.removeEventListener('resize', queue); ro.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [wide, recruiterId]);
  useEffect(() => () => { if (selectTimer.current) clearTimeout(selectTimer.current); }, []);

  const passedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'pass' && e.roleId).map((e) => e.roleId as string)), [fb.events]);
  const savedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'save' && e.roleId).map((e) => e.roleId as string)), [fb.events]);

  const goodIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'good_match' && e.roleId).map((e) => e.roleId as string)), [fb.events]);

  const appliedGood = useMemo(() => new Set(data?.goodMatchRoleIds ?? []), [data]);
  const pendingGood = goodIds.size !== appliedGood.size || [...goodIds].some((id) => !appliedGood.has(id));

  const pool = useMemo(() => all.filter((r) => !passedIds.has(r.roleId)).slice(0, Math.max(POOL, reach)), [all, passedIds, reach]);
  const order = useMemo(() => new Map(pool.map((r, i) => [r.roleId, i + 1])), [pool]);
  const shownCount = showAll ? pool.length : FIRST;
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
  const firstMiss = all.find((r) => r.pins && !r.meetsPins && !passedIds.has(r.roleId) && visibleIds.has(r.roleId))?.roleId;
  const cards = all.filter((r) => r.rank <= lastRank && (visibleIds.has(r.roleId) || passedIds.has(r.roleId)));

  // Which cards are in view, by the same rule as the shown-logging above; drives the range window on the line.
  const cardsKey = cards.map((r) => r.roleId).join(',');
  useEffect(() => {
    const seen = new Set<string>();
    setInView(new Set());
    if (!cardsKey) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = e.target.id.slice('role-'.length);
        if (e.isIntersecting) seen.add(id); else seen.delete(id);
      }
      setInView(new Set(seen));
    }, { rootMargin: `0px 0px -${SEEN_PX}px 0px` });
    for (const id of cardsKey.split(',')) {
      const el = document.getElementById(`role-${id}`);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [cardsKey]);

  const dots: LineDot[] = useMemo(
    () => all.map((r) => ({ roleId: r.roleId, title: r.title, company: r.company, location: r.location, score: r.score, order: order.get(r.roleId) ?? null, passed: passedIds.has(r.roleId), saved: savedIds.has(r.roleId), good: goodIds.has(r.roleId), missesPin: !!r.pins && !r.meetsPins })),
    [all, order, passedIds, savedIds, goodIds],
  );

  const nOpenAll = data?.candidates ?? all.length;
  const pinsOn = !!all[0]?.pins;
  const anyMiss = all.some((r) => r.pins && !r.meetsPins);
  const pinGroups = useMemo(() => new Map((pinBar?.pinned ?? []).map((p) => [p.value, p.group] as [string, string])), [pinBar?.pinned]);
  const range: RangeWindow | null = useMemo(() => {
    const seen = all.filter((r) => inView.has(r.roleId) && order.has(r.roleId));
    if (seen.length === 0) return lastWin.current;
    const orders = seen.map((r) => order.get(r.roleId) as number);
    const from = Math.min(...orders), to = Math.max(...orders);
    const scores = seen.map((r) => r.score);
    lastWin.current = { lo: Math.min(...scores), hi: Math.max(...scores), text: from === to ? `Showing ${from} of ${nOpenAll}` : `Showing ${from} to ${to} of ${nOpenAll}` };
    return lastWin.current;
  }, [all, inView, order, nOpenAll]);

  const select = (id: string) => {
    const idx = pool.findIndex((r) => r.roleId === id);
    if (idx >= FIRST) setShowAll(true);
    if (idx < 0) {
      // Beyond the list: grow it to the cards up to that role.
      const target = all.find((r) => r.roleId === id);
      if (target) { setReach(all.filter((r) => r.rank <= target.rank && !passedIds.has(r.roleId)).length); setShowAll(true); }
    }
    setSelected(id);
    if (selectTimer.current) clearTimeout(selectTimer.current);
    selectTimer.current = setTimeout(() => setSelected(null), 1500);
    scrollTo.current = id;
  };
  useEffect(() => {
    if (goTo) select(goTo.roleId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo]);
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

  const line = (vertical: boolean) => (
    <MatchLine
      animateToken={ranking.token}
      dots={dots}
      loading={!data}
      vertical={vertical}
      range={range}
      level={level}
      caption={`Each dot is an open role, placed by ${history === 0 && !prefsStated && appliedGood.size === 0 ? 'how many recruiters picked it up' : "the model's score"}. Close dots are nearly equal.${pinsOn && anyMiss ? ' Outlined roles miss a pin.' : ''}`}
      highlight={new Set([...(selected ? [selected] : []), ...(hovered ? [hovered] : [])])}
      onSelect={select}
    />
  );

  return (
    <Box component="section" aria-labelledby="rec-h">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
        <Box sx={{ minWidth: 0, flex: '1 1 320px' }}>
          <Box component="h2" id="rec-h" tabIndex={-1} sx={{ outline: 0, fontSize: 20, lineHeight: 1.2, fontWeight: 600, m: 0, mb: 0.5 }}>Recommended for you</Box>
          {history > 0 || appliedGood.size > 0 ? (
            <Typography variant="body2" sx={{ color: INK2 }}>
              {first}, ordered by {pinsOn ? 'your pins first, then ' : ''}{[
                ...(history > 0 ? [`your ${history} past ${history === 1 ? 'role' : 'roles'}`] : []),
                ...(appliedGood.size > 0 ? [`${appliedGood.size} good ${appliedGood.size === 1 ? 'match' : 'matches'}`] : []),
                ...(prefsStated ? ['your preferences'] : []),
              ].join(', ')} and how many recruiters picked each role up.
            </Typography>
          ) : (
            <Typography variant="body2" sx={{ color: INK2 }}>
              {pinsOn ? 'You have no history yet, so after your pins these are the roles other recruiters are picking up. Apart from your pins, nothing here is personal.' : 'You have no history yet, so these are the roles other recruiters are picking up. Nothing here is personal.'}
            </Typography>
          )}
        </Box>
        {actions}
      </Box>

      {pinBar && <Box sx={{ mt: 1.5 }}><PinBar {...pinBar} /></Box>}

      {fb.error && <Alert severity="error" sx={{ mt: 1.5 }}>Could not save that: {fb.error}</Alert>}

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
      {!wide && <Box sx={{ mt: 2 }}>{line(false)}</Box>}

      <Box sx={wide ? { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 232px', columnGap: 3, alignItems: 'start', mt: 2 } : undefined}>
        <Box sx={{ minWidth: 0 }}>
        {(history > 0 || appliedGood.size > 0 || prefsStated) && (
          <Box component="ul" aria-label="Key" sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', m: 0, mb: 1.5, p: 0, listStyle: 'none', color: INK2, fontSize: 12 }}>
            {([[3, 'Strong for your list'], [2, 'Typical'], [1, 'Weak'], [0, 'None'], [null, 'No data yet']] as const).map(([l, t]) => (
              <Box component="li" key={t} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Mark level={l} label={t} />{t}</Box>
            ))}
            <Box component="li" sx={{ fontStyle: 'italic' }}>{touch ? 'Tap a fact to see why.' : 'Point at a fact to see why.'}</Box>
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
              <Fragment key={r.roleId}>
                {r.roleId === firstMiss && (
                  <Box role="separator" aria-label="These miss a pin" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 2, mb: 1.5, color: INK2, fontSize: 13, fontWeight: 600, '&::before, &::after': { content: '""', flex: 1, borderTop: `1px solid ${LINE}` }, '&::before': { display: 'none' } }}>
                    <span>These miss a pin</span>
                  </Box>
                )}
                <RoleRow
                  role={r} order={order.get(r.roleId) ?? 0} flash={selected === r.roleId} historyRoles={history + appliedGood.size} prefsStated={prefsStated} fb={fb}
                  onHover={setHovered} pinGroups={pinGroups}
                />
              </Fragment>
            ))}
            {pool.length > FIRST && (
              <Box sx={{ textAlign: 'center', mt: 1 }}>
                <Button variant="outlined" onClick={() => { if (showAll) setReach(0); setShowAll((s) => !s); }} sx={{ borderColor: '#8A93A3', color: '#161A22' }}>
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
        {wide && (
          <Box ref={railBox} sx={{ position: 'sticky', top: 16, height: 'min(640px, calc(100vh - 32px))' }}>{line(true)}</Box>
        )}
      </Box>
    </Box>
  );
}
