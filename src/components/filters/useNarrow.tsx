'use client';
import { useCallback, useMemo, useState } from 'react';
import type { RankedRole } from '@/app/_data/types';
import { CHOICE_KEYS, passes, type Choices } from '@/matching/choices';
import { searchRoles, type SearchRole } from '@/components/search/match';
import NarrowNote from './NarrowNote';

/** True when the applied choices hide roles (any filter is on). */
export const hasFilters = (c: Choices | null | undefined): boolean => CHOICE_KEYS.some((k) => c?.only?.[k]);

/** The roles the applied filters leave in the list; the same array when no filter is on. */
export function filtered<T extends Pick<RankedRole, 'verdicts'>>(roles: T[], applied: Choices | null | undefined): T[] {
  return applied && hasFilters(applied) ? roles.filter((r) => passes(r.verdicts, applied)) : roles;
}

/**
 * The roles a search (`hit`, null = none) and the filters leave. `extra`: roles opened although a filter hides them; they are listed too,
 * but they do not match, so `opened` counts them apart and `matching` leaves them out.
 */
export function narrow<T extends Pick<RankedRole, 'roleId' | 'verdicts'>>(all: T[], hit: Set<string> | null, applied: Choices | null | undefined, extra: Set<string> | null) {
  const ids = new Set<string>();
  let opened = 0;
  for (const r of all) {
    if (hit && !hit.has(r.roleId)) continue;
    const ok = !applied || !hasFilters(applied) || passes(r.verdicts, applied);
    if (!ok && !extra?.has(r.roleId)) continue;
    ids.add(r.roleId);
    if (!ok) opened++;
  }
  return { ids, opened, matching: ids.size - opened };
}

/**
 * Search and filters as the one `show` prop of RecommendedTab. Filters are read from the choices the ranking APPLIED, not the draft.
 * `reveal(roleId)` makes a role visible before it is scrolled to: it clears a search that hides it, and a filter that hides it is waived
 * for that role until the filters or the search change.
 */
export function useNarrow({ all, applied, searchable, search, setSearch, onClearFilters }: {
  all: RankedRole[];
  applied: Choices | null | undefined;
  /** Every open role, for the search; null until loaded. */
  searchable: SearchRole[] | null;
  search: string;
  setSearch: (s: string) => void;
  onClearFilters: () => void;
}) {
  const filters = hasFilters(applied);
  const onlyKey = filters ? JSON.stringify(applied!.only) : '';
  const sKey = search.trim().toLowerCase();
  const key = onlyKey ? `${sKey}|${onlyKey}` : sKey;
  const matches = useMemo(() => (searchable ? searchRoles(searchable, search) : null), [searchable, search]);
  const [allow, setAllow] = useState<{ key: string; ids: Set<string> } | null>(null);
  const extra = allow && allow.key === key ? allow.ids : null;

  const show = useMemo(() => {
    if (all.length === 0 || (!matches && !filters)) return null;
    if (sKey && !matches) return null;
    const hit = matches ? new Set(matches.map((m) => m.roleId)) : null;
    const { ids, opened, matching } = narrow(all, hit, applied, extra);
    const worked = matches ? matches.filter((m) => m.worked) : [];
    return {
      ids, key, opened,
      note: <NarrowNote query={search} filters={filters} shown={matching} total={all.length} worked={worked} opened={opened} onClearSearch={() => setSearch('')} onClearFilters={onClearFilters} />,
    };
  }, [all, matches, filters, applied, extra, key, sKey, search, setSearch, onClearFilters]);

  const reveal = useCallback((roleId: string) => {
    const bySearch = !!matches && !matches.some((m) => m.roleId === roleId);
    const role = all.find((r) => r.roleId === roleId);
    const byFilter = filters && !!role && !passes(role.verdicts, applied!);
    if (bySearch) setSearch('');
    if (byFilter) {
      const k = `${bySearch ? '' : sKey}|${onlyKey}`;
      setAllow((a) => ({ key: k, ids: new Set([...(a?.key === k ? a.ids : []), roleId]) }));
    }
  }, [matches, all, filters, applied, sKey, onlyKey, setSearch]);

  return { show, reveal };
}
