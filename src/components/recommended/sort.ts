import type { RankedRole } from '@/app/_data/types';
import { payOf } from '@/matching/pay';
import { exampleCompanySize } from '@/app/_data/example-company-size';

export const SORT_KEYS = ['recommended', 'newest', 'pay', 'recruiters', 'company_size'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** Name of the default order: by what other recruiters picked, or by the model once the recruiter has a history. */
export const recommendedLabel = (popular: boolean) => (popular ? 'Popular with other recruiters' : 'Recommended for you');

export const SORT_LABEL: Record<Exclude<SortKey, 'recommended'>, string> = {
  newest: 'Newest',
  pay: 'Highest pay',
  recruiters: 'Fewest recruiters on it',
  company_size: 'Company size*',
};

/** Shown under the sort control and read by the sort button while Company size is on. */
export const EXAMPLE_SIZE_NOTE = "*Example numbers, not real company sizes. Squad's data does not include size yet; it is something the model could account for.";

/** Invented example head count, or null when none; see example-company-size.ts. */
export const sizeFor = (role: RankedRole): number | null => exampleCompanySize(role.companyId);

/** Other recruiters on the role in the popularity window; the same number the card shows. */
export const recruitersOn = (role: RankedRole): number => Number(role.signals?.popularity?.evidence?.recent ?? 0);

/** Top pay in USD, or null when not listed or not known; the same rule the pay filter uses. */
export const payFor = (role: RankedRole): number | null => payOf(role.compText, role.maxComp);

const time = (s: string) => { const t = Date.parse(s); return Number.isNaN(t) ? 0 : t; };

/** The roles in the chosen order. 'recommended' returns the same array; others return a new one. Ties keep the recommended order. */
export function sortRoles(roles: RankedRole[], key: SortKey): RankedRole[] {
  if (key === 'recommended') return roles;
  const by: Record<Exclude<SortKey, 'recommended'>, (a: RankedRole, b: RankedRole) => number> = {
    newest: (a, b) => time(b.postedAt) - time(a.postedAt),
    pay: (a, b) => {
      const x = payFor(a), y = payFor(b);
      return x === null ? (y === null ? 0 : 1) : y === null ? -1 : y - x;
    },
    recruiters: (a, b) => recruitersOn(a) - recruitersOn(b),
    company_size: (a, b) => {
      const x = sizeFor(a), y = sizeFor(b);
      return x === null ? (y === null ? 0 : 1) : y === null ? -1 : y - x;
    },
  };
  const cmp = by[key];
  return [...roles].sort((a, b) => cmp(a, b) || a.rank - b.rank);
}

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 112th. */
export function ordinal(n: number): string {
  const r100 = n % 100;
  if (r100 >= 11 && r100 <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}
