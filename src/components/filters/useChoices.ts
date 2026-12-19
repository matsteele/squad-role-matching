'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHOICE_KEYS, fromPins, type Amount, type Choice, type ChoiceKey, type ChoiceSet, type Choices } from '@/matching/choices';
import type { FeedbackEvent, FeedbackInput } from '@/components/recommended/useFeedback';

/** prefer: weight factors (matching roles score higher). only: filters (other roles are hidden). */
export type ChoiceLayer = 'prefer' | 'only';

/** The latest `choices` row (null = none). Only when no `choices` row exists at all are the live `pin` rows read, as weight factors. */
export function storedChoices(events: FeedbackEvent[]): Choices {
  const rows = events.filter((e) => e.kind === 'choices');
  if (rows.length) return rows[rows.length - 1].choices ?? {};
  return fromPins(events.filter((e) => e.kind === 'pin' && e.pinGroup && e.pinValue).map((e) => ({ group: e.pinGroup as 'location' | 'setup' | 'function', value: e.pinValue as string })));
}

const inUse = (s: ChoiceSet | undefined) => CHOICE_KEYS.some((k) => s?.[k]);
/** `c` with one layer replaced; an empty layer is left out. */
function withLayer(c: Choices, layer: ChoiceLayer, set: ChoiceSet): Choices {
  const out: Choices = { ...c };
  if (inUse(set)) out[layer] = set; else delete out[layer];
  return out;
}

/**
 * The recruiter's choices, both layers. A change shows at once, is saved in order (one request at a time, so the latest is the one stored),
 * and calls `onSaved(layer)` after each save so the list is ranked again. A draft is dropped when a save fails or the recruiter changes.
 */
export function useChoices({ recruiterId, events, send, onSaved }: {
  recruiterId: string | null;
  events: FeedbackEvent[];
  send: (input: FeedbackInput) => Promise<FeedbackEvent | null>;
  onSaved: (layer: ChoiceLayer) => void;
}) {
  const stored = useMemo(() => storedChoices(events), [events]);
  // What the recruiter has chosen while saves are still running; undefined = follow the stored row.
  const [draft, setDraft] = useState<Choices | undefined>(undefined);
  const pending = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ send, onSaved, recruiterId });
  latest.current = { send, onSaved, recruiterId };
  const shown = draft === undefined ? stored : draft;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => { setDraft(undefined); pending.current = 0; }, [recruiterId]);

  const save = useCallback((next: Choices, layer: ChoiceLayer) => {
    const rid = latest.current.recruiterId;
    setDraft(next);
    shownRef.current = next;
    pending.current += 1;
    chain.current = chain.current.then(async () => {
      let ok = false;
      if (latest.current.recruiterId === rid) {
        const ev = await latest.current.send({ kind: 'choices', choices: inUse(next.prefer) || inUse(next.only) ? next : null });
        ok = !!ev;
        if (ev) latest.current.onSaved(layer);
      }
      pending.current -= 1;
      if (pending.current <= 0 || !ok) { if (latest.current.recruiterId === rid) setDraft(undefined); }
    });
  }, []);

  const setChoice = useCallback((layer: ChoiceLayer, key: ChoiceKey, choice: Choice | null) => {
    const set: ChoiceSet = { ...shownRef.current[layer] };
    if (choice) set[key] = choice; else delete set[key];
    save(withLayer(shownRef.current, layer, set), layer);
  }, [save]);
  /** Several considerations of one layer at once, one save. */
  const clearKeys = useCallback((layer: ChoiceLayer, keys: ChoiceKey[]) => {
    const set: ChoiceSet = { ...shownRef.current[layer] };
    for (const k of keys) delete set[k];
    save(withLayer(shownRef.current, layer, set), layer);
  }, [save]);
  /** How much a weight factor adds. */
  const onAmount = useCallback((key: ChoiceKey, amount: Amount) => {
    const c = shownRef.current.prefer?.[key];
    if (!c) return;
    const next: Choice = { ...c };
    delete next.amount;
    if (amount === 'lot') next.amount = amount;
    save(withLayer(shownRef.current, 'prefer', { ...shownRef.current.prefer, [key]: next }), 'prefer');
  }, [save]);
  const clear = useCallback((layer: ChoiceLayer) => save(withLayer(shownRef.current, layer, {}), layer), [save]);

  return { choices: shown, setChoice, onAmount, clear, clearKeys };
}
