'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedbackEvent } from '@/app/api/feedback/route';

export type { FeedbackEvent };

export interface FeedbackInput {
  kind: 'save' | 'good_match' | 'pass' | 'fact' | 'preferences';
  roleId?: string;
  position?: number;
  reason?: 'wrong_kind' | 'pay' | 'client' | 'crowded' | 'no_candidates';
  factGroup?: 'semantic' | 'skills' | 'company' | 'track_record' | 'preferences' | 'popularity' | 'comp' | 'saved';
  verdict?: 'right' | 'not_right';
}

async function post(body: unknown): Promise<{ id: number }> {
  const res = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    let msg = `Could not save (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

/**
 * Validation signals for one recruiter's recommendations.
 * - `events`: current signals from the server (undone ones removed), so a reload keeps them.
 * - `send`: records a signal; it joins `events` only after the server confirms, otherwise `error` is set.
 * - `undo`: reverses an earlier event by id.
 * - `shown` (impressions) is sent once per list: pass the list's roles and a stable `listKey` (e.g. the response's asOf + recruiter).
 */
export function useFeedback(
  recruiterId: string | null,
  list: { ranker: string; asOf: string; roles: { roleId: string; position: number }[] } | null,
) {
  const [events, setEvents] = useState<FeedbackEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const listId = useRef<{ recruiterId: string; key: string; id: string } | null>(null);
  const shownFor = useRef<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!recruiterId) { setEvents([]); return; }
    try {
      const res = await fetch(`/api/feedback?recruiter=${encodeURIComponent(recruiterId)}`, { signal });
      if (!res.ok) throw new Error(`Could not load your saved answers (${res.status})`);
      setEvents(((await res.json()) as { events: FeedbackEvent[] }).events);
      setError(null);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e instanceof Error ? e.message : 'Could not load');
    }
  }, [recruiterId]);

  useEffect(() => {
    const ac = new AbortController();
    setEvents([]);
    void load(ac.signal);
    return () => ac.abort();
  }, [load]);

  // One list id per recruiter + list contents; `shown` is sent at most once per list (a ref guard survives strict-mode double effects).
  const key = list ? `${recruiterId}|${list.ranker}|${list.asOf}|${list.roles.map((r) => r.roleId).join(',')}` : null;
  if (recruiterId && key && listId.current?.key !== key) listId.current = { recruiterId, key, id: crypto.randomUUID() };

  useEffect(() => {
    if (!recruiterId || !list || !key || shownFor.current === key) return;
    shownFor.current = key;
    const id = listId.current!.id;
    post({ kind: 'shown', recruiterId, listId: id, ranker: list.ranker, asOf: list.asOf, items: list.roles })
      .catch((e) => {
        shownFor.current = null;
        setError(e instanceof Error ? e.message : 'Could not record the list');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recruiterId, key]);

  const send = useCallback(async (input: FeedbackInput): Promise<FeedbackEvent | null> => {
    if (!recruiterId || !listId.current) return null;
    try {
      const { id } = await post({ ...input, recruiterId, listId: listId.current.id, ranker: list?.ranker, asOf: list?.asOf });
      const ev: FeedbackEvent = {
        id, at: new Date().toISOString(), listId: listId.current.id, roleId: input.roleId ?? null, kind: input.kind,
        position: input.position ?? null, reason: input.reason ?? null, factGroup: input.factGroup ?? null, verdict: input.verdict ?? null,
      };
      setEvents((es) => [...es, ev]);
      setError(null);
      return ev;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
      return null;
    }
  }, [recruiterId, list?.ranker, list?.asOf]);

  const undo = useCallback(async (eventId: number): Promise<boolean> => {
    if (!recruiterId || !listId.current) return false;
    try {
      await post({ kind: 'undo', recruiterId, listId: listId.current.id, undoes: eventId });
      setEvents((es) => es.filter((e) => e.id !== eventId));
      setError(null);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not undo');
      return false;
    }
  }, [recruiterId]);

  return { events, error, send, undo, reload: () => load() };
}
