'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import type { ApiError, Pin, PinOptionsResponse, PerformanceResponse, RankResponse, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import type { BrowseResponse } from '@/app/api/browse/route';
import RecommendedTab, { type RecommendedState } from '@/components/recommended/RecommendedTab';
import SearchBox from '@/components/search/SearchBox';
import SearchNote from '@/components/search/SearchNote';
import { searchRoles } from '@/components/search/match';
import { useFeedback } from '@/components/recommended/useFeedback';
import { useAlerts } from '@/components/alerts/useAlerts';
import { WINDOW_DAYS, levelForCount } from '@/matching/alerts';
import type { LevelProps } from '@/components/recommended/LevelLine';
import PinBar from '@/components/recommended/PinBar';
import { CartContext, useCart } from '@/components/cart/useCart';
import ModelSettings from '@/components/settings/ModelSettings';
import { useSignalWeights } from '@/components/settings/useSignalWeights';
import TopBar from '@/components/squad-shell/TopBar';
import type { PerformanceState } from '@/components/performance/PerformanceTab';

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      msg = ((await res.json()) as ApiError).error || msg;
    } catch {}
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

/** Recruiter the page opens on when the URL names none. */
const DEFAULT_RECRUITER_ID = 'fdd1a6ab-ce9c-44cf-8299-c990a6be03e0';

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

function Matcher() {
  const [recruiters, setRecruiters] = useState<RecruiterSummary[]>([]);
  const [recruitersState, setRecruitersState] = useState<{ loading: boolean; error: string | null }>({ loading: true, error: null });
  const [recruiterId, setRecruiterId] = useState('');
  const [urlRead, setUrlRead] = useState(false);
  const [detail, setDetail] = useState<{ data: RecruiterDetail | null; loading: boolean; error: string | null }>({ data: null, loading: false, error: null });
  const [rec, setRec] = useState<RecommendedState>({ recruiterId: '', data: null, loading: false, error: null, token: 0, notice: null });
  const [browse, setBrowse] = useState<{ data: BrowseResponse | null; error: string | null; rid: string }>({ data: null, error: null, rid: '' });
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState<{ open: boolean; part: 'settings' | 'performance' }>({ open: false, part: 'settings' });
  const drawer = panel.open;
  const [perf, setPerf] = useState<PerformanceState>({ data: null, loading: false, error: null });
  const [nonce, setNonce] = useState({ list: 0, rec: 0, perf: 0 });
  const bump = (k: keyof typeof nonce) => setNonce((n) => ({ ...n, [k]: n[k] + 1 }));
  const defaulted = useRef(false);
  /** Why the next ranking request is a re-rank: the bookmarks button, a settings change, or a pin change. */
  const updating = useRef<'update' | 'pin' | 'bookmarks' | null>(null);

  // Read the query string once on mount. Old links (compare, ranker) are ignored; tab=performance opens the settings panel at its second part.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setRecruiterId(q.get('recruiter') ?? '');
    if (q.get('tab') === 'performance') setPanel({ open: true, part: 'performance' });
    setUrlRead(true);
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    setRecruitersState({ loading: true, error: null });
    getJson<RecruiterSummary[]>('/api/recruiters', ac.signal)
      .then((d) => { setRecruiters(d); setRecruitersState({ loading: false, error: null }); })
      .catch((e) => { if (!isAbort(e)) setRecruitersState({ loading: false, error: errMsg(e) }); });
    return () => ac.abort();
  }, [nonce.list]);

  // With no recruiter in the URL, start on the default recruiter (or the first in the list).
  useEffect(() => {
    if (!urlRead || recruiterId || defaulted.current || recruiters.length === 0) return;
    defaulted.current = true;
    setRecruiterId((recruiters.find((r) => r.id === DEFAULT_RECRUITER_ID) ?? recruiters[0]).id);
  }, [urlRead, recruiterId, recruiters]);

  // A search belongs to one recruiter's list.
  useEffect(() => { setSearch(''); }, [recruiterId]);

  // Mirror state into the query string.
  useEffect(() => {
    if (!urlRead) return;
    const q = new URLSearchParams();
    if (recruiterId) q.set('recruiter', recruiterId);
    if (panel.open && panel.part === 'performance') q.set('tab', 'performance');
    const s = q.toString();
    window.history.replaceState(null, '', s ? `?${s}` : window.location.pathname);
  }, [recruiterId, panel, urlRead]);

  // Test results are fetched when the panel is first opened, then kept.
  useEffect(() => {
    if (!drawer || perf.data) return;
    const ac = new AbortController();
    setPerf({ data: null, loading: true, error: null });
    getJson<PerformanceResponse>('/api/performance', ac.signal)
      .then((data) => setPerf({ data, loading: false, error: null }))
      .catch((e) => { if (!isAbort(e)) setPerf({ data: null, loading: false, error: errMsg(e) }); });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawer, nonce.perf]);

  // Recruiter detail.
  useEffect(() => {
    if (!recruiterId) { setDetail({ data: null, loading: false, error: null }); return; }
    const ac = new AbortController();
    setDetail((d) => ({ data: d.data?.id === recruiterId ? d.data : null, loading: true, error: null }));
    getJson<RecruiterDetail>(`/api/recruiters/${encodeURIComponent(recruiterId)}`, ac.signal)
      .then((data) => setDetail({ data, loading: false, error: null }))
      .catch((e) => { if (!isAbort(e)) setDetail({ data: null, loading: false, error: errMsg(e) }); });
    return () => ac.abort();
  }, [recruiterId]);

  // The whole candidate list from the hybrid ranker, counting the recruiter's stored bookmarks (feedback=1).
  useEffect(() => {
    if (!recruiterId) { setRec({ recruiterId: '', data: null, loading: false, error: null, token: 0, notice: null }); return; }
    const ac = new AbortController();
    const isUpdate = updating.current;
    updating.current = null;
    setRec((r) => ({ ...r, recruiterId, data: r.recruiterId === recruiterId ? r.data : null, loading: true, error: null, notice: isUpdate ? r.notice : null, bookmarkNotice: isUpdate ? r.bookmarkNotice : null }));
    getJson<RankResponse>(`/api/rank?recruiter=${encodeURIComponent(recruiterId)}&ranker=hybrid&limit=100&feedback=1`, ac.signal)
      .then((data) =>
        setRec((r) => {
          let notice: string | null = null;
          let bookmarkNotice: string | null = null;
          let token = r.token;
          if (isUpdate === 'pin' && r.data) {
            const meet = data.results.filter((x) => x.meetsPins).length;
            notice = !data.pins?.length ? 'Updated. No pins are set.' : meet === 0 ? 'No open role meets all your pins. Each of these misses at least one.' : `Updated. ${meet} of ${data.candidates} open roles meet your pins.`;
            token += 1;
          } else if (isUpdate && r.data) {
            const before = new Set(r.data.results.slice(0, 10).map((x) => x.roleId));
            const entered = data.results.slice(0, 10).filter((x) => !before.has(x.roleId)).length;
            notice = entered > 0 ? `Updated. ${entered} ${entered === 1 ? 'role' : 'roles'} entered your top 10.` : 'Updated. Your top 10 did not change.';
            token += 1;
            // The bookmarks button shows its own result in the cart column; the others show theirs near the cards.
            if (isUpdate === 'bookmarks') { bookmarkNotice = notice; notice = null; }
          }
          return { recruiterId, data, loading: false, error: null, token, notice, bookmarkNotice };
        }),
      )
      .catch((e) => { if (!isAbort(e)) setRec((r) => ({ ...r, recruiterId, data: null, loading: false, error: errMsg(e) })); });
    return () => ac.abort();
  }, [recruiterId, nonce.rec]);

  // Frame data: open-role counts and every open role (for the search box).
  useEffect(() => {
    if (!urlRead) return;
    const ac = new AbortController();
    getJson<BrowseResponse>(`/api/browse${recruiterId ? `?recruiter=${encodeURIComponent(recruiterId)}` : ''}`, ac.signal)
      .then((data) => setBrowse({ data, error: null, rid: recruiterId }))
      .catch((e) => { if (!isAbort(e)) setBrowse((b) => ({ ...b, error: errMsg(e) })); });
    return () => ac.abort();
  }, [urlRead, recruiterId]);

  const selected = useMemo(() => recruiters.find((r) => r.id === recruiterId) ?? null, [recruiters, recruiterId]);

  // Feedback and alerts live here: the bell in the top bar and the list below share them.
  const ranked = selected && rec.recruiterId === selected.id ? rec.data : null;
  const all = useMemo(() => ranked?.results ?? [], [ranked]);
  const list = useMemo(
    () => (ranked && selected ? { ranker: 'hybrid', asOf: ranked.asOf, roles: all.map((r) => ({ roleId: r.roleId, position: r.rank })) } : null),
    [ranked, selected, all],
  );
  const fb = useFeedback(selected?.id ?? null, list);
  const pinned = (ranked?.pins?.length ?? 0) > 0;
  const alerts = useAlerts({ recruiterId: selected?.id ?? null, roles: all, asOf: ranked?.asOf ?? null, fb, pinned });
  // Pins: the values come from the stored events, so a reload keeps them. A pin or unpin re-ranks as soon as the server confirms.
  const pins = useMemo(
    () => fb.events.filter((e) => e.kind === 'pin' && e.pinGroup && e.pinValue).map((e) => ({ id: e.id, group: e.pinGroup as Pin['group'], value: e.pinValue as string })),
    [fb.events],
  );
  const pinsRef = useRef(pins);
  pinsRef.current = pins;
  const pinWork = useRef(new Set<string>());
  const [pinOptions, setPinOptions] = useState<PinOptionsResponse | null>(null);
  useEffect(() => {
    if (!recruiterId) { setPinOptions(null); return; }
    const ac = new AbortController();
    setPinOptions(null);
    getJson<PinOptionsResponse>(`/api/pins/options?recruiter=${encodeURIComponent(recruiterId)}`, ac.signal)
      .then(setPinOptions)
      .catch(() => {});
    return () => ac.abort();
  }, [recruiterId]);
  const pinKey = (p: Pin) => `${p.group}:${p.value}`;
  const onPin = useCallback(async (p: Pin) => {
    const k = pinKey(p);
    if (pinWork.current.has(k) || pinsRef.current.some((x) => pinKey(x) === k)) return;
    pinWork.current.add(k);
    try {
      const ev = await fb.send({ kind: 'pin', pinGroup: p.group, pinValue: p.value });
      if (ev) { updating.current = 'pin'; bump('rec'); }
    } finally { pinWork.current.delete(k); }
  }, [fb]);
  const onUnpin = useCallback(async (p: Pin) => {
    const k = `un:${pinKey(p)}`;
    const mine = pinsRef.current.find((x) => pinKey(x) === pinKey(p));
    if (!mine || pinWork.current.has(k)) return;
    pinWork.current.add(k);
    try {
      if (await fb.undo(mine.id)) { updating.current = 'pin'; bump('rec'); }
    } finally { pinWork.current.delete(k); }
  }, [fb]);
  const pinBar = useMemo(
    () => ({ options: pinOptions && pinOptions.recruiterId === selected?.id ? pinOptions.groups : {}, pinned: pins.map(({ group, value }) => ({ group, value })), onPin, onUnpin, ready: fb.loaded }),
    [pinOptions, selected?.id, pins, onPin, onUnpin, fb.loaded],
  );

  // Signal weights: a change shows at once, is saved in order, and re-ranks the way a pin does.
  const sw = useSignalWeights({ recruiterId: selected?.id ?? null, events: fb.events, send: fb.send, onSaved: () => { updating.current = 'update'; bump('rec'); } });

  // The level line on the rail, from the same alerts the bell uses.
  const level: LevelProps | null = useMemo(() => {
    if (!ranked) return null;
    const meet = pinned ? all.filter((r) => r.score > alerts.level && r.meetsPins).length : 0;
    return {
      score: alerts.level, above: alerts.above, total: alerts.total,
      aboveText: `${alerts.above} of ${alerts.total} open ${alerts.total === 1 ? 'role is' : 'roles are'} above it${pinned ? `, ${meet} meet your pins` : ''}.`,
      rateText: alerts.rate, suggested: alerts.isSuggested,
      levelAt: (n) => levelForCount(all, n),
      onDraft: alerts.setDraft, onCommit: alerts.commit, onReset: alerts.reset,
    };
  }, [ranked, all, pinned, alerts.level, alerts.above, alerts.total, alerts.rate, alerts.isSuggested, alerts.setDraft, alerts.commit, alerts.reset]);
  const passedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'pass' && e.roleId).map((e) => e.roleId as string)), [fb.events]);
  const [goTo, setGoTo] = useState<{ roleId: string; n: number } | null>(null);
  const anyInWindow = useMemo(() => {
    if (!ranked) return false;
    const to = new Date(Date.parse(ranked.asOf)).toISOString();
    const from = new Date(Date.parse(ranked.asOf) - WINDOW_DAYS * 86_400_000).toISOString();
    return all.some((r) => r.postedAt >= from && r.postedAt < to && (!pinned || r.meetsPins === true));
  }, [ranked, all, pinned]);
  const changeLevel = () => {
    const el = document.getElementById('alert-level') ?? document.getElementById('rec-h');
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  };
  const b = browse.data;
  // Worked flags belong to one recruiter: ignore the roles until the data for this one is in.
  const searchable = b && browse.rid === recruiterId ? b.roles : null;
  const matches = useMemo(() => (searchable ? searchRoles(searchable, search) : null), [searchable, search]);
  const show = useMemo(() => {
    if (!matches || !ranked) return null;
    const inList = new Set(all.map((r) => r.roleId));
    const ids = new Set(matches.filter((m) => inList.has(m.roleId)).map((m) => m.roleId));
    const worked = matches.filter((m) => m.worked);
    return { ids, key: search.trim().toLowerCase(), note: <SearchNote query={search} shown={ids.size} total={all.length} worked={worked} onClear={() => setSearch('')} /> };
  }, [matches, ranked, all, search]);
  // Show this role's card: a search that hides it is cleared in the same event.
  const goToRole = useCallback((roleId: string) => {
    if (show && !show.ids.has(roleId)) setSearch('');
    setGoTo((g) => ({ roleId, n: (g?.n ?? 0) + 1 }));
  }, [show]);
  const cart = useCart({ recruiterId: selected?.id ?? null, roles: all, fb, goTo: goToRole });

  return (
    <CartContext.Provider value={cart}>
      <TopBar
        recruiters={recruiters}
        selected={selected}
        loading={recruitersState.loading}
        onChange={(r) => setRecruiterId(r?.id ?? '')}
        browseCount={b?.activeRoles ?? null}
        myCandidates={b?.myCandidates ?? null}
        mySaved={selected?.savedRoles ?? null}
        bell={ranked ? {
          alerts, passedIds, pinned, anyInWindow,
          personal: (selected?.historyRoles ?? 0) > 0 || (ranked.goodMatchRoleIds?.length ?? 0) > 0 || !!selected && [selected.preferences.roleTypes, selected.preferences.locations, selected.preferences.functions].some((v) => v.length > 0),
          onGoTo: goToRole,
          onChangeLevel: changeLevel,
        } : undefined}
      />
      <Box component="main" sx={{ maxWidth: 1280, mx: 'auto', px: { xs: 2, md: 3 }, pt: 4, pb: 8 }}>
        <Box component="h1" sx={{ fontSize: 28, lineHeight: 1.2, fontWeight: 600, m: 0 }}>Browse Roles</Box>
        <Box component="p" sx={{ m: 0, mt: 0.5, mb: 4, color: '#4E5665' }}>
          {b ? `${b.activeRoles} active opportunities across ${b.companies} companies` : '\u00a0'}
        </Box>
        {recruitersState.error && (
          <Alert severity="error" sx={{ mb: 2 }} action={<Button size="small" onClick={() => bump('list')}>Retry</Button>}>{recruitersState.error}</Alert>
        )}
        {detail.error && <Alert severity="error" sx={{ mb: 2 }}>{detail.error}</Alert>}
        <RecommendedTab
          recruiter={selected}
          detail={detail.data}
          ranking={rec}
          fb={fb}
          pinBar={pinBar}
          settings={<><SearchBox value={search} onChange={setSearch} /><PinBar {...pinBar} /></>}
          show={show}
          popularityOff={sw.weights.popularity === 'off'}
          popularityReverse={sw.weights.popularity === 'reverse'}
          level={level}
          goTo={goTo}
          onRetry={() => bump('rec')}
          onUpdate={() => { updating.current = 'bookmarks'; bump('rec'); }}
          actions={
            <ModelSettings
              weights={sw.weights} onStep={sw.setStep} onReset={sw.reset} notice={ranked ? rec.notice : null}
              ranking={ranked} pinBar={pinBar} perf={perf} onRetryPerf={() => bump('perf')}
              open={panel.open} part={panel.part} onOpenChange={(open, part) => setPanel({ open, part })}
            />
          }
        />
      </Box>
    </CartContext.Provider>
  );
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <Matcher />
    </Suspense>
  );
}
