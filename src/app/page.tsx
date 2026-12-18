'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import type { ApiError, PerformanceResponse, RankResponse, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import type { BrowseResponse } from '@/app/api/browse/route';
import AboutDrawer from '@/components/AboutDrawer';
import RecommendedTab, { POOL, type RecommendedState } from '@/components/recommended/RecommendedTab';
import AllRoles, { type BrowseState } from '@/components/squad-shell/AllRoles';
import { useFeedback } from '@/components/recommended/useFeedback';
import { useAlerts } from '@/components/alerts/useAlerts';
import { WINDOW_DAYS } from '@/matching/alerts';
import { CartContext, useCart } from '@/components/cart/useCart';
import CartList from '@/components/cart/CartList';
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
  const [browse, setBrowse] = useState<{ data: BrowseResponse | null; error: string | null }>({ data: null, error: null });
  const [drawer, setDrawer] = useState(false);
  const [perf, setPerf] = useState<PerformanceState>({ data: null, loading: false, error: null });
  const [nonce, setNonce] = useState({ list: 0, rec: 0, perf: 0 });
  const bump = (k: keyof typeof nonce) => setNonce((n) => ({ ...n, [k]: n[k] + 1 }));
  const defaulted = useRef(false);
  const updating = useRef(false);
  const opener = useRef<HTMLButtonElement | null>(null);

  // Read the query string once on mount. Old links (compare, ranker) are ignored; tab=performance opens the drawer.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setRecruiterId(q.get('recruiter') ?? '');
    if (q.get('tab') === 'performance') setDrawer(true);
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

  // Mirror state into the query string.
  useEffect(() => {
    if (!urlRead) return;
    const q = new URLSearchParams();
    if (recruiterId) q.set('recruiter', recruiterId);
    if (drawer) q.set('tab', 'performance');
    const s = q.toString();
    window.history.replaceState(null, '', s ? `?${s}` : window.location.pathname);
  }, [recruiterId, drawer, urlRead]);

  // Test results are fetched when the drawer is first opened, then kept.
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

  // The whole candidate list from the hybrid ranker, counting the recruiter's stored good matches (feedback=1).
  useEffect(() => {
    if (!recruiterId) { setRec({ recruiterId: '', data: null, loading: false, error: null, token: 0, notice: null }); return; }
    const ac = new AbortController();
    const isUpdate = updating.current;
    updating.current = false;
    setRec((r) => ({ ...r, recruiterId, data: r.recruiterId === recruiterId ? r.data : null, loading: true, error: null, notice: isUpdate ? r.notice : null }));
    getJson<RankResponse>(`/api/rank?recruiter=${encodeURIComponent(recruiterId)}&ranker=hybrid&limit=100&feedback=1`, ac.signal)
      .then((data) =>
        setRec((r) => {
          let notice: string | null = null;
          let token = r.token;
          if (isUpdate && r.data) {
            const before = new Set(r.data.results.slice(0, 10).map((x) => x.roleId));
            const entered = data.results.slice(0, 10).filter((x) => !before.has(x.roleId)).length;
            notice = entered > 0 ? `Updated. ${entered} ${entered === 1 ? 'role' : 'roles'} entered your top 10.` : 'Updated. Your top 10 did not change.';
            token += 1;
          }
          return { recruiterId, data, loading: false, error: null, token, notice };
        }),
      )
      .catch((e) => { if (!isAbort(e)) setRec((r) => ({ ...r, recruiterId, data: null, loading: false, error: errMsg(e) })); });
    return () => ac.abort();
  }, [recruiterId, nonce.rec]);

  // Frame data: open-role counts and the newest roles.
  useEffect(() => {
    if (!urlRead) return;
    const ac = new AbortController();
    getJson<BrowseResponse>(`/api/browse${recruiterId ? `?recruiter=${encodeURIComponent(recruiterId)}` : ''}`, ac.signal)
      .then((data) => setBrowse({ data, error: null }))
      .catch((e) => { if (!isAbort(e)) setBrowse((b) => ({ data: b.data, error: errMsg(e) })); });
    return () => ac.abort();
  }, [urlRead, recruiterId]);

  const selected = useMemo(() => recruiters.find((r) => r.id === recruiterId) ?? null, [recruiters, recruiterId]);

  // Feedback and alerts live here: the bell in the top bar and the list below share them.
  const ranked = selected && rec.recruiterId === selected.id ? rec.data : null;
  const all = useMemo(() => ranked?.results ?? [], [ranked]);
  const list = useMemo(
    () => (ranked && selected ? { ranker: 'hybrid', asOf: ranked.asOf, roles: all.slice(0, POOL).map((r) => ({ roleId: r.roleId, position: r.rank })) } : null),
    [ranked, selected, all],
  );
  const fb = useFeedback(selected?.id ?? null, list);
  const pinned = (ranked?.pins?.length ?? 0) > 0;
  const alerts = useAlerts({ recruiterId: selected?.id ?? null, roles: all, asOf: ranked?.asOf ?? null, fb, pinned });
  const passedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'pass' && e.roleId).map((e) => e.roleId as string)), [fb.events]);
  const [goTo, setGoTo] = useState<{ roleId: string; n: number } | null>(null);
  const anyInWindow = useMemo(() => {
    if (!ranked) return false;
    const to = new Date(Date.parse(ranked.asOf)).toISOString();
    const from = new Date(Date.parse(ranked.asOf) - WINDOW_DAYS * 86_400_000).toISOString();
    return all.some((r) => r.postedAt >= from && r.postedAt < to);
  }, [ranked, all]);
  const changeLevel = () => {
    const el = document.getElementById('alert-level') ?? document.getElementById('rec-h');
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  };
  const cart = useCart({ recruiterId: selected?.id ?? null, roles: all, fb, goTo: (roleId) => setGoTo((g) => ({ roleId, n: (g?.n ?? 0) + 1 })) });
  const b = browse.data;
  const tableState: BrowseState = { rows: b?.rows ?? null, error: browse.error && !b ? browse.error : null };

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
          personal: (selected?.historyRoles ?? 0) > 0 || (ranked.goodMatchRoleIds?.length ?? 0) > 0 || !!selected && Object.values(selected.preferences).some((v) => (Array.isArray(v) ? v.length > 0 : !!v)),
          onGoTo: (roleId) => setGoTo((g) => ({ roleId, n: (g?.n ?? 0) + 1 })),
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
        <CartList />
        <RecommendedTab
          recruiter={selected}
          detail={detail.data}
          ranking={rec}
          fb={fb}
          goTo={goTo}
          onRetry={() => bump('rec')}
          onUpdate={() => { updating.current = true; bump('rec'); }}
          actions={
            <Button
              ref={opener}
              variant="text"
              size="small"
              onClick={() => setDrawer(true)}
              aria-haspopup="dialog"
              sx={{ color: '#4E5665', border: '1px solid #E3E6EC', px: 2, flex: 'none' }}
            >
              How it performs
            </Button>
          }
        />
        <AllRoles state={tableState} />
      </Box>
      <AboutDrawer open={drawer} onClose={() => setDrawer(false)} ranking={rec.data} perf={perf} onRetry={() => bump('perf')} />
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
