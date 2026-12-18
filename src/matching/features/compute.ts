import { FEATURES, type FeatureContext, type FeatureName, type GroupEvidence, type PairFeatures } from './types';
import type { HistoryData, Outcome } from './history';
import { POP_WINDOW_DAYS } from './history';
import { functionMatches, locationMatch, type RoleData, type RoleInfo } from './roles';
import { buildSemanticIndex, type SemanticIndex } from '../semantic';
import { overridePrefs, pinStatusOf, resolvePins, type ResolvedPin } from '../pins';
import type { Pin } from '../types';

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

/** `markedOnly`: roles counted as history only because the recruiter marked them a good match (never worked or saved); used to keep the evidence truthful. */
export function createContext(asOf: Date, rd: RoleData, hist: HistoryData, sx: SemanticIndex, markedOnly: ReadonlySet<string> = new Set(), pinned?: { recruiterId: string; pins: ResolvedPin[] }): FeatureContext {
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
    const basePrefs = rd.prefs.get(recruiterId);
    // Pins replace the stated location / function preferences of this recruiter for this context only.
    const pinsHere = pinned && pinned.recruiterId === recruiterId ? pinned.pins : [];
    const prefs = pinsHere.length ? overridePrefs(basePrefs, pinsHere) : basePrefs;
    const locPinned = pinsHere.some((p) => p.group === 'location');
    const fnPinned = pinsHere.some((p) => p.group === 'function');
    const hasPrefs = !!prefs && (prefs.locationRules.length > 0 || prefs.functionRules.length > 0 || prefs.tech || prefs.nonTech);
    const hasSaves = markedOnly.size > 0 || (hist.saves.get(recruiterId)?.size ?? 0) > 0 || !!hist.interest.get(recruiterId)?.some((h) => h.saved);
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
      const dt: NonNullable<PairFeatures['detail']> = {};
      const av: NonNullable<PairFeatures['available']> = {
        semantic: false, skills: false, company: false, track_record: false, preferences: hasPrefs, popularity: true, comp: false, saved: hasSaves,
      };
      ev.popularity = { recent: hist.popularity.get(roleId) ?? 0, windowDays: POP_WINDOW_DAYS };
      if (!role || rd.squadRoleIds.has(roleId)) {
        out.push({ roleId, x: FEATURES.map((k) => f[k]), evidence: ev, available: av, detail: dt });
        continue;
      }

      // Semantic: shared index (centred cosines; null = missing, not zero).
      const wSelf = p.pastIds.has(roleId) ? 1 : 0;
      const sf = sx.features(recruiterId, roleId);
      if (sf.centroidSim !== null && sf.nearestSim !== null) {
        f.sem_profile = sf.centroidSim;
        f.sem_nearest = sf.nearestSim;
        f.sem_missing = 0;
        av.semantic = true;
      }
      if (sf.nearestRoleId) {
        const br = rd.roles.get(sf.nearestRoleId);
        if (br) {
          const o = hist.outcomes.get(recruiterId)?.get(sf.nearestRoleId);
          const sem: Record<string, unknown> = { nearestRoleId: sf.nearestRoleId, title: br.title, company: br.company, similarity: sf.nearestSim, profileSimilarity: sf.centroidSim };
          if (o) Object.assign(sem, { submitted: o.submitted, reached: o.reached, interviewed: o.interviewed });
          if (markedOnly.has(sf.nearestRoleId)) sem.viaGoodMatch = true;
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
      } else if (markedOnly.has(roleId)) {
        // Counted like a save in Squad's data, so the model's own saved signal applies to the role the recruiter marked.
        f.saved_before = 1;
        ev.saved = { viaGoodMatch: true };
      }

      // Skills.
      if (role.skillIds.length > 0 && p.pastIds.size > 0) {
        av.skills = true;
        const hit = role.skillIds.filter((s) => (p.skillCount.get(s) ?? 0) - (wSelf ? 1 : 0) > 0);
        f.skill_overlap = hit.length / role.skillIds.length;
        dt.skills = { matched: hit.map((s) => role.skillNames.get(s)!), unmatched: role.skillIds.filter((s) => !hit.includes(s)).map((s) => role.skillNames.get(s)!), of: role.skillIds.length };
        const support = (s: string) => [...p.pastIds].filter((id) => id !== roleId && rd.roles.get(id)!.skillIds.includes(s));
        (dt.skills as Record<string, unknown>).viaMarked = hit.filter((s) => support(s).every((id) => markedOnly.has(id))).length;
        if (hit.length) ev.skills = { skills: hit.slice(0, 3).map((s) => role.skillNames.get(s)!), overlap: hit.length, of: role.skillIds.length };
      }

      // Company.
      if (role.companyId && p.pastIds.size > 0) av.company = true;
      if (role.companyId) {
        const titles = [...p.pastIds].filter((id) => id !== roleId && rd.roles.get(id)?.companyId === role.companyId).map((id) => rd.roles.get(id)!.title);
        const markedTitles = [...p.pastIds].filter((id) => id !== roleId && markedOnly.has(id) && rd.roles.get(id)?.companyId === role.companyId).map((id) => rd.roles.get(id)!.title);
        const workedTitles = [...p.pastIds].filter((id) => id !== roleId && !markedOnly.has(id) && rd.roles.get(id)?.companyId === role.companyId).map((id) => rd.roles.get(id)!.title);
        dt.company = { company: role.company, pastRoles: workedTitles.length, titles: workedTitles.slice(0, 3), markedRoles: markedTitles.length, markedTitles: markedTitles.slice(0, 3) };
      }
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
          av.track_record = true;
          f.track_similar = (R + A_ROLE * p.laggedRate) / (S + A_ROLE);
          f.track_n = Math.log1p(S);
          ev.track_record = { reached: R, submitted: S, roles: near.map(({ l }) => rd.roles.get(l.roleId)?.title ?? '').filter(Boolean).slice(0, 3) };
        }
      }

      // Preferences.
      if (prefs && hasPrefs) {
        const matched: string[] = []; // matched stated values (groups a pin did not replace)
        const pinnedMatched: string[] = [];
        const loc = [...new Set(prefs.locationRules.filter((r) => locationMatch(r, role)).map((r) => r.label))];
        if (loc.length) { f.pref_location = 1; (locPinned ? pinnedMatched : matched).push(...loc); }
        const fn = [...new Set(prefs.functionRules.filter((r) => functionMatches(r, role.haystack)).map((r) => r.label))];
        f.pref_function = fn.length;
        (fnPinned ? pinnedMatched : matched).push(...fn);
        if ((prefs.tech && role.engineering) || (prefs.nonTech && !role.engineering)) {
          f.pref_type = 1;
          matched.push(role.engineering ? 'Tech' : 'Non-tech');
        }
        const ps = pinsHere.length ? pinStatusOf(role, pinsHere) : null;
        if (ps) pinnedMatched.push(...ps.met.filter((v) => !pinnedMatched.includes(v)));
        if (matched.length || (ps && ps.groupsMet > 0)) {
          ev.preferences = { matched };
          if (ps) ev.preferences.pinned = { met: ps.groupsMet, of: ps.groups, values: ps.met };
        }
        const statedOf = (p: typeof prefs) => [
          ...new Set([
            ...(locPinned ? [] : p.locationRules.map((r) => r.label)),
            ...(fnPinned ? [] : p.functionRules.map((r) => r.label)),
            ...(p.tech ? ['Tech'] : []),
            ...(p.nonTech ? ['Non-tech'] : []),
          ]),
        ];
        dt.preferences = {
          stated: statedOf(prefs),
          matched: [...new Set([...matched, ...pinnedMatched])],
          locationsStated: [...new Set((basePrefs?.locationRules ?? []).map((r) => r.label))],
          locationsMatched: loc,
          ...(ps ? { pinned: [...new Set(pinsHere.map((p) => p.value))], pinnedMatched: ps.met } : {}),
        };
      }

      // Comp.
      if (role.maxComp !== null) {
        f.comp = Math.log(role.maxComp) - COMP_CENTRE;
        f.comp_missing = 0;
        av.comp = true;
        ev.comp = { maxComp: role.maxComp };
      }

      out.push({ roleId, x: FEATURES.map((k) => f[k]), evidence: ev, available: av, detail: dt });
    }
    return out;
  }

  function withGoodMatches(recruiterId: string, roleIds: string[]): FeatureContext {
    const have = new Set((hist.interest.get(recruiterId) ?? []).map((h) => h.roleId));
    const extra = [...new Set(roleIds)].filter((id) => !have.has(id) && rd.roles.has(id));
    if (extra.length === 0) return self;
    // A strong interaction just before asOf, not a save (so saved_before and the saved group are untouched).
    const rows = extra.map((roleId) => ({ recruiterId, roleId, firstAt: new Date(asOf.getTime() - 1), saved: false, submitted: 0, strong: true, imported: false }));
    const interest = new Map(hist.interest);
    interest.set(recruiterId, [...(hist.interest.get(recruiterId) ?? []), ...rows]);
    const hist2: HistoryData = { ...hist, interest, rows: [...hist.rows.filter((r) => r.recruiterId === recruiterId), ...rows] };
    const sx2 = sx.vectors ? buildSemanticIndex(asOf, hist2.rows, sx.vectors as Map<string, Float32Array>, { center: false }) : sx;
    return createContext(asOf, rd, hist2, sx2, new Set(extra), pinned);
  }

  function withPins(recruiterId: string, pins: Pin[]): FeatureContext {
    const resolved = resolvePins(pins, rd.prefs.get(recruiterId)?.functionRules);
    if (!resolved.length) return self;
    return createContext(asOf, rd, hist, sx, markedOnly, { recruiterId, pins: resolved });
  }

  function pinStatus(recruiterId: string, roleIds: string[], pins: Pin[]) {
    const resolved = resolvePins(pins, rd.prefs.get(recruiterId)?.functionRules);
    const out = new Map<string, ReturnType<typeof pinStatusOf>>();
    for (const id of roleIds) {
      const role = rd.roles.get(id);
      if (role) out.set(id, pinStatusOf(role, resolved));
    }
    return out;
  }

  const self: FeatureContext = { asOf, featuresFor, withGoodMatches, withPins, pinStatus };
  return self;
}

export type { RoleInfo };
