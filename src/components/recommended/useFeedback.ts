'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedbackEvent } from '@/app/api/feedback/route';
import type { Choices } from '@/matching/choices';
import type { SignalWeights } from '@/matching/signalWeights';
import type { SortKey } from './sort';

export type { FeedbackEvent };

export interface FeedbackInput {
  kind: 'save' | 'good_match' | 'pass' | 'fact' | 'alert_level' | 'pin' | 'weights' | 'choices' | 'cart' | 'cart_order';
  roleId?: string;
  position?: number;
  reason?: 'wrong_kind' | 'pay' | 'client' | 'crowded' | 'no_candidates';
  factGroup?: 'semantic' | 'skills' | 'company' | 'track_record' | 'preferences' | 'popularity' | 'comp' | 'saved';
  verdict?: 'right' | 'not_right';
  /** alert_level only: a score, or null for the suggested level. */
  level?: number | null;
  /** cart_order only: the cart's roles in order. */
  roleIds?: string[];
  /** pin only. */
  pinGroup?: 'location' | 'setup' | 'function';
  pinValue?: string;
  /** weights only: step per signal group; null = the model's own weights. */
  weights?: SignalWeights | null;
  /** choices only: what is preferred or only shown; null = none. */
  choices?: Choices | null;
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

/** The stored alert level from the latest alert_level event: a score, null (use the suggested level), or undefined (none stored). */
export const alertLevel = (events: FeedbackEvent[]): number | null | undefined => events.filter((e) => e.kind === 'alert_level').at(-1)?.level;

/**
 * A bookmark is a `save` or a `good_match` row that is not undone (events already leave undone rows out). New presses store `save`;
 * `good_match` rows from before the single Bookmark control count the same. A role with both counts once.
 */
export const isBookmark = (e: FeedbackEvent) => (e.kind === 'save' || e.kind === 'good_match') && !!e.roleId;
export const bookmarkRows = (events: FeedbackEvent[], roleId: string) => events.filter((e) => isBookmark(e) && e.roleId === roleId);
/** Bookmarked role ids, each once, in the order they were first bookmarked. */
export const bookmarkedIds = (events: FeedbackEvent[]): string[] => [...new Set(events.filter(isBookmark).map((e) => e.roleId as string))];
export const sameIds = (a: Iterable<string>, b: Iterable<string>) => {
  const x = new Set(a);
  const y = new Set(b);
  return x.size === y.size && [...x].every((id) => y.has(id));
};
type Writer = { events: FeedbackEvent[]; send: (i: FeedbackInput) => Promise<FeedbackEvent | null>; undo: (id: number) => Promise<boolean> };
/** Bookmark a role, or remove the bookmark: every live row for it is undone, whichever kind it is. Returns true when it is now bookmarked. */
export async function toggleBookmark(fb: Writer, roleId: string, position?: number): Promise<boolean> {
  const rows = bookmarkRows(fb.events, roleId);
  if (!rows.length) return !!(await fb.send({ kind: 'save', roleId, position }));
  for (const r of rows) await fb.undo(r.id);
  return false;
}

/**
 * Validation signals for one recruiter's recommendations.
 * - `events`: current signals from the server (undone ones removed), so a reload keeps them.
 * - `send`: records a signal; it joins `events` only after the server confirms, otherwise `error` is set.
 * - `undo`: reverses an earlier event by id.
 * - `markShown`: records roles the recruiter has seen on screen, at most once per role per list and sort. `position` is the place in that sort. Call it when a card comes into view,
 *   not when the list loads, so "not interested" and "never saw it" stay apart.
 */
export function useFeedback(
  recruiterId: string | null,
  list: { ranker: string; asOf: string; roles: { roleId: string; position: number }[] } | null,
) {
  const [events, setEvents] = useState<FeedbackEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** Recruiter whose stored answers have arrived (or failed to). */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const listId = useRef<{ recruiterId: string; key: string; id: string } | null>(null);
  const seen = useRef<{ listId: string; roles: Set<string> }>({ listId: '', roles: new Set() });

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!recruiterId) { setEvents([]); return; }
    try {
      const res = await fetch(`/api/feedback?recruiter=${encodeURIComponent(recruiterId)}`, { signal });
      if (!res.ok) throw new Error(`Could not load your saved answers (${res.status})`);
      setEvents(((await res.json()) as { events: FeedbackEvent[] }).events);
      setError(null);
      setLoadedFor(recruiterId);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'Could not load');
      setLoadedFor(recruiterId);
    }
  }, [recruiterId]);

  useEffect(() => {
    const ac = new AbortController();
    setEvents([]);
    void load(ac.signal);
    return () => ac.abort();
  }, [load]);

  // One list id per recruiter + list contents.
  const key = list ? `${recruiterId}|${list.ranker}|${list.asOf}|${list.roles.map((r) => r.roleId).join(',')}` : null;
  if (recruiterId && key && listId.current?.key !== key) listId.current = { recruiterId, key, id: crypto.randomUUID() };
  // What this render's `send` writes to, and who is on screen when its answer arrives: a save that ends after a switch must not show on the next recruiter.
  const ownList = listId.current;
  const onScreen = useRef(recruiterId);
  onScreen.current = recruiterId;

  const ranker = list?.ranker;
  const asOf = list?.asOf;
  const markShown = useCallback((items: { roleId: string; position: number }[], sort: SortKey) => {
    const id = listId.current?.id;
    if (!recruiterId || !id) return;
    if (seen.current.listId !== id) seen.current = { listId: id, roles: new Set() };
    const roles = seen.current.roles;
    const fresh = items.filter((i) => !roles.has(`${sort}:${i.roleId}`));
    if (fresh.length === 0) return;
    fresh.forEach((i) => roles.add(`${sort}:${i.roleId}`));
    post({ kind: 'shown', recruiterId, listId: id, ranker, asOf, sort, items: fresh }).catch((e) => {
      fresh.forEach((i) => roles.delete(`${sort}:${i.roleId}`));
      setError(e instanceof Error ? e.message : 'Could not record the list');
    });
    // `key` is here so a re-ranked list is logged afresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recruiterId, ranker, asOf, key]);

  const send = useCallback(async (input: FeedbackInput): Promise<FeedbackEvent | null> => {
    if (!recruiterId || !ownList) return null;
    try {
      const { id } = await post({ ...input, recruiterId, listId: ownList.id, ranker: list?.ranker, asOf: list?.asOf });
      const ev: FeedbackEvent = {
        id, at: new Date().toISOString(), listId: ownList.id, roleId: input.roleId ?? null, kind: input.kind,
        position: input.position ?? null, reason: input.reason ?? null, factGroup: input.factGroup ?? null, verdict: input.verdict ?? null, level: input.level ?? null, roleIds: input.roleIds ?? null,
        ...(input.kind === 'weights' ? { weights: input.weights ?? null } : {}),
        ...(input.kind === 'choices' ? { choices: input.choices ?? null } : {}),
        ...(input.kind === 'pin' ? { pinGroup: input.pinGroup ?? null, pinValue: input.pinValue ?? null } : {}),
      };
      if (onScreen.current === recruiterId) {
        setEvents((es) => (es.some((e) => e.id === id) ? es : [...es, ev]));
        setError(null);
      }
      return ev;
    } catch (e) {
      if (onScreen.current === recruiterId) setError(e instanceof Error ? e.message : 'Could not save');
      return null;
    }
  }, [recruiterId, ownList, list?.ranker, list?.asOf]);

  const undo = useCallback(async (eventId: number): Promise<boolean> => {
    if (!recruiterId || !listId.current) return false;
    try {
      await post({ kind: 'undo', recruiterId, listId: listId.current.id, undoes: eventId });
      setEvents((es) => es.filter((e) => e.id !== eventId));
      setError(null);
      return true;
    } catch (e) {
      if (onScreen.current === recruiterId) setError(e instanceof Error ? e.message : 'Could not undo');
      return false;
    }
  }, [recruiterId]);

  return { events, loaded: !!recruiterId && loadedFor === recruiterId, error, send, undo, markShown, reload: () => load() };
}
