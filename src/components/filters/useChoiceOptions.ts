'use client';
import { useEffect, useState } from 'react';
import type { ChoiceOptionsResponse } from '@/app/_data/types';

/** The values a recruiter can choose, with counts. Null until loaded (and for another recruiter's answer). */
export function useChoiceOptions(recruiterId: string | null): ChoiceOptionsResponse | null {
  const [loaded, setLoaded] = useState<ChoiceOptionsResponse | null>(null);
  useEffect(() => {
    if (!recruiterId) { setLoaded(null); return; }
    const ac = new AbortController();
    setLoaded(null);
    fetch(`/api/choices/options?recruiter=${encodeURIComponent(recruiterId)}`, { signal: ac.signal })
      .then((r) => (r.ok ? (r.json() as Promise<ChoiceOptionsResponse>) : null))
      .then((d) => { if (d) setLoaded(d); })
      .catch(() => {});
    return () => ac.abort();
  }, [recruiterId]);
  return loaded && loaded.recruiterId === recruiterId ? loaded : null;
}
