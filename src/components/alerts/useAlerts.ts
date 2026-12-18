'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RankedRole } from '@/app/_data/types';
import { aboveCount, alertsAt, rateText, suggestedLevel } from '@/matching/alerts';
import { alertLevel, type useFeedback } from '../recommended/useFeedback';

/** A ranked role with the fields alerts read; `meetsPins` arrives with the pins branch. */
export type AlertSource = RankedRole & { meetsPins?: boolean };

const seenKey = (recruiterId: string) => `squad-alerts-seen:${recruiterId}`;

/**
 * Alerts for one recruiter, from the whole ranked list. Nothing is sent: this replays which roles would have raised an alert.
 * - `level`: the draft while dragging, else the stored level, else the suggested one.
 * - `commit(level)` stores a level; `reset()` stores null (back to the suggested level).
 * - `newIds`: alerts the recruiter has not opened the window on yet (kept in this browser only).
 */
export function useAlerts({
  recruiterId, roles, asOf, fb, pinned = false,
}: {
  recruiterId: string | null;
  roles: AlertSource[];
  asOf: string | null;
  fb: Pick<ReturnType<typeof useFeedback>, 'events' | 'send'>;
  pinned?: boolean;
}) {
  const [draft, setDraft] = useState<number | null>(null);
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const stored = alertLevel(fb.events);

  // Read what was seen after mount (localStorage is not on the server).
  useEffect(() => {
    setDraft(null);
    setSeen(null);
    if (!recruiterId) return;
    let ids: string[] = [];
    try { ids = JSON.parse(localStorage.getItem(seenKey(recruiterId)) ?? '[]'); } catch {}
    setSeen(new Set(Array.isArray(ids) ? ids : []));
  }, [recruiterId]);

  const suggested = useMemo(() => (asOf ? suggestedLevel(roles, asOf, pinned) : 0), [roles, asOf, pinned]);
  const isSuggested = draft === null && typeof stored !== 'number';
  const level = draft ?? (typeof stored === 'number' ? stored : suggested);
  const alerts = useMemo(() => (asOf ? alertsAt(roles, level, asOf, pinned) : []), [roles, level, asOf, pinned]);
  const above = useMemo(() => aboveCount(roles, level), [roles, level]);
  const rate = rateText(alerts);
  const newIds = useMemo(() => new Set(seen ? alerts.filter((a) => !seen.has(a.roleId)).map((a) => a.roleId) : []), [alerts, seen]);

  const commit = useCallback(async (l: number) => {
    const ev = await fb.send({ kind: 'alert_level', level: l });
    if (ev) setDraft(null);
  }, [fb]);
  const reset = useCallback(async () => {
    const ev = await fb.send({ kind: 'alert_level', level: null });
    if (ev) setDraft(null);
  }, [fb]);

  const markSeen = useCallback(() => {
    if (!recruiterId || !seen) return;
    const next = new Set(seen);
    alerts.forEach((a) => next.add(a.roleId));
    if (next.size === seen.size) return;
    setSeen(next);
    try { localStorage.setItem(seenKey(recruiterId), JSON.stringify([...next])); } catch {}
  }, [recruiterId, seen, alerts]);

  return { level, isSuggested, above, total: roles.length, alerts, rate, newIds, setDraft, commit, reset, markSeen };
}
