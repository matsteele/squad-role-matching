import { FEATURES, type FeatureContext, type FeatureName, type GroupEvidence, type PairFeatures } from './types';
import type { HistoryData, Outcome } from './history';
import { POP_WINDOW_DAYS } from './history';
import { functionMatches, locationMatch, type RoleData, type RoleInfo } from './roles';
import type { RoleSimilarity } from './vectors';

const A_ROLE = 5; // smoothing of the nearest-role rate toward the recruiter's rate
const A_REC = 20; // smoothing of the recruiter's rate toward the global rate
const K_NEAREST = 5;
const COMP_CENTRE = Math.log(150000);

interface Past {
  idx: number;
  w: number;
  roleId: string;
}

interface Profile {
  past: Past[];
  wSelf: Map<number, number>;
  mNorm2: number;
  skillCount: Map<string, number>;
  companyCount: Map<string, number>;
  lagged: { idx: number; roleId: string; o: Outcome }[];
  laggedRate: number;
}

export function createContext(asOf: Date, rd: RoleData, hist: HistoryData, vs: RoleSimilarity): FeatureContext {
  const { sim, n, index } = vs;
  const profiles = new Map<string, Profile>();

  function profileOf(recruiterId: string): Profile {
    let p = profiles.get(recruiterId);
    if (p) return p;
    const past: Past[] = [];
    for (const h of hist.interest.get(recruiterId) ?? []) {
      const idx = index.get(h.roleId);
      if (idx === undefined) continue;
      past.push({ idx, w: h.submitted > 0 ? 2 : 1, roleId: h.roleId });
    }
    let mNorm2 = 0;
    for (const a of past) for (const b of past) mNorm2 += a.w * b.w * sim[a.idx * n + b.idx];
    const skillCount = new Map<string, number>();
    const companyCount = new Map<string, number>();
    for (const a of past) {
      const r = rd.roles.get(a.roleId)!;
      for (const s of r.skillIds) skillCount.set(s, (skillCount.get(s) ?? 0) + 1);
      if (r.companyId) companyCount.set(r.companyId, (companyCount.get(r.companyId) ?? 0) + 1);
    }
    const lagged: Profile['lagged'] = [];
    let S = 0, R = 0;
    for (const [roleId, o] of hist.outcomes.get(recruiterId) ?? []) {
      const idx = index.get(roleId);
      if (idx === undefined) continue;
      lagged.push({ idx, roleId, o });
      S += o.submitted;
      R += o.reached;
    }
    const laggedRate = (R + A_REC * hist.globalRate) / (S + A_REC);
    p = { past, wSelf: new Map(past.map((a) => [a.idx, a.w])), mNorm2, skillCount, companyCount, lagged, laggedRate };
    profiles.set(recruiterId, p);
    return p;
  }

  function featuresFor(recruiterId: string, roleIds: string[]): PairFeatures[] {
    const p = profileOf(recruiterId);
    const prefs = rd.prefs.get(recruiterId);
    const hasPrefs = !!prefs && (prefs.locationRules.length > 0 || prefs.functionRules.length > 0 || prefs.tech || prefs.nonTech);
    const out: PairFeatures[] = [];

    for (const roleId of roleIds) {
      const role = rd.roles.get(roleId);
      const ci = index.get(roleId);
      const f: Record<FeatureName, number> = {
        sem_profile: 0, sem_nearest: 0, skill_overlap: 0, company_worked: 0, track_similar: hist.globalRate, track_n: 0,
        pref_type: 0, pref_location: 0, pref_function: 0, has_prefs: hasPrefs ? 1 : 0,
        popularity: Math.log1p(hist.popularity.get(roleId) ?? 0), comp: 0, comp_missing: 1,
        role_reach: Math.log1p(hist.reach.get(roleId) ?? 0), role_new: hist.reach.has(roleId) ? 0 : 1,
      };
      const ev: GroupEvidence = {};
      ev.popularity = { recent: hist.popularity.get(roleId) ?? 0, windowDays: POP_WINDOW_DAYS, allTime: hist.reach.get(roleId) ?? 0 };
      if (!role || ci === undefined) {
        out.push({ roleId, x: FEATURES.map((k) => f[k]), evidence: ev });
        continue;
      }

      // Semantic: profile cosine and nearest single past role (the role itself is excluded).
      const wSelf = p.wSelf.get(ci) ?? 0;
      let all = 0, best = -1, bestIdx = -1, bestRole = '';
      for (const a of p.past) {
        const s = sim[ci * n + a.idx];
        all += a.w * s;
        if (a.idx !== ci && s > best) { best = s; bestIdx = a.idx; bestRole = a.roleId; }
      }
      if (bestIdx >= 0) {
        const dot = all - wSelf * sim[ci * n + ci];
        const norm2 = p.mNorm2 - 2 * wSelf * all + wSelf * wSelf * sim[ci * n + ci];
        f.sem_profile = norm2 > 1e-9 ? dot / Math.sqrt(norm2) : 0;
        f.sem_nearest = best;
        const br = rd.roles.get(bestRole)!;
        const o = hist.outcomes.get(recruiterId)?.get(bestRole);
        const sem: Record<string, unknown> = { nearestRoleId: bestRole, title: br.title, company: br.company, similarity: best, profileSimilarity: f.sem_profile };
        if (o) Object.assign(sem, { submitted: o.submitted, reached: o.reached, interviewed: o.interviewed });
        ev.semantic = sem;
      }

      // Skills.
      if (role.skillIds.length > 0 && p.past.length > 0) {
        const hit = role.skillIds.filter((s) => (p.skillCount.get(s) ?? 0) - (wSelf ? 1 : 0) > 0);
        f.skill_overlap = hit.length / role.skillIds.length;
        if (hit.length) ev.skills = { skills: hit.slice(0, 3).map((s) => role.skillNames.get(s)!), overlap: hit.length, of: role.skillIds.length };
      }

      // Company.
      if (role.companyId) {
        const c = (p.companyCount.get(role.companyId) ?? 0) - (wSelf ? 1 : 0);
        f.company_worked = Math.log1p(Math.max(c, 0));
        if (c > 0) ev.company = { company: role.company, count: c };
      }

      // Track record on the nearest lagged past roles.
      if (p.lagged.length > 0) {
        const near = p.lagged
          .filter((l) => l.idx !== ci)
          .map((l) => ({ l, s: sim[ci * n + l.idx] }))
          .sort((a, b) => b.s - a.s)
          .slice(0, K_NEAREST);
        let S = 0, R = 0;
        for (const { l } of near) { S += l.o.submitted; R += l.o.reached; }
        if (S > 0) {
          f.track_similar = (R + A_ROLE * p.laggedRate) / (S + A_ROLE);
          f.track_n = Math.log1p(S);
          ev.track_record = { reached: R, submitted: S, roles: near.map(({ l }) => rd.roles.get(l.roleId)?.title ?? '').filter(Boolean).slice(0, 3) };
        }
      }

      // Preferences.
      if (prefs && hasPrefs) {
        const matched: string[] = [];
        const loc = [...new Set(prefs.locationRules.filter((r) => locationMatch(r, role)).map((r) => r.label))];
        if (loc.length) { f.pref_location = 1; matched.push(...loc); }
        const fn = [...new Set(prefs.functionRules.filter((r) => functionMatches(r, role.haystack)).map((r) => r.label))];
        f.pref_function = fn.length;
        matched.push(...fn);
        if ((prefs.tech && role.engineering) || (prefs.nonTech && !role.engineering)) {
          f.pref_type = 1;
          matched.push(role.engineering ? 'Tech' : 'Non-tech');
        }
        if (matched.length) ev.preferences = { matched };
      }

      // Comp.
      if (role.maxComp !== null) {
        f.comp = Math.log(role.maxComp) - COMP_CENTRE;
        f.comp_missing = 0;
        ev.comp = { maxComp: role.maxComp };
      }

      out.push({ roleId, x: FEATURES.map((k) => f[k]), evidence: ev });
    }
    return out;
  }

  return { asOf, featuresFor };
}

export type { RoleInfo };
