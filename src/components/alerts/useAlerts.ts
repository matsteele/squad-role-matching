'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RankedRole } from '@/app/_data/types';
import {
  aboveWords, alertsAt, mergePast, rateText, sameSettings, suggestedLevel,
  type AlertEvaluation, type AlertRole, type AlertSettings, type AlertsResponse,
} from '@/matching/alerts';
import type { useFeedback } from '../recommended/useFeedback';
import type { LevelProps } from '../recommended/LevelLine';

export type AlertSource = RankedRole;

/** An alert the recruiter has set, as stored. */
export interface SetAlert { id: number; no: number; level: number; settings: AlertSettings }

const seenKey = (recruiterId: string) => `squad-alerts-seen:${recruiterId}`;

type Mode = { kind: 'new'; level: number | null } | { kind: 'edit'; id: number; level: number; settings: AlertSettings };

/**
 * Alerts for one recruiter. Nothing is sent: this replays which roles would have raised an alert.
 * - The draft is the dashed line. It stores nothing; `onSet` stores one alert with the settings the shown ranking used.
 * - With no alert set a draft always exists, at the suggested level. With some set there is none until "New alert" or an edit.
 * - Each set alert is evaluated by the server with the level, choices and weights it was set with (GET /api/alerts). Its line is drawn only
 *   when those equal the ones the shown ranking used.
 * - `newIds`: roles that fired for a set alert and the recruiter has not opened the window on yet (kept in this browser only).
 */
export function useAlerts({
  recruiterId, roles, asOf, fb, shown, live, ranking, ready,
}: {
  recruiterId: string | null;
  roles: AlertSource[];
  asOf: string | null;
  fb: Pick<ReturnType<typeof useFeedback>, 'events' | 'send' | 'undo' | 'loaded'>;
  /** The choices and weights the shown ranking was made with. */
  shown: AlertSettings | null;
  /** The choices and weights stored now (the ranking may not have caught up). */
  live: AlertSettings;
  /** Changes when the ranking was fetched again: the alerts are evaluated again after it. */
  ranking: unknown;
  /** The ranking is not being refreshed. */
  ready: boolean;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [saving, setSaving] = useState(false);
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [evals, setEvals] = useState<{ recruiterId: string; data: AlertEvaluation[] } | null>(null);

  const alerts = useMemo<SetAlert[]>(
    () => fb.events.filter((e) => e.kind === 'alert' && typeof e.level === 'number').map((e) => ({
      id: e.id, no: e.alertNo ?? 0, level: e.level as number, settings: { choices: e.choices ?? null, weights: e.weights ?? null },
    })).sort((x, y) => x.no - y.no),
    [fb.events],
  );
  const idsKey = alerts.map((a) => a.id).join(',');

  useEffect(() => { setMode(null); setSaving(false); }, [recruiterId]);

  // Read what was seen after mount (localStorage is not on the server).
  useEffect(() => {
    setSeen(null);
    if (!recruiterId) return;
    let ids: string[] = [];
    try { ids = JSON.parse(localStorage.getItem(seenKey(recruiterId)) ?? '[]'); } catch {}
    setSeen(new Set(Array.isArray(ids) ? ids : []));
  }, [recruiterId]);

  // The server evaluates the alerts. After the ranking is fetched again, and after an alert changes, ask again; an older answer never replaces a newer one.
  const seq = useRef(0);
  useEffect(() => {
    if (!recruiterId || !fb.loaded) { setEvals(null); return; }
    const mine = ++seq.current;
    if (!idsKey) { setEvals({ recruiterId, data: [] }); return; }
    const ac = new AbortController();
    fetch(`/api/alerts?recruiter=${encodeURIComponent(recruiterId)}`, { signal: ac.signal, cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<AlertsResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((j) => { if (mine === seq.current) setEvals({ recruiterId, data: j.alerts }); })
      .catch(() => {});
    return () => ac.abort();
  }, [recruiterId, fb.loaded, idsKey, ranking]);

  const evalOf = useMemo(() => {
    const m = new Map<number, AlertEvaluation>();
    if (evals && evals.recruiterId === recruiterId) for (const e of evals.data) if (alerts.some((a) => a.id === e.id)) m.set(e.id, e);
    return m;
  }, [evals, recruiterId, alerts]);
  const past = useMemo(() => mergePast([...evalOf.values()]), [evalOf]);
  const newIds = useMemo(() => new Set(seen ? past.filter((p) => !seen.has(p.roleId)).map((p) => p.roleId) : []), [past, seen]);
  const markSeen = useCallback(() => {
    if (!recruiterId || !seen) return;
    const next = new Set(seen);
    past.forEach((p) => next.add(p.roleId));
    if (next.size === seen.size) return;
    setSeen(next);
    try { localStorage.setItem(seenKey(recruiterId), JSON.stringify([...next])); } catch {}
  }, [recruiterId, seen, past]);

  // The draft, from the whole ranked list.
  const filtered = !!shown && (shown.choices !== null && Object.keys(shown.choices).length > 0);
  const sources = useMemo<AlertRole[]>(() => roles.map((r) => ({ roleId: r.roleId, score: r.score, postedAt: r.postedAt, passes: r.meetsPins === true })), [roles]);
  const suggested = useMemo(() => (asOf ? suggestedLevel(sources, asOf, filtered) : 0), [sources, asOf, filtered]);
  const hasSet = alerts.length > 0;
  const editing = mode?.kind === 'edit' ? mode : null;
  // A change of weight factors or weights, or the alert being gone, ends an edit.
  const editOk = !editing || (alerts.some((a) => a.id === editing.id) && sameSettings(live, editing.settings));
  useEffect(() => { if (!editOk) setMode(null); }, [editOk]);

  const draftOn = editOk && (!!mode || !hasSet);
  const draftLevel = !draftOn ? null : mode?.kind === 'edit' ? mode.level : mode?.level ?? suggested;
  const draftFired = useMemo(() => (draftLevel !== null && asOf ? alertsAt(sources, draftLevel, asOf, filtered) : []), [sources, draftLevel, asOf, filtered]);

  const onDraft = useCallback((score: number) => setMode((m) => (m?.kind === 'edit' ? { ...m, level: score } : { kind: 'new', level: score })), []);
  const onSuggested = useCallback(() => setMode((m) => (m?.kind === 'edit' ? { ...m, level: suggested } : { kind: 'new', level: null })), [suggested]);
  const onCancel = useCallback(() => setMode(null), []);
  const onSet = useCallback(async () => {
    if (draftLevel === null || !shown || saving) return;
    setSaving(true);
    const ev = await fb.send({ kind: 'alert', level: draftLevel, choices: shown.choices, weights: shown.weights, ...(editing ? { replaces: editing.id } : {}) });
    setSaving(false);
    if (ev) setMode(null);
  }, [draftLevel, shown, saving, fb, editing]);

  const drawn = useCallback((a: SetAlert) => !!shown && sameSettings(a.settings, shown), [shown]);
  const startNew = useCallback(() => setMode({ kind: 'new', level: null }), []);
  /** Starts an edit of an alert whose line is drawn; false when its settings are not the shown ones. */
  const startEdit = useCallback((id: number) => {
    const a = alerts.find((x) => x.id === id);
    if (!a || !drawn(a)) return false;
    setMode({ kind: 'edit', id, level: a.level, settings: a.settings });
    return true;
  }, [alerts, drawn]);
  const remove = useCallback((id: number) => fb.undo(id), [fb]);

  const level: LevelProps | null = useMemo(() => {
    if (!shown) return null;
    const lines = alerts.filter((a) => a.id !== editing?.id && drawn(a)).map((a) => {
      const ev = evalOf.get(a.id);
      return {
        id: a.id, no: a.no, score: a.level, name: `Alert ${a.no}`,
        aboveText: ev ? aboveWords(ev.above, ev.total, a.settings.choices ? ev.aboveMeeting : null, 'its') : null,
        rateText: ev ? `${ev.rate}.` : null,
      };
    });
    let draft: LevelProps['draft'] = null;
    if (draftLevel !== null) {
      const above = sources.filter((r) => r.score > draftLevel).length;
      const meeting = sources.filter((r) => r.score > draftLevel && r.passes).length;
      draft = {
        score: draftLevel, above, total: sources.length,
        aboveText: aboveWords(above, sources.length, filtered ? meeting : null),
        rateText: rateText(draftFired),
        editingNo: editing ? alerts.find((a) => a.id === editing.id)?.no ?? null : null,
        atSuggested: Math.abs(draftLevel - suggested) < 1e-9,
        canCancel: !!editing || (mode?.kind === 'new' && hasSet),
        ready: ready && !!asOf, saving,
        onDraft, onSet, onCancel, onSuggested,
      };
    }
    return { draft, lines, onNew: startNew, onEdit: () => {}, onRemove: remove };
  }, [shown, alerts, evalOf, editing, drawn, draftLevel, sources, filtered, draftFired, suggested, mode, hasSet, ready, asOf, saving, onDraft, onSet, onCancel, onSuggested, startNew, remove]);

  return { alerts, evalOf, past, newIds, markSeen, level, drawn, startNew, startEdit, remove, ready };
}
