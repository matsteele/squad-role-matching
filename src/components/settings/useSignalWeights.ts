'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isDefault, type SignalWeights, type WeightGroup, type WeightStep } from '@/matching/signalWeights';
import type { FeedbackEvent, FeedbackInput } from '@/components/recommended/useFeedback';

/** The latest stored weights row, or null (the model's own weights). */
export const storedWeights = (events: FeedbackEvent[]): SignalWeights | null => events.filter((e) => e.kind === 'weights').at(-1)?.weights ?? null;

/**
 * The recruiter's signal weights. A change shows at once, is saved in order (one request at a time, so the latest choice is the one stored),
 * and calls `onSaved` after each save so the list is ranked again. A newer rank request replaces an older one on the page.
 */
export function useSignalWeights({ recruiterId, events, send, onSaved }: {
  recruiterId: string | null;
  events: FeedbackEvent[];
  send: (input: FeedbackInput) => Promise<FeedbackEvent | null>;
  onSaved: () => void;
}) {
  const stored = useMemo(() => storedWeights(events), [events]);
  // What the recruiter has chosen while saves are still running; undefined = follow the stored row.
  const [draft, setDraft] = useState<SignalWeights | null | undefined>(undefined);
  // Saves still running for the recruiter on screen; a switch starts a new count, and older saves keep their own.
  const pending = useRef({ n: 0 });
  const chain = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ send, onSaved, recruiterId });
  latest.current = { send, onSaved, recruiterId };
  const shown = draft === undefined ? stored : draft;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => { setDraft(undefined); pending.current = { n: 0 }; }, [recruiterId]);

  const save = useCallback((next: SignalWeights | null) => {
    // Taken now, so a choice still waiting when the recruiter changes is stored for the one who made it.
    const { recruiterId: rid, send: sendNow } = latest.current;
    const mine = pending.current;
    setDraft(next);
    shownRef.current = next;
    mine.n += 1;
    chain.current = chain.current.then(async () => {
      const ev = await sendNow({ kind: 'weights', weights: next });
      mine.n -= 1;
      if (latest.current.recruiterId !== rid) return;
      if (ev) latest.current.onSaved();
      if (mine === pending.current && (mine.n <= 0 || !ev)) setDraft(undefined);
    });
  }, []);

  const setStep = useCallback((group: WeightGroup, step: WeightStep) => {
    const next = { ...(shownRef.current ?? {}), [group]: step };
    if (step === 'normal') delete next[group];
    save(isDefault(next) ? null : next);
  }, [save]);
  const reset = useCallback(() => save(null), [save]);

  return { weights: shown ?? {}, changed: !isDefault(shown), setStep, reset };
}
