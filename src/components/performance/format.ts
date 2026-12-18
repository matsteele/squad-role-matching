import type { EvalReport } from '@/matching/eval/report';

export type Report = EvalReport;
export type Difference = EvalReport['differences'][number];
export type Verdict = 'ahead' | 'behind' | 'chance';

export const COLORS = {
  hybrid: '#6B3BF5',
  other: '#8A93A3',
  ink: '#161A22',
  muted: '#4E5665',
  grid: '#DFE3E9',
};

const MINUS = '\u2212';

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export function pts(x: number, decimals = 1): string {
  const v = Math.round(x * 100 * 10 ** decimals) / 10 ** decimals;
  const body = Math.abs(v).toFixed(decimals);
  if (v === 0) return body;
  return `${v < 0 ? MINUS : '+'}${body}`;
}

export const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const lastDay = (end: string) => new Date(Date.parse(end) - 86400000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

const RANKER_NAME: Record<string, string> = {
  hybrid: 'Hybrid',
  popularity: 'Most popular',
  semantic: 'Semantic only',
  'control-jd-length': 'Longest description first (control)',
  random: 'Random',
};
export const rankerName = (n: string) => RANKER_NAME[n] ?? n;

const GROUP_NAME: Record<string, string> = {
  preferences: 'Stated preferences',
  semantic: 'Similarity to past roles',
  popularity: 'Role popularity',
  company: 'Worked with the company before',
  skills: 'Skill overlap',
  track_record: 'Track record on similar roles',
  saved: 'Saved the role before',
};
export const groupName = (g: string) => GROUP_NAME[g] ?? g;

export function verdict(d: { low: number; high: number }): Verdict {
  if (d.low > 0) return 'ahead';
  if (d.high < 0) return 'behind';
  return 'chance';
}

export const verdictWord = (v: Verdict) =>
  v === 'ahead' ? 'hybrid ahead' : v === 'behind' ? 'hybrid behind' : 'too close to call';

export const LABEL: Record<'strong' | 'any', string> = { strong: 'strong picks', any: 'any pick' };

export const cell = (i: { mean: number; low: number; high: number }) =>
  `${pct(i.mean)} (${pct(i.low)} to ${pct(i.high)})`;
export const diffCell = (i: { mean: number; low: number; high: number }) =>
  `${pts(i.mean)} (${pts(i.low)} to ${pts(i.high)})`;

export const NUM = { fontVariantNumeric: 'tabular-nums' } as const;
