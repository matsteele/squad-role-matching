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
  const pending = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ send, onSaved, recruiterId });
  latest.current = { send, onSaved, recruiterId };
  const shown = draft === undefined ? stored : draft;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => { setDraft(undefined); pending.current = 0; }, [recruiterId]);

  const save = useCallback((next: SignalWeights | null) => {
    const rid = latest.current.recruiterId;
    setDraft(next);
    shownRef.current = next;
    pending.current += 1;
    chain.current = chain.current.then(async () => {
      let ok = false;
      if (latest.current.recruiterId === rid) {
        const ev = await latest.current.send({ kind: 'weights', weights: next });
        ok = !!ev;
        if (ev) latest.current.onSaved();
      }
      pending.current -= 1;
      if (pending.current <= 0 || !ok) { if (latest.current.recruiterId === rid) setDraft(undefined); }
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
