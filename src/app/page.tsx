'use client';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import type { ApiError, Pin, PinOptionsResponse, PerformanceResponse, RankResponse, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import type { BrowseResponse } from '@/app/api/browse/route';
import RecommendedTab, { type RecommendedState } from '@/components/recommended/RecommendedTab';
import AllRoles, { type BrowseState } from '@/components/squad-shell/AllRoles';
import { useFeedback } from '@/components/recommended/useFeedback';
import { useAlerts } from '@/components/alerts/useAlerts';
import { WINDOW_DAYS, choicesToPins, sameSettings, type AlertSettings } from '@/matching/alerts';
import { fromPins } from '@/matching/choices';
import PinBar from '@/components/recommended/PinBar';
import ModelSettings from '@/components/settings/ModelSettings';
import { SIGNALS } from '@/components/settings/ModelSettings';
import { storedWeights, useSignalWeights } from '@/components/settings/useSignalWeights';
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
            // The bookmarks button shows its own result under that list; the others show theirs near the cards.
            if (isUpdate === 'bookmarks') { bookmarkNotice = notice; notice = null; }
          }
          return { recruiterId, data, loading: false, error: null, token, notice, bookmarkNotice };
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
    () => (ranked && selected ? { ranker: 'hybrid', asOf: ranked.asOf, roles: all.map((r) => ({ roleId: r.roleId, position: r.rank })) } : null),
    [ranked, selected, all],
  );
  const fb = useFeedback(selected?.id ?? null, list);
  const pinned = (ranked?.pins?.length ?? 0) > 0;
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

  // Alerts: each keeps the settings it was set with. While pins are live they are read as Prefer choices.
  const shownSettings = useMemo<AlertSettings | null>(() => (ranked ? { choices: ranked.pins?.length ? fromPins(ranked.pins) : null, weights: ranked.signalWeights ?? null } : null), [ranked]);
  const liveSettings = useMemo<AlertSettings>(() => ({ choices: pins.length ? fromPins(pins) : null, weights: storedWeights(fb.events) }), [pins, fb.events]);
  const alerts = useAlerts({ recruiterId: selected?.id ?? null, roles: all, asOf: ranked?.asOf ?? null, fb, shown: shownSettings, live: liveSettings, ranking: ranked, ready: !rec.loading });
  const liveRef = useRef(liveSettings);
  liveRef.current = liveSettings;
  const applying = useRef(false);
  // Sets the recruiter's pins and signal weights to an alert's, then one re-rank.
  const applySettings = async (s: AlertSettings) => {
    if (applying.current) return;
    applying.current = true;
    try {
      const want = choicesToPins(s.choices), have = [...pinsRef.current];
      const key = (p: Pin) => `${p.group}:${p.value}`;
      let changed = false;
      for (const p of have) if (!want.some((w) => key(w) === key(p)) && (await fb.undo(p.id))) changed = true;
      for (const w of want) if (!have.some((p) => key(p) === key(w)) && (await fb.send({ kind: 'pin', pinGroup: w.group, pinValue: w.value }))) changed = true;
      if (!sameSettings({ choices: null, weights: liveRef.current.weights }, { choices: null, weights: s.weights }) && (await fb.send({ kind: 'weights', weights: s.weights }))) changed = true;
      if (changed) { updating.current = want.length || have.length ? 'pin' : 'update'; bump('rec'); }
    } finally { applying.current = false; }
  };
  // The level line only exists on the recommended sort: ask for that sort, then bring the handle into view and focus it.
  const [toLevel, setToLevel] = useState(0);
  const focusLevel = () => {
    setToLevel((n) => n + 1);
    const t0 = Date.now();
    const go = () => {
      const el = document.getElementById('alert-level');
      if (!el) {
        if (Date.now() - t0 < 1500) { setTimeout(go, 60); return; }
        document.getElementById('rec-h')?.focus({ preventScroll: true });
        return;
      }
      el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
    };
    setTimeout(go, 60);
  };
  // Edit on an alert with other settings applies them first; the edit starts when the ranking has them.
  const pendingEdit = useRef<number | null>(null);
  const edit = async (id: number) => {
    const a = alerts.alerts.find((x) => x.id === id);
    if (!a) return;
    if (alerts.startEdit(id)) { focusLevel(); return; }
    pendingEdit.current = id;
    await applySettings(a.settings);
  };
  useEffect(() => {
    const id = pendingEdit.current;
    if (id === null) return;
    const a = alerts.alerts.find((x) => x.id === id);
    if (!a) { pendingEdit.current = null; return; }
    if (shownSettings && sameSettings(a.settings, shownSettings) && sameSettings(a.settings, liveSettings) && alerts.startEdit(id)) { pendingEdit.current = null; focusLevel(); }
  });
  const editRef = useRef(edit);
  editRef.current = edit;
  const onEdit = useCallback((id: number) => { void editRef.current(id); }, []);
  const alertLevel = alerts.level;
  // New alert and Edit, from the window or from a bell, bring the list back to the recommended sort and focus the handle.
  const newRef = useRef(() => {});
  newRef.current = () => { alerts.startNew(); focusLevel(); };
  const onNew = useCallback(() => newRef.current(), []);
  const level = useMemo(() => (alertLevel ? { ...alertLevel, onEdit, onNew } : null), [alertLevel, onEdit, onNew]);
  const passedIds = useMemo(() => new Set(fb.events.filter((e) => e.kind === 'pass' && e.roleId).map((e) => e.roleId as string)), [fb.events]);
  const [goTo, setGoTo] = useState<{ roleId: string; n: number } | null>(null);
  const inWindow = useMemo(() => {
    if (!ranked) return { any: false, meets: false };
    const to = new Date(Date.parse(ranked.asOf)).toISOString();
    const from = new Date(Date.parse(ranked.asOf) - WINDOW_DAYS * 86_400_000).toISOString();
    const posted = all.filter((r) => r.postedAt >= from && r.postedAt < to);
    return { any: posted.length > 0, meets: posted.some((r) => r.meetsPins === true) };
  }, [ranked, all]);
  const b = browse.data;
  const tableState: BrowseState = { rows: b?.rows ?? null, error: browse.error && !b ? browse.error : null };

  return (
    <>
      <TopBar
        recruiters={recruiters}
        selected={selected}
        loading={recruitersState.loading}
        onChange={(r) => setRecruiterId(r?.id ?? '')}
        browseCount={b?.activeRoles ?? null}
        myCandidates={b?.myCandidates ?? null}
        mySaved={selected?.savedRoles ?? null}
        bell={ranked ? {
          alerts, passedIds, anyInWindow: inWindow.any, windowMeetsFactors: pinned && !inWindow.meets,
          labelOf: (g) => SIGNALS[g].label,
          personal: (selected?.historyRoles ?? 0) > 0 || (ranked.goodMatchRoleIds?.length ?? 0) > 0 || !!selected && [selected.preferences.roleTypes, selected.preferences.locations, selected.preferences.functions].some((v) => v.length > 0),
          onGoTo: (roleId) => setGoTo((g) => ({ roleId, n: (g?.n ?? 0) + 1 })),
          onNew,
          onEdit: onEdit,
          onUse: (id) => { const a = alerts.alerts.find((x) => x.id === id); if (a) void applySettings(a.settings); },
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
          settings={<PinBar {...pinBar} />}
          popularityOff={sw.weights.popularity === 'off'}
          popularityReverse={sw.weights.popularity === 'reverse'}
          level={level}
          toLevel={toLevel}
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
        <AllRoles state={tableState} />
      </Box>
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
