// The verdict of one role on each consideration in use. Imports pins.ts, so server code and the eval use it; client code imports choices.ts.
import type { Choices, Verdicts } from './choices';
import { resolvePin } from './pins';
import type { FunctionRule } from './baselines/prefsMap';
import type { RoleInfo } from './features/roles';

const DAY = 86_400_000;

export interface ChoiceFacts {
  info: RoleInfo;
  /** Skill names the role lists. */
  skills: string[];
  /** Role.maxCompensation as a number, or null when none is listed. */
  pay: number | null;
  /** Role.comp names equity or tokens. null: no pay text at all. */
  equity: boolean | null;
  /** Role.createdAt, ISO in UTC. */
  addedAt: string;
}

export function verdictsFor(f: ChoiceFacts, c: Choices, asOf: Date, statedFunctions: FunctionRule[] = []): Verdicts {
  const out: Verdicts = {};
  for (const k of ['location', 'setup', 'function'] as const) {
    const vs = c[k]?.values;
    if (!vs?.length) continue;
    const t = vs.map((value) => resolvePin({ group: k, value }, statedFunctions)?.test(f.info) ?? 'missed');
    out[k] = t.includes('met') ? 'match' : t.includes('unknown') ? 'unknown' : 'miss';
  }
  if (c.skills?.values?.length) {
    const have = new Set(f.skills.map((s) => s.toLowerCase()));
    out.skills = !have.size ? 'unknown' : c.skills.values.some((s) => have.has(s.toLowerCase())) ? 'match' : 'miss';
  }
  if (c.pay) out.pay = f.pay === null ? 'unknown' : f.pay >= (c.pay.min ?? 0) ? 'match' : 'miss';
  if (c.equity) out.equity = f.equity === null ? 'unknown' : f.equity ? 'match' : 'miss';
  if (c.newer) out.newer = Date.parse(f.addedAt) >= asOf.getTime() - (c.newer.days ?? 30) * DAY ? 'match' : 'miss';
  return out;
}
