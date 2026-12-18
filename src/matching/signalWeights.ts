// Signal weights: a recruiter's own multiplier on each group's contribution to a role's score.
// Framework-free and database-free: callers pass the weights in (RankContext.signalWeights); nothing here reads feedback.
// The stored model weights, training and the eval never see these.

export type WeightGroup = 'semantic' | 'skills' | 'track_record' | 'preferences' | 'company' | 'popularity';
export type WeightStep = 'off' | 'less' | 'normal' | 'more' | 'favor' | 'reverse';
/** A group left out is on normal. */
export type SignalWeights = Partial<Record<WeightGroup, WeightStep>>;

export const WEIGHT_GROUPS: WeightGroup[] = ['semantic', 'skills', 'track_record', 'preferences', 'company', 'popularity'];

/** Steps offered per group. Company has no "more": in the served model a known company counts slightly against a role, so its choices are off, normal, favor. */
export const STEPS: Record<WeightGroup, WeightStep[]> = {
  semantic: ['off', 'less', 'normal', 'more'],
  skills: ['off', 'less', 'normal', 'more'],
  track_record: ['off', 'less', 'normal', 'more'],
  preferences: ['off', 'less', 'normal', 'more'],
  company: ['off', 'normal', 'favor'],
  popularity: ['off', 'less', 'normal', 'more', 'reverse'],
};

/** What a step multiplies the group's contribution by. */
export const FACTOR: Record<WeightStep, number> = { off: 0, less: 0.5, normal: 1, more: 2, favor: -1, reverse: -1 };

/** Validate input of unknown shape. null = invalid (not an object, unknown group, or a step not allowed for that group). */
export function parseWeights(v: unknown): SignalWeights | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out: SignalWeights = {};
  for (const [g, s] of Object.entries(v as Record<string, unknown>)) {
    if (!(WEIGHT_GROUPS as string[]).includes(g)) return null;
    if (typeof s !== 'string' || !(STEPS[g as WeightGroup] as string[]).includes(s)) return null;
    out[g as WeightGroup] = s as WeightStep;
  }
  return out;
}

/** True when nothing differs from the model's own weights. */
export function isDefault(w: SignalWeights | null | undefined): boolean {
  return !w || WEIGHT_GROUPS.every((g) => (w[g] ?? 'normal') === 'normal');
}

/** Anything with per-group contributions, e.g. a ranked role from /api/rank. */
export interface WithContributions { signals?: Partial<Record<WeightGroup, { contribution: number }>> }

const FIT_GROUPS: WeightGroup[] = ['semantic', 'skills', 'track_record', 'preferences', 'company'];

/**
 * What a recruiter can still choose, decided from the data. `applied` are the weights the roles were ranked with: contributions already include them,
 * so a group that is Off there is always 0 and says nothing about whether it has anything to weigh.
 * A group has nothing to weigh when its contribution is the same for every role while its applied step is not Off.
 * When no fit group has anything to weigh (or all are Off), only popularity orders the list, so it cannot be turned Off.
 */
export function weighable(roles: WithContributions[], applied: SignalWeights | null | undefined): { idle: Set<WeightGroup>; popularityLocked: boolean; fitIdle: boolean } {
  const idle = new Set<WeightGroup>();
  if (roles.length < 2) return { idle, popularityLocked: false, fitIdle: false };
  const stepOf = (g: WeightGroup) => applied?.[g] ?? 'normal';
  for (const g of WEIGHT_GROUPS) {
    if (stepOf(g) === 'off') continue;
    const first = roles[0].signals?.[g]?.contribution ?? 0;
    if (roles.every((r) => Math.abs((r.signals?.[g]?.contribution ?? 0) - first) < 1e-9)) idle.add(g);
  }
  const fitless = FIT_GROUPS.every((g) => idle.has(g) || stepOf(g) === 'off');
  return { idle, popularityLocked: fitless && stepOf('popularity') !== 'off', fitIdle: FIT_GROUPS.every((g) => idle.has(g)) };
}
