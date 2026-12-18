'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import type {
  ApiError,
  RankResponse,
  RankerInfo,
  RecruiterDetail,
  RecruiterSummary,
} from '@/app/_data/types';
import EmptyPrompt from '@/components/EmptyPrompt';
import RankedList, { type Column } from '@/components/RankedList';
import { CompareSelect, RankerSelect } from '@/components/RankerSelect';
import RecruiterContext from '@/components/RecruiterContext';
import RecruiterPicker from '@/components/RecruiterPicker';
import type { InBoth } from '@/components/RoleCard';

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
  const [nonce, setNonce] = useState({ list: 0, detail: 0, a: 0, b: 0 });
  const bump = (k: keyof typeof nonce) => setNonce((n) => ({ ...n, [k]: n[k] + 1 }));

  // Read the query string once on mount.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setRecruiterId(q.get('recruiter') ?? '');
    setRanker(q.get('ranker') ?? '');
    setCompare(q.get('compare') ?? '');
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

  // Load rankers; default to the first non-stub, else the first.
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
      setRanker((rankers.find((r) => !r.stub) ?? rankers[0]).name);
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
    if (compareName) q.set('compare', compareName);
    const s = q.toString();
    window.history.replaceState(null, '', s ? `?${s}` : window.location.pathname);
  }, [recruiterId, ranker, compareName, urlRead]);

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

  const inBoth = useMemo(() => {
    if (!colA.data || !colB.data || !infoA || !infoB) return null;
    const topB = new Map(colB.data.results.filter((r) => r.rank <= 10).map((r) => [r.roleId, r.rank]));
    const m = new Map<string, InBoth>();
    for (const r of colA.data.results) {
      const b = topB.get(r.roleId);
      if (r.rank <= 10 && b !== undefined) m.set(r.roleId, { a: r.rank, b, labelA: infoA.label, labelB: infoB.label });
    }
    return m;
  }, [colA.data, colB.data, infoA, infoB]);
  const inBothB = useMemo(() => {
    if (!inBoth) return null;
    return inBoth;
  }, [inBoth]);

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
    const info = c.info ?? { name: c.name, label: c.name, stub: false };
    return (
      <RankedList
        key={c.which}
        ranker={info}
        column={c.col}
        recruiterName={name}
        inBoth={(c.which === 'a' ? inBoth : inBothB) ?? undefined}
        onRetry={() => bump(c.which)}
      />
    );
  };

  const results = (() => {
    if (!recruiterId) return null;
    const note = coldStart && (
      <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
        No history or stated preferences: this list is ordered by role priority only.
      </Alert>
    );
    if (columns.length === 1) {
      return (
        <Box sx={{ maxWidth: 760 }}>
          {note}
          {renderColumn(columns[0])}
        </Box>
      );
    }
    if (isMd) {
      return (
        <>
          {note}
          <Grid container spacing={2}>
            {columns.map((c) => (
              <Grid key={c.which} size={6}>{renderColumn(c)}</Grid>
            ))}
          </Grid>
        </>
      );
    }
    return (
      <>
        {note}
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ mb: 1.5 }}>
          {columns.map((c) => (
            <Tab key={c.which} label={`${c.info?.label ?? c.name}${c.info?.stub ? ' (stub)' : ''}`} />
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
    <Container maxWidth="xl" sx={{ px: { xs: 2, md: 3 }, py: 2 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' }, mb: 2 }}>
        <Typography variant="h6" component="h1" sx={{ display: { xs: 'none', md: 'block' }, mr: 1 }}>
          Role recommendations
        </Typography>
        <RecruiterPicker
          recruiters={recruiters}
          value={selected}
          loading={recruitersState.loading}
          onChange={(r) => {
            setCompare((c) => c);
            setRecruiterId(r?.id ?? '');
          }}
        />
        {rankers.length > 0 && (
          <Stack direction="row" spacing={1.5}>
            <RankerSelect rankers={rankers} value={ranker} onChange={setRanker} />
            {canCompare && (
              <CompareSelect rankers={rankers} primary={ranker} value={compareName} onChange={setCompare} />
            )}
          </Stack>
        )}
      </Stack>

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
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 3 }}>
            <Box sx={{ position: 'sticky', top: 16, maxHeight: 'calc(100vh - 32px)', overflowY: 'auto' }}>
              {contextNode}
            </Box>
          </Grid>
          <Grid size={{ xs: 12, lg: 9 }}>{results}</Grid>
        </Grid>
      ) : (
        <Stack spacing={2}>
          {contextNode}
          {results}
        </Stack>
      )}
    </Container>
  );
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <Matcher />
    </Suspense>
  );
}
