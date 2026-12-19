import type { PairHistory } from '../eval/history';
import { loadHistoryBefore } from '../eval/history';
import { loadRoleVectors } from '../embeddings/store';
import type { RecruiterId, RoleId } from '../types';

export const GRADE_WEIGHT = { strong: 2, weak: 1 } as const;

/** Default weight: grade only. The hybrid can pass its own. */
export const defaultWeightOf = (p: PairHistory): number => (p.strong ? GRADE_WEIGHT.strong : GRADE_WEIGHT.weak);

export interface PastRole {
  roleId: RoleId;
  firstAt: Date;
  grade: 'strong' | 'weak';
  saved: boolean;
  submitted: number;
  weight: number;
}

export interface SimilarRole {
  roleId: RoleId;
  similarity: number;
  grade: 'strong' | 'weak';
  saved: boolean;
}

export interface SemanticFeatures {
  /** cos(role, recruiter vector); null when no usable past roles or the candidate has no vector. */
  centroidSim: number | null;
  /** max cos to any past role. */
  nearestSim: number | null;
  nearestRoleId: RoleId | null;
  /** Past roles that have a vector. */
  nPastRoles: number;
}

export interface SemanticIndex {
  readonly asOf: Date;
  roleVector(roleId: RoleId): Float32Array | undefined;
  pastRoles(recruiterId: RecruiterId): PastRole[];
  recruiterVector(recruiterId: RecruiterId): Float32Array | null;
  features(recruiterId: RecruiterId, roleId: RoleId): SemanticFeatures;
  similarPastRoles(recruiterId: RecruiterId, roleId: RoleId, k?: number): SimilarRole[];
  /** The vectors the index scores with (already centred when it was built with center). */
  readonly vectors?: ReadonlyMap<RoleId, Float32Array>;
}

export interface SemanticOpts {
  weightOf?: (p: PairHistory) => number;
  /** Subtract the mean role vector and renormalize before scoring (default false here, true in loadSemanticIndex).
   *  All role embeddings share a large common component; without centering, a broad recruiter's centroid sits near
   *  the corpus mean and rewards generic roles (semantic fell below random on the 245-role holdout). */
  center?: boolean;
}

const EPS = 1e-9;

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return Number.isFinite(s) ? s : 0;
}

interface Profile {
  all: PastRole[];
  withVec: PastRole[];
  sum: Float64Array | null; // weighted sum of unit vectors
  total: number;
  vec: Float32Array | null | undefined; // memoized normalize(sum); undefined = not computed
}

/** Pure builder: no I/O. `history` must already be strictly before asOf (loadHistoryBefore guarantees it). */
const centeredCache = new WeakMap<Map<RoleId, Float32Array>, Map<RoleId, Float32Array>>();

/** Mean-center and renormalize role vectors. Cached per input map, so one pass per process. */
export function centerVectors(vectors: Map<RoleId, Float32Array>): Map<RoleId, Float32Array> {
  const hit = centeredCache.get(vectors);
  if (hit) return hit;
  const first = vectors.values().next().value;
  if (!first) return vectors;
  const dim = first.length;
  const mu = new Float64Array(dim);
  for (const v of vectors.values()) for (let i = 0; i < dim; i++) mu[i] += v[i] / vectors.size;
  const out = new Map<RoleId, Float32Array>();
  for (const [id, v] of vectors) {
    const c = new Float32Array(dim);
    let n = 0;
    for (let i = 0; i < dim; i++) {
      c[i] = v[i] - mu[i];
      n += c[i] * c[i];
    }
    n = Math.sqrt(n) || 1;
    for (let i = 0; i < dim; i++) c[i] /= n;
    out.set(id, c);
  }
  centeredCache.set(vectors, out);
  return out;
}

export function buildSemanticIndex(
  asOf: Date,
  history: PairHistory[],
  vectors: Map<RoleId, Float32Array>,
  opts: SemanticOpts = {},
): SemanticIndex {
  const weightOf = opts.weightOf ?? defaultWeightOf;
  if (opts.center) vectors = centerVectors(vectors);
  const byRec = new Map<RecruiterId, PastRole[]>();
  for (const h of history) {
    const role: PastRole = {
      roleId: h.roleId,
      firstAt: h.firstAt,
      grade: h.strong ? 'strong' : 'weak',
      saved: h.saved,
      submitted: h.submitted,
      weight: weightOf(h),
    };
    let list = byRec.get(h.recruiterId);
    if (!list) byRec.set(h.recruiterId, (list = []));
    list.push(role);
  }

  const profiles = new Map<RecruiterId, Profile>();
  const profileOf = (rec: RecruiterId): Profile => {
    let p = profiles.get(rec);
    if (p) return p;
    const all = byRec.get(rec) ?? [];
    const withVec = all.filter((r) => vectors.has(r.roleId));
    let sum: Float64Array | null = null;
    let total = 0;
    for (const r of withVec) {
      const v = vectors.get(r.roleId)!;
      if (!sum) sum = new Float64Array(v.length);
      for (let i = 0; i < v.length; i++) sum[i] += r.weight * v[i];
      total += r.weight;
    }
    p = { all, withVec, sum, total, vec: undefined };
    profiles.set(rec, p);
    return p;
  };

  const normalized = (s: Float64Array): Float32Array | null => {
    let n = 0;
    for (let i = 0; i < s.length; i++) n += s[i] * s[i];
    n = Math.sqrt(n);
    if (!(n > EPS)) return null;
    const out = new Float32Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s[i] / n;
    return out;
  };

  const centroidExcluding = (p: Profile, roleId: RoleId): Float32Array | null => {
    if (!p.sum) return null;
    const self = p.withVec.find((r) => r.roleId === roleId);
    if (!self) {
      if (p.vec === undefined) p.vec = normalized(p.sum);
      return p.vec;
    }
    if (p.withVec.length <= 1) return null;
    const v = vectors.get(roleId)!;
    const s = Float64Array.from(p.sum);
    for (let i = 0; i < s.length; i++) s[i] -= self.weight * v[i];
    return normalized(s);
  };

  const ranked = (p: Profile, roleId: RoleId): SimilarRole[] => {
    const v = vectors.get(roleId);
    if (!v) return [];
    return p.withVec
      .filter((r) => r.roleId !== roleId)
      .map((r) => ({ roleId: r.roleId, similarity: dot(v, vectors.get(r.roleId)!), grade: r.grade, saved: r.saved }))
      .sort((a, b) => b.similarity - a.similarity);
  };

  return {
    asOf,
    vectors,
    roleVector: (id) => vectors.get(id),
    pastRoles: (rec) => profileOf(rec).all,
    recruiterVector(rec) {
      const p = profileOf(rec);
      if (!p.sum) return null;
      if (p.vec === undefined) p.vec = normalized(p.sum);
      return p.vec;
    },
    features(rec, roleId) {
      const p = profileOf(rec);
      const v = vectors.get(roleId);
      const n = p.withVec.length;
      if (!v || n === 0) return { centroidSim: null, nearestSim: null, nearestRoleId: null, nPastRoles: n };
      const c = centroidExcluding(p, roleId);
      const top = ranked(p, roleId)[0];
      return {
        centroidSim: c ? dot(v, c) : null,
        nearestSim: top ? top.similarity : null,
        nearestRoleId: top ? top.roleId : null,
        nPastRoles: n,
      };
    },
    similarPastRoles: (rec, roleId, k = 3) => ranked(profileOf(rec), roleId).slice(0, k),
  };
}

const MEMO_CAP = 4;
const memo = new Map<number, Promise<SemanticIndex>>();

export function loadSemanticIndex(
  asOf: Date,
  opts: SemanticOpts & { history?: PairHistory[]; vectors?: Map<RoleId, Float32Array> } = {},
): Promise<SemanticIndex> {
  const injected = !!(opts.history || opts.vectors || opts.weightOf);
  const key = asOf.getTime();
  if (!injected) {
    const hit = memo.get(key);
    if (hit) return hit;
  }
  const p = (async () => {
    const [history, vectors] = await Promise.all([
      opts.history ?? loadHistoryBefore(asOf),
      opts.vectors ?? loadRoleVectors(),
    ]);
    return buildSemanticIndex(asOf, history, vectors, { weightOf: opts.weightOf, center: opts.center ?? true });
  })();
  if (!injected) {
    memo.set(key, p);
    while (memo.size > MEMO_CAP) memo.delete(memo.keys().next().value as number);
    p.catch(() => {
      if (memo.get(key) === p) memo.delete(key);
    });
  }
  return p;
}
