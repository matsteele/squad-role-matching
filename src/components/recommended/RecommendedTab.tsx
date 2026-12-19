'use client';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import StarredPanel from '../starred/StarredPanel';
import Star from '../starred/StarIcon';
import { ANNOUNCE, announce } from '../starred/announce';
import type { RankResponse, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import MatchLine, { type LineDot, type RangeWindow } from './MatchLine';
import RoleRow from './RoleRow';
import SortControl from './SortControl';
import { ordinal, recommendedLabel, sizeFor, sortRoles, type SortKey } from './sort';
import type { LevelProps } from './LevelLine';
import { bookmarkedIds, sameIds, toggleBookmark, type useFeedback } from './useFeedback';
import { PopularityContext } from './PopularityFact';
import { computePopularity } from '@/matching/popularity';
import { axisFor } from './sortAxis';
import { DEFAULT_RANGE, MORE, clampRange, include, more, snapPlaces, type Range } from './range';

export interface RecommendedState {
  recruiterId: string;
  /** The whole candidate list, ranked by the hybrid ranker. */
  data: RankResponse | null;
  loading: boolean;
  error: string | null;
  /** Changes each time the list is re-ranked (drives the dots' glide). */
  token: number;
  /** One line saying what the last update did. */
  notice: string | null;
  /** What the last re-rank from "Re-rank using these roles as indicative" changed; shown under the bookmarks only. */
  bookmarkNotice?: string | null;
}

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
/** Places 1 to this many keep their number on the rail even outside the window. */
const NUMBERED = 10;

/** A card only redraws when its own role, number, outline or the saved answers change, not when the window moves. */
const Row = memo(RoleRow, (a, b) =>
  a.role === b.role && a.order === b.order && a.flash === b.flash && a.historyRoles === b.historyRoles && a.prefsStated === b.prefsStated && a.choices === b.choices && a.placeNote === b.placeNote && a.sizeNote === b.sizeNote && a.onHover === b.onHover
  && a.fb.events === b.fb.events && a.fb.send === b.fb.send && a.fb.undo === b.fb.undo);
/** A card counts as shown once this much of it is above the bottom of the window. */
const SEEN_PX = 120;
/** From this window width the match line becomes a sticky rail beside the cards. */
const RAIL_MIN = 1000;
/** From this width the bookmarks are a column beside the cards; below it a "Bookmarks (n)" button opens them as a drop-down. */
const STAR_COL_MIN = 1200;
const DROP_MIN = 600;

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

/** Least height of the rail: the chart's 320px and the words above it. */
const RAIL_MIN_H = 320 + 112;

/** Recruiter-facing recommendations: hybrid ranker, how good each match is, and a way to say so. */
export default function RecommendedTab({
  recruiter, detail, ranking, fb, goTo, onRetry, onUpdate, actions, settings, popularityOff, popularityReverse, level, toLevel, show, weightRow, onReveal,
}: {
  recruiter: RecruiterSummary | null;
  detail: RecruiterDetail | null;
  ranking: RecommendedState;
  fb: ReturnType<typeof useFeedback>;
  /** Show this role's card, growing the list to reach it. `n` changes on each request. */
  goTo: { roleId: string; n: number } | null;
  /** Show a role that the search or the filters hide, then go to it. */
  onReveal?: (roleId: string) => void;
  onRetry: () => void;
  /** Re-rank with the recruiter's current bookmarks. */
  onUpdate: () => void;
  /** Shown at the right end of the controls row. */
  actions?: ReactNode;
  /** Weight factors under the sort control; shown on the Recommended sort only. */
  weightRow?: ReactNode;
  /** The controls at the left of the row above the cards: search, filters, then the settings button. */
  settings?: ReactNode;
  /** The recruiter set Popularity to Off. */
  popularityOff?: boolean;
  /** The recruiter set Popularity to put roles with fewer recruiters first. */
  popularityReverse?: boolean;
  /** The alert level line on the match line. */
  level?: LevelProps | null;
  /** A narrowed view: only these roles are listed, with their real places. `key` changes with the search; null shows the whole list. */
  show?: { ids: Set<string>; key: string; opened: number; note: ReactNode } | null;
  /** Changes when the alert level is asked for: a sorted list goes back to the recommended sort. */
  toLevel?: number;
}) {
  const data = ranking.recruiterId === recruiter?.id ? ranking.data : null;
  const ranked = useMemo(() => data?.results ?? [], [data]);
  // The window: places listed as cards. It belongs to one recruiter; another recruiter starts at the default.
  // The narrowed view has its own window per search; the whole list keeps the window it had.
  const [win, setWin] = useState<{ rid: string | undefined; byKey: Record<string, Range> }>({ rid: undefined, byKey: {} });
  // The sort belongs to one recruiter too; another recruiter starts at the recommended order. Never stored.
  const [sortState, setSortState] = useState<{ rid: string | undefined; key: SortKey }>({ rid: undefined, key: 'recommended' });
  const [selected, setSelected] = useState<string | null>(null);
  const selectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const wide = useMediaQuery(`(min-width:${RAIL_MIN}px)`);
  const railBox = useRef<HTMLDivElement | null>(null);
  // What stands above the first card (sort row, its note, weight factors); the chart's axis starts below the same height.
  const [cardsHead, setCardsHead] = useState<HTMLDivElement | null>(null);
  const [headH, setHeadH] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!cardsHead) { setHeadH(null); return; }
    const measure = () => setHeadH(cardsHead.getBoundingClientRect().height);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(cardsHead);
    return () => ro.disconnect();
  }, [cardsHead]);
  const [inView, setInView] = useState<Set<string>>(new Set());
  const scrollTo = useRef<string | null>(null);

  const recruiterKey = recruiter?.id;
  const sort = sortState.rid === recruiterKey ? sortState.key : 'recommended';
  const all = useMemo(() => sortRoles(ranked, sort), [ranked, sort]);
  const byRecommended = sort === 'recommended';
  // The axis covers the whole list, so it stays put when a search or a filter hides roles.
  const axis = useMemo(() => (sort === 'recommended' ? null : axisFor(sort, all)), [sort, all]);
  const roles = useMemo(() => (show ? all.filter((r) => show.ids.has(r.roleId)) : all), [all, show]);
  const n = roles.length;
  const winKey = show?.key ?? '';
  const range = useMemo(() => clampRange((win.rid === recruiterKey ? win.byKey[winKey] : undefined) ?? DEFAULT_RANGE, n), [win, recruiterKey, winKey, n]);
  const setRange = (r: Range) => setWin((w) => {
    const cur = w.rid === recruiterKey ? w.byKey[winKey] : undefined;
    if (cur && cur.from === r.from && cur.to === r.to) return w;
    return { rid: recruiterKey, byKey: { ...(w.rid === recruiterKey ? w.byKey : {}), [winKey]: r } };
  });
  const chooseSort = (key: SortKey) => {
    setSortState({ rid: recruiterKey, key });
    setWin({ rid: recruiterKey, byKey: {} });
  };
  useEffect(() => { setSelected(null); }, [recruiterKey]);
  const lastToLevel = useRef(toLevel);
  useEffect(() => {
    if (toLevel === lastToLevel.current) return;
    lastToLevel.current = toLevel;
    if (toLevel && toLevel > 0 && !byRecommended) chooseSort('recommended');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toLevel]);
  // "Alerts use strength of match": once the recommended sort is drawn, the keyboard goes on from the alert line.
  const focusLevel = useRef(false);
  useEffect(() => {
    if (!byRecommended || !focusLevel.current) return;
    focusLevel.current = false;
    (document.getElementById('alert-level') ?? document.getElementById('rec-h'))?.focus({ preventScroll: true });
  }, [byRecommended]);
  // The rail takes the room left under it: from its own top (or the 16px sticky offset, whichever is lower) to the bottom of the window less 16px.
  // It holds the window text and the alert words (about 112px), so a short screen still leaves the chart 320px.
  const recruiterId = recruiter?.id;
  const emptyShow = !!show && roles.length === 0 && all.length > 0;
  useEffect(() => {
    const el = railBox.current;
    if (!wide || !el) return;
    let raf = 0;
    let last = -1;
    const apply = () => {
      raf = 0;
      const top = Math.max(16, el.getBoundingClientRect().top);
      const h = Math.round(Math.max(RAIL_MIN_H, window.innerHeight - top - 16));
      if (h !== last) { last = h; el.style.height = `${h}px`; }
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const ro = new ResizeObserver(queue);
    ro.observe(document.body);
    return () => { window.removeEventListener('scroll', queue); window.removeEventListener('resize', queue); ro.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [wide, recruiterId, emptyShow]);
  useEffect(() => () => { if (selectTimer.current) clearTimeout(selectTimer.current); }, []);

  const passedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'pass' && e.roleId).map((e) => e.roleId as string)), [fb.events]);
  const bmIds = useMemo(() => bookmarkedIds(fb.events), [fb.events]);
  const starredSet = useMemo(() => new Set(bmIds), [bmIds]);
  const appliedGood = useMemo(() => new Set(data?.goodMatchRoleIds ?? []), [data]);
  // A bookmark added or removed since the last ranking. A pin or settings change ranks with the stored bookmarks too, which clears this.
  const pendingGood = fb.loaded && !!data && !sameIds(bmIds, appliedGood);

  // Cards exist for every role, with its real place; the window says which are listed.
  const cards = useMemo(() => roles.slice(range.from - 1, range.to), [roles, range]);
  const placeOf = useMemo(() => new Map(all.map((r, i) => [r.roleId, i + 1])), [all]);
  const posOf = useMemo(() => new Map(roles.map((r, i) => [r.roleId, i + 1])), [roles]);

  // Popularity: fit alone against the place, per role, in model order (pins ignored).
  const res = useMemo(() => computePopularity(
    all.flatMap((r) => {
      const g = r.signals?.popularity;
      if (!g) return [];
      const ev = g.evidence as { recent?: number; windowDays?: number } | undefined;
      return [{ roleId: r.roleId, score: r.score, contribution: g.contribution, recent: Number(ev?.recent ?? 0), windowDays: Number(ev?.windowDays ?? 60) }];
    }),
    !!popularityOff, !!popularityReverse,
  ), [all, popularityOff, popularityReverse]);
  // The cards whose Popularity fact is open (usually one); the chart shows the latest.
  const [factRoles, setFactRoles] = useState<string[]>([]);
  const setActive = useCallback((id: string, on: boolean) => setFactRoles((cur) => {
    if (!on && !cur.includes(id)) return cur;
    const rest = cur.filter((x) => x !== id);
    return on ? [...rest, id] : rest;
  }), []);
  const popCtx = useMemo(() => ({ res, setActive, marker: byRecommended }), [res, setActive, byRecommended]);

  const { markShown } = fb;
  // A role counts as shown when its card comes into view, with its place in the list as sorted. Waits for the window to settle, so dragging past cards logs none of them.
  const shownKey = cards.filter((r) => !passedIds.has(r.roleId)).map((r) => `${r.roleId}:${placeOf.get(r.roleId)}`).join(',');
  useEffect(() => {
    if (!shownKey) return;
    const rankOf = new Map(shownKey.split(',').map((s) => { const [id, rank] = s.split(':'); return [id, Number(rank)] as const; }));
    let io: IntersectionObserver | null = null;
    const t = setTimeout(() => {
      io = new IntersectionObserver((entries) => {
        const items = entries
          .filter((e) => e.isIntersecting)
          .map((e) => ({ roleId: e.target.id.slice('role-'.length), position: rankOf.get(e.target.id.slice('role-'.length))! }));
        if (items.length) markShown(items, sort);
      }, { rootMargin: `0px 0px -${SEEN_PX}px 0px` });
      for (const id of rankOf.keys()) {
        const el = document.getElementById(`role-${id}`);
        if (el) io.observe(el);
      }
    }, 250);
    return () => { clearTimeout(t); io?.disconnect(); };
  }, [shownKey, markShown, sort]);

  // Which cards are in view: their circles on the line get a light outline.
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
    () => roles.map((r, i) => {
      const pos = i + 1;
      const place = placeOf.get(r.roleId) ?? pos;
      const listed = pos >= range.from && pos <= range.to;
      return { roleId: r.roleId, title: r.title, company: r.company, location: r.location, score: r.score, place, order: listed || place <= NUMBERED ? place : null, passed: passedIds.has(r.roleId), starred: starredSet.has(r.roleId) };
    }),
    [roles, placeOf, range, passedIds, starredSet],
  );

  const cands = useMemo(() => snapPlaces(roles.map(() => null), false), [roles]);
  const roleText = useMemo(() => (place: number) => { const r = roles[place - 1]; if (!r) return `Place ${place}`; const real = placeOf.get(r.roleId) ?? place; return `Place ${real}: ${r.title} at ${r.company}`; }, [roles, placeOf]);
  const rangeWin: RangeWindow | null = useMemo(() => {
    if (!cards.length) return null;
    const scores = cards.map((r) => r.score);
    return {
      lo: Math.min(...scores), hi: Math.max(...scores), range, total: n, cands, roleText, onChange: setRange,
      text: show ? `Showing ${range.from === range.to ? range.from : `${range.from} to ${range.to}`} of ${n} ${show.opened ? 'roles' : n === 1 ? 'match' : 'matches'}` : range.from === range.to ? `Showing ${range.from} of ${n}` : `Showing ${range.from} to ${range.to} of ${n}`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, range, n, cands, roleText, recruiterKey, show]);

  const select = (id: string) => {
    const place = posOf.get(id);
    if (!place) return;
    // The least move of the window that lists it, then on to its card.
    setRange(include(range, place, n));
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
      // Keyboard users carry on from the card, not from the control that sent them here.
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
  });

  const starCol = useMediaQuery(`(min-width:${STAR_COL_MIN}px)`);
  const dropWide = useMediaQuery(`(min-width:${DROP_MIN}px)`);
  const [dropOpen, setDropOpen] = useState(false);
  const starBtn = useRef<HTMLButtonElement | null>(null);
  const drop = useRef<HTMLDivElement | null>(null);
  const closeAfter = useRef(false);
  const [said, setSaid] = useState('');
  const open = dropOpen && !starCol;
  const closeDrop = (focusButton = true) => { setDropOpen(false); if (focusButton) starBtn.current?.focus(); };
  useEffect(() => {
    let t = 0;
    const on = (e: Event) => { setSaid(''); t = window.setTimeout(() => setSaid((e as CustomEvent<string>).detail), 30); };
    window.addEventListener(ANNOUNCE, on);
    return () => { window.removeEventListener(ANNOUNCE, on); clearTimeout(t); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDrop(); };
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!drop.current?.contains(t) && !starBtn.current?.contains(t)) setDropOpen(false);
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down); };
  }, [open]);
  // Under 600px the drop-down closes by itself 1.2s after a re-rank shows its result.
  useEffect(() => {
    if (!closeAfter.current || !ranking.bookmarkNotice) return;
    closeAfter.current = false;
    if (!open || dropWide) return;
    const t = setTimeout(() => closeDrop(), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ranking.token]);

  // Newest first.
  const starredRoles = useMemo(() => {
    const byId = new Map(all.map((r) => [r.roleId, r]));
    return [...bmIds].reverse().map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  }, [all, bmIds]);
  const panel = (inDrop: boolean) => (
    <StarredPanel
      roles={starredRoles}
      onRemove={async (r) => { await toggleBookmark(fb, r.roleId); announce(`Bookmark removed: ${r.title}`); }}
      onGoTo={(id) => { if (inDrop) closeDrop(false); if (posOf.has(id)) select(id); else onReveal?.(id); }}
      onRerank={() => { closeAfter.current = true; onUpdate(); }}
      canRerank={pendingGood && !ranking.loading}
      notice={ranking.bookmarkNotice ?? null}
      onClose={inDrop ? () => closeDrop() : undefined}
    />
  );

  if (!recruiter) return <Typography color="text.secondary">Choose a recruiter to see recommendations.</Typography>;

  const p = detail?.id === recruiter.id ? detail.preferences : recruiter.preferences;
  const prefParts = [p.roleTypes.join(', '), p.locations.join(', '), p.functions.join(', ')].filter(Boolean);
  const prefsStated = prefParts.length > 0;
  const history = detail?.id === recruiter.id ? detail.historyRoles : recruiter.historyRoles;
  const personal = history > 0 || appliedGood.size > 0 || prefsStated;
  const popular = !personal && !popularityOff;

  const line = (vertical: boolean) => (
    <MatchLine
      animateToken={ranking.token}
      dots={dots}
      loading={!data}
      vertical={vertical}
      headHeight={headH}
      range={rangeWin}
      viewing={inView}
      level={byRecommended ? level : null}
      axis={axis}
      corner={byRecommended ? undefined : (
        <Button
          variant="text" size="small"
          onClick={() => { focusLevel.current = true; chooseSort('recommended'); }}
          sx={{ px: 0, py: 0, minHeight: 24, lineHeight: 1.4, minWidth: 0, fontSize: 12, fontWeight: 600, textTransform: 'none', color: '#5025D0', '&:hover': { bgcolor: '#F1ECFE' }, '&:focus-visible': { outline: '2px solid #161A22', outlineOffset: 2 }, '@media (pointer: coarse)': { minHeight: 44 } }}
        >
          Alerts use strength of match
        </Button>
      )}
      scaleDots={all}
      pop={byRecommended && res.roles.size ? { res, active: factRoles.at(-1) ?? null } : null}
      caption=""
      highlight={new Set([...(selected ? [selected] : []), ...(hovered ? [hovered] : [])])}
      onSelect={select}
    />
  );

  return (
    <PopularityContext.Provider value={popCtx}>
    <Box component="section" aria-labelledby="rec-h">
      <Box component="h2" id="rec-h" tabIndex={-1} sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', m: 0, outline: 0 }}>{byRecommended ? recommendedLabel(popular) : 'Open roles'}</Box>
      {!personal && <Typography variant="body2" sx={{ color: INK2, mb: 1 }}>Nothing here is personal yet.{byRecommended && (popularityOff ? ' Popularity is off, so there is little to order the roles by.' : ' Roles are ordered by what other recruiters picked.')}</Typography>}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, position: 'relative' }}>
        {settings}
        {(!starCol || actions) && (
          <Box sx={{ ml: 'auto', minWidth: 0, maxWidth: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 1 }}>
            {!starCol && (
              <Button
                ref={starBtn} variant="text" size="small" aria-expanded={open} aria-controls="starred-drop"
                onClick={() => (open ? closeDrop() : setDropOpen(true))}
                startIcon={<Star on={starredRoles.length > 0} size={20} />}
                sx={{ color: '#4E5665', border: '1px solid #E3E6EC', px: 2, flex: 'none', '@media (pointer: coarse)': { minHeight: 40 } }}
              >
                Bookmarks ({starredRoles.length})
              </Button>
            )}
            {actions}
          </Box>
        )}
        {open && dropWide && (
          <Box ref={drop} id="starred-drop" role="region" aria-label="Bookmarks" sx={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', zIndex: 10, width: 360, maxWidth: '100%', maxHeight: 'calc(100vh - 120px)', overflowY: 'auto', bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '16px', boxShadow: '0 8px 24px rgba(22,26,34,0.16)', p: 2 }}>
            {panel(true)}
          </Box>
        )}
      </Box>
      {open && !dropWide && (
        <Box ref={drop} id="starred-drop" role="region" aria-label="Bookmarks" sx={{ mt: 1.5, bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '16px', p: 2 }}>
          {panel(true)}
        </Box>
      )}
      <Box role="status" aria-live="polite" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{said}</Box>

      {show && <Box sx={{ mt: 1.5 }}>{show.note}</Box>}

      {fb.error && <Alert severity="error" sx={{ mt: 1.5 }}>Could not save that: {fb.error}</Alert>}

      {ranking.notice && <Typography variant="body2" role="status" sx={{ mt: 2, color: INK2 }}>{ranking.notice}</Typography>}
      {!wide && !emptyShow && <Box sx={{ mt: 2 }}>{line(false)}</Box>}

      <Box sx={wide ? { display: 'grid', gridTemplateColumns: `${emptyShow ? '' : '232px '}minmax(0, 1fr)${starCol ? ' 240px' : ''}`, columnGap: 3, alignItems: 'start', mt: 2 } : undefined}>
        {wide && !emptyShow && (
          <Box ref={railBox} sx={{ position: 'sticky', top: 16, height: 'calc(100vh - 32px)' }}>{line(true)}</Box>
        )}
        <Box sx={{ minWidth: 0 }}>
        {ranking.error && ranking.recruiterId === recruiter.id ? (
          <Alert severity="error" action={<Button size="small" onClick={onRetry}>Retry</Button>}>{ranking.error}</Alert>
        ) : !data ? (
          <Skeletons />
        ) : emptyShow ? null : all.length === 0 ? (
          <Typography color="text.secondary">No open roles to recommend right now.</Typography>
        ) : (
          <>
            {/* flow-root keeps the rows' own margins inside, so its height is where the first card starts. */}
            <Box ref={setCardsHead} sx={{ display: 'flow-root' }}>
              <SortControl value={sort} onChange={chooseSort} count={n} popular={popular} />
              {byRecommended && weightRow}
            </Box>
            {cards.map((r) => (
              <Row
                key={r.roleId} role={r} order={placeOf.get(r.roleId) ?? 0} flash={selected === r.roleId} historyRoles={history + appliedGood.size} prefsStated={prefsStated} fb={fb}
                onHover={setHovered} choices={data?.choices}
                sizeNote={sort === 'company_size' && sizeFor(r) !== null ? `about ${sizeFor(r)} people*` : undefined}
                placeNote={byRecommended ? undefined : `${ordinal(r.rank)} in ${popular ? 'Popular with other recruiters' : 'your recommendations'}`}
              />
            ))}
            {(range.to < n || range.from > 1) && (
              <Box sx={{ textAlign: 'center', mt: 1, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 1 }}>
                {range.to < n && (
                  <Button variant="outlined" onClick={() => { const next = more(range, n); setRange(next); if (next.to >= n) requestAnimationFrame(() => document.getElementById('window-end')?.focus({ preventScroll: true })); }} sx={{ borderColor: '#8A93A3', color: '#161A22' }}>
                    Show {Math.min(MORE, n - range.to)} more
                  </Button>
                )}
                {range.from > 1 && (
                  <Button variant="text" onClick={() => { setRange(clampRange(DEFAULT_RANGE, n)); const h = document.getElementById('rec-h'); h?.scrollIntoView({ block: 'start' }); h?.focus({ preventScroll: true }); }} sx={{ color: '#5025D0' }}>
                    Back to the top
                  </Button>
                )}
              </Box>
            )}
            {personal && (
              <Typography variant="caption" sx={{ display: 'block', color: INK2, mt: 2 }}>
                Each mark compares a role with the other open roles on your list. It is not a chance of placing a candidate.
              </Typography>
            )}
          </>
        )}
        </Box>
        {starCol && (
          <Box sx={{ position: 'sticky', top: 12, maxHeight: 'calc(100vh - 24px)', overflowY: 'auto', bgcolor: '#fff', border: `1px solid ${LINE}`, borderRadius: '16px', p: 2 }}>{panel(false)}</Box>
        )}
      </Box>
    </Box>
    </PopularityContext.Provider>
  );
}
