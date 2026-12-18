// Signal weights: a recruiter's own multiplier on each group's contribution to a role's score.
// Framework-free and database-free: callers pass the weights in (RankContext.signalWeights); nothing here reads feedback.
// The stored model weights, training and the eval never see these.

export type WeightGroup = 'semantic' | 'skills' | 'track_record' | 'preferences' | 'company' | 'popularity';
export type WeightStep = 'off' | 'less' | 'normal' | 'more' | 'favor';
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
  popularity: ['off', 'less', 'normal', 'more'],
};

/** What a step multiplies the group's contribution by. */
export const FACTOR: Record<WeightStep, number> = { off: 0, less: 0.5, normal: 1, more: 2, favor: -1 };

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
