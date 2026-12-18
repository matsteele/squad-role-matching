'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import type {
  ApiError,
  PerformanceResponse,
  RankResponse,
  RankerInfo,
  RecruiterDetail,
  RecruiterSummary,
} from '@/app/_data/types';
import EmptyPrompt from '@/components/EmptyPrompt';
import RankedList, { type Column } from '@/components/RankedList';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import Skeleton from '@mui/material/Skeleton';
import { CompareSelect, RankerSelect } from '@/components/RankerSelect';
import RecruiterContext from '@/components/RecruiterContext';
import RecruiterPicker from '@/components/RecruiterPicker';
import PerformanceTab, { type PerformanceState } from '@/components/performance/PerformanceTab';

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

const emptyColumn: Column = { data: null, loading: false, error: null };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

function Matcher() {
  const theme = useTheme();
  const isLg = useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true });
  const isMd = useMediaQuery(theme.breakpoints.up('md'), { noSsr: true });

  const [recruiters, setRecruiters] = useState<RecruiterSummary[]>([]);
  const [recruitersState, setRecruitersState] = useState<{ loading: boolean; error: string | null }>({ loading: true, error: null });
  const [rankers, setRankers] = useState<RankerInfo[]>([]);
  const [recruiterId, setRecruiterId] = useState('');
  const [ranker, setRanker] = useState('');
  const [compare, setCompare] = useState('');
  const [urlRead, setUrlRead] = useState(false);
  const [detail, setDetail] = useState<{ data: RecruiterDetail | null; loading: boolean; error: string | null }>({ data: null, loading: false, error: null });
  const [colA, setColA] = useState<Column>(emptyColumn);
  const [colB, setColB] = useState<Column>(emptyColumn);
  const [tab, setTab] = useState(0);
  const [view, setView] = useState<'recommendations' | 'performance'>('recommendations');
  const [perf, setPerf] = useState<PerformanceState>({ data: null, loading: false, error: null });
  const [perfNonce, setPerfNonce] = useState(0);
  const [nonce, setNonce] = useState({ list: 0, detail: 0, a: 0, b: 0 });
  const bump = (k: keyof typeof nonce) => setNonce((n) => ({ ...n, [k]: n[k] + 1 }));

  // Read the query string once on mount.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setRecruiterId(q.get('recruiter') ?? '');
    setRanker(q.get('ranker') ?? '');
    setCompare(q.get('compare') ?? '');
    if (q.get('tab') === 'performance') setView('performance');
    setUrlRead(true);
  }, []);

  // Load recruiters.
  useEffect(() => {
    const ac = new AbortController();
    setRecruitersState({ loading: true, error: null });
    getJson<RecruiterSummary[]>('/api/recruiters', ac.signal)
      .then((d) => {
        setRecruiters(d);
        setRecruitersState({ loading: false, error: null });
      })
      .catch((e) => {
        if (!isAbort(e)) setRecruitersState({ loading: false, error: errMsg(e) });
      });
    return () => ac.abort();
  }, [nonce.list]);

  // Load rankers; default to the first (the registry's default).
  useEffect(() => {
    const ac = new AbortController();
    getJson<RankerInfo[]>('/api/rankers', ac.signal)
      .then((d) => setRankers(d))
      .catch(() => {});
    return () => ac.abort();
  }, [nonce.list]);

  useEffect(() => {
    if (!urlRead || rankers.length === 0) return;
    if (!rankers.some((r) => r.name === ranker)) {
      setRanker(rankers[0].name);
    }
    if (compare && (compare === ranker || !rankers.some((r) => r.name === compare))) setCompare('');
  }, [rankers, ranker, compare, urlRead]);

  const canCompare = rankers.length >= 2;
  const compareName = canCompare ? compare : '';

  // Mirror state into the query string.
  useEffect(() => {
    if (!urlRead) return;
    const q = new URLSearchParams();
    if (recruiterId) q.set('recruiter', recruiterId);
    if (ranker) q.set('ranker', ranker);
    // Keep the requested compare in the URL until the ranker list has loaded and can validate it.
    const c = rankers.length === 0 ? compare : compareName;
    if (c) q.set('compare', c);
    if (view === 'performance') q.set('tab', 'performance');
    const s = q.toString();
    window.history.replaceState(null, '', s ? `?${s}` : window.location.pathname);
  }, [recruiterId, ranker, compare, compareName, rankers.length, urlRead, view]);

  // The performance results are fetched when that tab is first opened, then kept.
  useEffect(() => {
    if (view !== 'performance' || perf.data) return;
    const ac = new AbortController();
    setPerf({ data: null, loading: true, error: null });
    getJson<PerformanceResponse>('/api/performance', ac.signal)
      .then((data) => setPerf({ data, loading: false, error: null }))
      .catch((e) => {
        if (!isAbort(e)) setPerf({ data: null, loading: false, error: errMsg(e) });
      });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, perfNonce]);

  // Recruiter detail.
  useEffect(() => {
    if (!recruiterId) {
      setDetail({ data: null, loading: false, error: null });
      return;
    }
    const ac = new AbortController();
    setDetail((d) => ({ data: d.data?.id === recruiterId ? d.data : null, loading: true, error: null }));
    getJson<RecruiterDetail>(`/api/recruiters/${encodeURIComponent(recruiterId)}`, ac.signal)
      .then((data) => setDetail({ data, loading: false, error: null }))
      .catch((e) => {
        if (!isAbort(e)) setDetail({ data: null, loading: false, error: errMsg(e) });
      });
    return () => ac.abort();
  }, [recruiterId, nonce.detail]);

  // Ranks. Each column refetches on its own; both fire together when the recruiter changes.
  const loadRank = useCallback(
    (name: string, set: (c: Column | ((c: Column) => Column)) => void, ac: AbortController, id: string) => {
      set((c) => ({ data: c.data, loading: true, error: null }));
      getJson<RankResponse>(
        `/api/rank?recruiter=${encodeURIComponent(id)}&ranker=${encodeURIComponent(name)}&limit=20`,
        ac.signal,
      )
        .then((data) => set({ data, loading: false, error: null }))
        .catch((e) => {
          if (!isAbort(e)) set({ data: null, loading: false, error: errMsg(e) });
        });
    },
    [],
  );

  const prevRecruiter = useRef('');
  useEffect(() => {
    if (!recruiterId || !ranker) {
      setColA(emptyColumn);
      return;
    }
    if (prevRecruiter.current !== recruiterId) setColA(emptyColumn);
    const ac = new AbortController();
    loadRank(ranker, setColA, ac, recruiterId);
    return () => ac.abort();
  }, [recruiterId, ranker, nonce.a, loadRank]);

  useEffect(() => {
    if (!recruiterId || !compareName) {
      setColB(emptyColumn);
      return;
    }
    if (prevRecruiter.current !== recruiterId) setColB(emptyColumn);
    const ac = new AbortController();
    loadRank(compareName, setColB, ac, recruiterId);
    return () => ac.abort();
  }, [recruiterId, compareName, nonce.b, loadRank]);

  useEffect(() => {
    prevRecruiter.current = recruiterId;
    setTab(0);
  }, [recruiterId]);

  const selected = useMemo(
    () => recruiters.find((r) => r.id === recruiterId) ?? null,
    [recruiters, recruiterId],
  );
  const infoA = rankers.find((r) => r.name === ranker);
  const infoB = rankers.find((r) => r.name === compareName);

  const ranksA = useMemo(() => new Map((colA.data?.results ?? []).map((r) => [r.roleId, r.rank])), [colA.data]);
  const ranksB = useMemo(() => new Map((colB.data?.results ?? []).map((r) => [r.roleId, r.rank])), [colB.data]);
  const agreement = useMemo(() => {
    const ra = colA.data?.results;
    const rb = colB.data?.results;
    if (!ra || !rb) return null;
    const overlap10 = ra.filter((r) => r.rank <= 10 && (ranksB.get(r.roleId) ?? 99) <= 10).length;
    const sameTop = ra.length > 0 && rb.length > 0 && ra[0].roleId === rb[0].roleId;
    const shared = ra.filter((r) => ranksB.has(r.roleId)).length;
    return { overlap10, sameTop, shared, of: Math.min(ra.length, rb.length) };
  }, [colA.data, colB.data, ranksB]);

  const name = selected?.name ?? detail.data?.name ?? 'this recruiter';
  const summaryForContext = selected ?? detail.data;
  const coldStart =
    detail.data !== null &&
    detail.data.historyRoles === 0 &&
    detail.data.preferences.roleTypes.length === 0 &&
    detail.data.preferences.locations.length === 0 &&
    detail.data.preferences.functions.length === 0 &&
    !detail.data.preferences.freeText?.trim();

  const columns: { info: RankerInfo | undefined; col: Column; which: 'a' | 'b'; name: string }[] = [
    { info: infoA, col: colA, which: 'a', name: ranker },
  ];
  if (compareName) columns.push({ info: infoB, col: colB, which: 'b', name: compareName });

  const renderColumn = (c: (typeof columns)[number]) => {
    const info = c.info ?? { name: c.name, label: c.name };
    return (
      <RankedList
        key={c.which}
        ranker={info}
        column={c.col}
        recruiterName={name}
        letter={columns.length > 1 ? c.which.toUpperCase() : undefined}
        other={
          columns.length > 1
            ? c.which === 'a'
              ? { letter: 'B', label: infoB?.label ?? compareName, ranks: ranksB, loaded: !!colB.data }
              : { letter: 'A', label: infoA?.label ?? ranker, ranks: ranksA, loaded: !!colA.data }
            : undefined
        }
        onRetry={() => bump(c.which)}
      />
    );
  };

  const results = (() => {
    if (!recruiterId) return null;
    const note = coldStart && (
      <Box
        sx={{ bgcolor: '#EEF1FC', color: '#24369C', borderRadius: 1, px: 1.5, py: 1, mb: 2, display: 'flex', gap: 1, alignItems: 'flex-start' }}
      >
        <InfoOutlinedIcon sx={{ fontSize: 16, mt: '2px', flexShrink: 0 }} />
        <Typography variant="body2" component="span">
          No history or stated preferences, so this order is not personal to this recruiter.
        </Typography>
      </Box>
    );
    if (columns.length === 1) {
      return (
        <Box sx={{ maxWidth: 760 }}>
          {note}
          {renderColumn(columns[0])}
        </Box>
      );
    }
    const summary = (
      <Box sx={{ bgcolor: '#fff', border: '1px solid #DFE3E9', borderRadius: 1, px: 2, py: 1, mb: 2 }}>
        {agreement ? (
          <Typography variant="body2" color="text.secondary">
            <b style={{ fontWeight: 600, color: '#161A22' }}>{agreement.overlap10} of the top 10</b> appear in both ·{' '}
            <b style={{ fontWeight: 600, color: '#161A22' }}>{agreement.sameTop ? 'same #1' : 'different #1'}</b> ·{' '}
            <b style={{ fontWeight: 600, color: '#161A22' }}>{agreement.shared} of {agreement.of}</b> shared
          </Typography>
        ) : (
          <Skeleton height={20} width={320} />
        )}
      </Box>
    );
    if (isMd) {
      return (
        <>
          {note}
          {summary}
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
            {columns.map((c) => (
              <Box key={c.which} sx={{ minWidth: 0 }}>{renderColumn(c)}</Box>
            ))}
          </Box>
        </>
      );
    }
    return (
      <>
        {note}
        {summary}
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ mb: 1.5 }}>
          {columns.map((c) => (
            <Tab
              key={c.which}
              sx={{ minWidth: 0 }}
              label={
                <Box component="span" sx={{ display: 'block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.which.toUpperCase()} · {c.info?.label ?? c.name}
                </Box>
              }
            />
          ))}
        </Tabs>
        {renderColumn(columns[Math.min(tab, columns.length - 1)])}
      </>
    );
  })();

  const contextNode =
    recruiterId && summaryForContext ? (
      <RecruiterContext
        summary={summaryForContext}
        detail={detail.data}
        loading={detail.loading}
        error={detail.error}
        onRetry={() => bump('detail')}
        variant={isLg ? 'panel' : 'accordion'}
      />
    ) : recruiterId && detail.error ? (
      <Alert severity="error" action={<Button size="small" onClick={() => bump('detail')}>Retry</Button>}>
        {detail.error}
      </Alert>
    ) : null;

  return (
    <>
    <Box component="header" sx={{ bgcolor: '#fff', borderBottom: '1px solid #DFE3E9', position: 'sticky', top: 0, zIndex: 10 }}>
      <Container maxWidth="xl" sx={{ px: { xs: 2, md: 3 }, py: 1.5 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 1, md: 1.5 }} sx={{ alignItems: { md: 'center' } }}>
          <Typography variant="h6" component="h1" sx={{ display: { xs: 'none', md: 'block' }, mr: 1, whiteSpace: 'nowrap' }}>
            Role recommendations
          </Typography>
          {view === 'recommendations' && (
          <RecruiterPicker
            recruiters={recruiters}
            value={selected}
            loading={recruitersState.loading}
            onChange={(r) => {
              setCompare((c) => c);
              setRecruiterId(r?.id ?? '');
            }}
          />
          )}
          {view === 'recommendations' && rankers.length > 0 && (
            <Stack direction="row" spacing={1.5}>
              <RankerSelect rankers={rankers} value={ranker} onChange={setRanker} />
              {canCompare && (
                <CompareSelect rankers={rankers} primary={ranker} value={compareName} onChange={setCompare} />
              )}
            </Stack>
          )}
        </Stack>
        <Tabs
          value={view === 'performance' ? 1 : 0}
          onChange={(_, v) => setView(v === 1 ? 'performance' : 'recommendations')}
          variant="fullWidth"
          sx={{ borderBottom: 0, mt: 0.5, '@media (min-width:900px)': { '& .MuiTabs-flexContainer': { justifyContent: 'flex-start' } } }}
        >
          <Tab label="Recommendations" sx={{ flex: { md: '0 0 auto' } }} />
          <Tab label="How it performs" sx={{ flex: { md: '0 0 auto' } }} />
        </Tabs>
      </Container>
    </Box>
    <Container maxWidth="xl" sx={{ px: { xs: 2, md: 3 }, pt: 3, pb: 3 }}>
      {view === 'performance' ? (
        <PerformanceTab state={perf} onRetry={() => setPerfNonce((n) => n + 1)} />
      ) : (
      <>
      {recruitersState.error && (
        <Alert severity="error" sx={{ mb: 2 }} action={<Button size="small" onClick={() => bump('list')}>Retry</Button>}>
          {recruitersState.error}
        </Alert>
      )}

      {!recruiterId ? (
        <EmptyPrompt
          suggestions={recruiters}
          loading={recruitersState.loading}
          onPick={(r) => setRecruiterId(r.id)}
        />
      ) : isLg ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: '280px minmax(0, 1fr)', gap: 3, alignItems: 'start' }}>
          <Box>
            {contextNode}
          </Box>
          <Box sx={{ minWidth: 0 }}>{results}</Box>
        </Box>
      ) : (
        <Stack spacing={2}>
          {contextNode}
          {results}
        </Stack>
      )}
      </>
      )}
    </Container>
    </>
  );
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <Matcher />
    </Suspense>
  );
}
