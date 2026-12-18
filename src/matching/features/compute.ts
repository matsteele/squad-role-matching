import { FEATURES, type FeatureContext, type FeatureName, type GroupEvidence, type PairFeatures } from './types';
import type { HistoryData, Outcome } from './history';
import { POP_WINDOW_DAYS } from './history';
import { functionMatches, locationMatch, type RoleData, type RoleInfo } from './roles';
import type { SemanticIndex } from '../semantic';

const A_ROLE = 5; // smoothing of the nearest-role rate toward the recruiter's rate
const A_REC = 20; // smoothing of the recruiter's rate toward the global rate
const K_NEAREST = 5;
const COMP_CENTRE = Math.log(150000);

interface Profile {
  pastIds: Set<string>;
  skillCount: Map<string, number>;
  companyCount: Map<string, number>;
  lagged: { roleId: string; vec: Float32Array; o: Outcome }[];
  laggedRate: number;
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function createContext(asOf: Date, rd: RoleData, hist: HistoryData, sx: SemanticIndex): FeatureContext {
  const profiles = new Map<string, Profile>();

  function profileOf(recruiterId: string): Profile {
    let p = profiles.get(recruiterId);
    if (p) return p;
    const pastIds = new Set<string>();
    for (const h of hist.interest.get(recruiterId) ?? []) if (rd.roles.has(h.roleId)) pastIds.add(h.roleId);
    const skillCount = new Map<string, number>();
    const companyCount = new Map<string, number>();
    for (const id of pastIds) {
      const r = rd.roles.get(id)!;
      for (const s of r.skillIds) skillCount.set(s, (skillCount.get(s) ?? 0) + 1);
      if (r.companyId) companyCount.set(r.companyId, (companyCount.get(r.companyId) ?? 0) + 1);
    }
    const lagged: Profile['lagged'] = [];
    let S = 0, R = 0;
    for (const [roleId, o] of hist.outcomes.get(recruiterId) ?? []) {
      const vec = sx.roleVector(roleId);
      if (!vec || !rd.roles.has(roleId)) continue;
      lagged.push({ roleId, vec, o });
      S += o.submitted;
      R += o.reached;
    }
    const laggedRate = (R + A_REC * hist.globalRate) / (S + A_REC);
    p = { pastIds, skillCount, companyCount, lagged, laggedRate };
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
      const cv = sx.roleVector(roleId);
      const f: Record<FeatureName, number> = {
        sem_profile: 0, sem_nearest: 0, sem_missing: 1, saved_before: 0, skill_overlap: 0, company_worked: 0, track_similar: hist.globalRate, track_n: 0,
        pref_type: 0, pref_location: 0, pref_function: 0, has_prefs: hasPrefs ? 1 : 0,
        popularity: Math.log1p(hist.popularity.get(roleId) ?? 0), comp: 0, comp_missing: 1,
      };
      const ev: GroupEvidence = {};
      ev.popularity = { recent: hist.popularity.get(roleId) ?? 0, windowDays: POP_WINDOW_DAYS };
      if (!role || rd.squadRoleIds.has(roleId)) {
        out.push({ roleId, x: FEATURES.map((k) => f[k]), evidence: ev });
        continue;
      }

      // Semantic: shared index (centred cosines; null = missing, not zero).
      const wSelf = p.pastIds.has(roleId) ? 1 : 0;
      const sf = sx.features(recruiterId, roleId);
      if (sf.centroidSim !== null && sf.nearestSim !== null) {
        f.sem_profile = sf.centroidSim;
        f.sem_nearest = sf.nearestSim;
        f.sem_missing = 0;
      }
      if (sf.nearestRoleId) {
        const br = rd.roles.get(sf.nearestRoleId);
        if (br) {
          const o = hist.outcomes.get(recruiterId)?.get(sf.nearestRoleId);
          const sem: Record<string, unknown> = { nearestRoleId: sf.nearestRoleId, title: br.title, company: br.company, similarity: sf.nearestSim, profileSimilarity: sf.centroidSim };
          if (o) Object.assign(sem, { submitted: o.submitted, reached: o.reached, interviewed: o.interviewed });
          ev.semantic = sem;
        }
      }

      // Saved before asOf.
      const savedAt = hist.saves.get(recruiterId)?.get(roleId);
      if (savedAt) {
        f.saved_before = 1;
        ev.saved = { savedAt: savedAt.toISOString() };
      } else if (hist.interest.get(recruiterId)?.some((h) => h.roleId === roleId && h.saved)) {
        f.saved_before = 1;
        ev.saved = {};
      }

      // Skills.
      if (role.skillIds.length > 0 && p.pastIds.size > 0) {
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
      if (p.lagged.length > 0 && cv) {
        const near = p.lagged
          .filter((l) => l.roleId !== roleId)
          .map((l) => ({ l, s: dot(cv, l.vec) }))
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
