// Offline tests of two changes to the hybrid: cleaner role text, and candidate fit.
// Rules and results: docs/decisions/0304-signal-tests.md. Writes nothing to the database.
//   npx tsx scripts/signal-tests.ts [--json out.json]
//   npx tsx scripts/signal-tests.ts --why     where candidate fit finds picks (added after the scores were seen)
// New role vectors are cached in data/ (not committed). The first run needs OPENAI_API_KEY.

import 'dotenv/config';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sql } from '../src/matching/db';
import { embedTexts } from '../src/matching/embeddings/openai';
import { buildRoleText, loadRoleSources, type RoleSource } from '../src/matching/embeddings/roleText';
import { EMBEDDING_MODEL, loadRoleVectors } from '../src/matching/embeddings/store';
import { bootstrapMean } from '../src/matching/eval/bootstrap';
import { discoverRankers } from '../src/matching/eval/discover';
import { loadHoldout, type Holdout } from '../src/matching/eval/holdout';
import { evaluate, seededHash, type EvalRow } from '../src/matching/eval/run';
import { createContext } from '../src/matching/features/compute';
import { loadHistory, type HistoryData } from '../src/matching/features/history';
import { loadRoleData, type RoleData } from '../src/matching/features/roles';
import { FEATURES, FEATURE_GROUP, type FeatureContext } from '../src/matching/features/types';
import { centreOnList } from '../src/matching/model/hybrid';
import { fitLogistic, logit, type LogisticModel } from '../src/matching/model/logistic';
import { buildSemanticIndex } from '../src/matching/semantic';
import { createSemanticRanker } from '../src/matching/semantic/ranker';
import type { Ranker } from '../src/matching/types';

type Vectors = Map<string, Float32Array>;
type Fit = (recruiterId: string, roleId: string, asOf: Date) => [number, number];

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const SNAPS: [Date, Date][] = [
  [d('2025-10-01'), d('2025-11-01')],
  [d('2025-11-01'), d('2025-12-01')],
  [d('2025-12-01'), d('2026-01-01')],
];
const TEST: [Date, Date] = [d('2026-01-01'), d('2026-03-10')];
const L2 = 1.0;
const SHUFFLES = 10;
const FIT_SHARE = 0.5;
const BASE = FEATURES.filter((f) => FEATURE_GROUP[f] !== 'comp'); // the shipped feature set
const BASE_IDX = BASE.map((f) => FEATURES.indexOf(f));

// Role text variants

const isError = (s: string | null) => !!s && /^\s*\{"state":"error"/.test(s);
const TEXT_VARIANTS: Record<string, (s: RoleSource) => RoleSource> = {
  'no-error-text': (s) => ({
    ...s,
    companyOverview: isError(s.companyOverview) ? null : s.companyOverview,
    companyAbout: isError(s.companyAbout) ? null : s.companyAbout,
  }),
  'no-company': (s) => ({ ...s, companyName: null, companySegment: null, companyOverview: null, companyAbout: null }),
};

async function variantVectors(name: string, sources: RoleSource[]): Promise<Vectors> {
  const path = `data/vectors-${name}.json`;
  if (existsSync(path)) {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<string, number[]>;
    return new Map(Object.entries(raw).map(([k, v]) => [k, Float32Array.from(v)]));
  }
  const items = sources.map((s) => ({ id: s.roleId, text: buildRoleText(TEXT_VARIANTS[name](s)) })).filter((i) => i.text);
  const batches: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += 100) batches.push(items.slice(i, i + 100));
  const vecs = await Promise.all(batches.map((b) => embedTexts(b.map((x) => x.text), EMBEDDING_MODEL)));
  const out: Record<string, number[]> = {};
  batches.forEach((b, i) => b.forEach((x, j) => (out[x.id] = vecs[i][j])));
  writeFileSync(path, JSON.stringify(out));
  return new Map(Object.entries(out).map(([k, v]) => [k, Float32Array.from(v)]));
}

// Candidate fit

const norm = (s: string) => s.toLowerCase().replace(/\.js\b/g, 'js').replace(/[^a-z0-9+#]+/g, ' ').trim();
/** "Go (Golang)" gives go and golang. */
const names = (s: string) => [...new Set([s.replace(/\(.*?\)/g, ' '), ...[...s.matchAll(/\((.*?)\)/g)].map((m) => m[1])].map(norm).filter(Boolean))];
function hasSkill(candidate: Set<string>, padded: string[], roleSkill: string[]): boolean {
  return roleSkill.some((r) => candidate.has(r) || (r.length >= 3 && padded.some((c) => c.includes(` ${r} `))));
}

const US_STATES =
  'alabama alaska arizona arkansas california colorado connecticut delaware florida hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada ohio oklahoma oregon pennsylvania tennessee texas utah vermont virginia washington wisconsin wyoming'
    .split(' ')
    .concat(['new york', 'new jersey', 'new mexico', 'new hampshire', 'north carolina', 'south carolina', 'north dakota', 'south dakota', 'rhode island', 'west virginia']);
const STATE_CODES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' '));
const PLACES: Record<string, string> = {
  us: 'US', usa: 'US', 'u s': 'US', 'u s a': 'US', america: 'US', nyc: 'US', 'new york city': 'US', sf: 'US', 'san francisco': 'US', 'bay area': 'US', brooklyn: 'US', manhattan: 'US',
  'los angeles': 'US', boston: 'US', chicago: 'US', austin: 'US', seattle: 'US', miami: 'US', denver: 'US', atlanta: 'US', dallas: 'US', houston: 'US', philadelphia: 'US', 'palo alto': 'US',
  uk: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', london: 'GB', manchester: 'GB', edinburgh: 'GB', uae: 'AE', dubai: 'AE', 'abu dhabi': 'AE', paris: 'FR', berlin: 'DE', munich: 'DE',
  madrid: 'ES', barcelona: 'ES', valencia: 'ES', lisbon: 'PT', porto: 'PT', amsterdam: 'NL', toronto: 'CA', vancouver: 'CA', montreal: 'CA', sydney: 'AU', melbourne: 'AU',
  'buenos aires': 'AR', 'sao paulo': 'BR', rome: 'IT', milan: 'IT', vienna: 'AT', warsaw: 'PL', krakow: 'PL', istanbul: 'TR', bangalore: 'IN', mumbai: 'IN', delhi: 'IN', lagos: 'NG', kyiv: 'UA',
  'czech republic': 'CZ', turkey: 'TR', vietnam: 'VN', 'south korea': 'KR', korea: 'KR', russia: 'RU', 'hong kong': 'HK',
};

type CountryOf = (text: string) => Set<string>;

async function loadGeo(): Promise<{ countryOf: CountryOf; continentOf: Map<string, string> }> {
  const rows = await sql<{ city: string | null; country: string | null; code: string; continent: string | null }[]>`
    select distinct city, country, "countryCode" as code, continent from "Location" where "countryCode" is not null`;
  const country = new Map<string, string>();
  const city = new Map<string, Set<string>>();
  const continentOf = new Map<string, string>();
  for (const r of rows) {
    if (r.country) country.set(norm(r.country), r.code);
    if (r.continent) continentOf.set(r.code, r.continent);
    if (r.city) {
      const k = norm(r.city);
      if (!city.has(k)) city.set(k, new Set());
      city.get(k)!.add(r.code);
    }
  }
  const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const countryOf: CountryOf = (text) => {
    const t = strip(text);
    const padded = ` ${norm(t)} `;
    const found = new Set<string>();
    for (const [n, c] of country) if (n.length > 3 && n !== 'georgia' && padded.includes(` ${n} `)) found.add(c);
    for (const [n, c] of Object.entries(PLACES)) if (padded.includes(` ${n} `)) found.add(c);
    if (found.size) return found;
    if (US_STATES.some((s) => padded.includes(` ${s} `)) || (t.match(/\b[A-Z]{2}\b/g) ?? []).some((c) => STATE_CODES.has(c))) return new Set(['US']);
    // A city name counts only when one country has it.
    for (const part of t.split(/[,;/|()-]+/).map(norm)) {
      const c = city.get(part);
      if (c?.size === 1) return new Set(c);
    }
    return found;
  };
  return { countryOf, continentOf };
}

const REGIONS: [RegExp, string[]][] = [
  [/\b(europe|eu|emea)\b/i, ['Europe']],
  [/\b(latam|latin america|south america)\b/i, ['South America']],
  [/\b(americas|north america)\b/i, ['North America', 'South America']],
  [/\b(asia|apac)\b/i, ['Asia']],
];

async function loadCandidateFit(rd: RoleData): Promise<{ fit: Fit; shuffled: (n: number, recruiters: string[]) => Fit; coverage: Record<string, number> }> {
  const { countryOf, continentOf } = await loadGeo();
  const cRows = await sql<{ rid: string; at: Date; location: string | null; skills: string | null }[]>`
    select c."userId" as rid, c."createdAt" as at, c.location, c."allSkillsStructured" as skills
    from "Candidate" c join "User" u on u.id = c."userId" and u."userType" = 'RECRUITER'`;
  const book = new Map<string, { at: number; countries: Set<string>; skills: Set<string>; padded: string[] }[]>();
  let placed = 0, skilled = 0;
  for (const c of cRows) {
    const countries = countryOf(c.location ?? '');
    const skills = new Set((c.skills ?? '').split(/[,;\n]+/).flatMap(names));
    if (countries.size) placed++;
    if (skills.size) skilled++;
    if (!book.has(c.rid)) book.set(c.rid, []);
    book.get(c.rid)!.push({ at: c.at.getTime(), countries, skills, padded: [...skills].map((s) => ` ${s} `) });
  }

  const anywhere = new Set(
    (await sql<{ id: string }[]>`select distinct "roleId" as id from "RoleLocation" where "remoteScope"::text = 'WORLDWIDE'`).map((r) => r.id),
  );
  const roleInfo = new Map<string, { skills: string[][]; open: boolean; countries: Set<string>; continents: Set<string> }>();
  for (const [id, r] of rd.roles) {
    const countries = new Set([...r.countries, ...countryOf(r.requiredLocation)]);
    const continents = new Set(REGIONS.filter(([re]) => re.test(r.requiredLocation)).flatMap(([, c]) => c));
    roleInfo.set(id, {
      skills: [...r.skillNames.values()].map(names).filter((n) => n.length),
      open: anywhere.has(id) || (!countries.size && !continents.size),
      countries,
      continents,
    });
  }

  const cache = new Map<string, [number, number]>();
  const fit: Fit = (rid, roleId, asOf) => {
    const key = `${rid}|${roleId}|${asOf.getTime()}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const role = roleInfo.get(roleId);
    let best = 0, count = 0;
    if (role?.skills.length) {
      for (const c of book.get(rid) ?? []) {
        if (c.at >= asOf.getTime()) continue;
        const ok = role.open || [...c.countries].some((x) => role.countries.has(x) || role.continents.has(continentOf.get(x) ?? ''));
        if (!ok) continue;
        const share = role.skills.filter((s) => hasSkill(c.skills, c.padded, s)).length / role.skills.length;
        if (share > best) best = share;
        if (share >= FIT_SHARE) count++;
      }
    }
    const out: [number, number] = [best, Math.log1p(count)];
    cache.set(key, out);
    return out;
  };
  /** Each recruiter gets the candidates of the next recruiter in a seeded order, so nobody keeps their own. */
  const shuffled = (n: number, recruiters: string[]): Fit => {
    const order = recruiters.slice().sort((a, b) => seededHash(`shuffle-${n}`, a) - seededHash(`shuffle-${n}`, b));
    const next = new Map(order.map((r, i) => [r, order[(i + 1) % order.length]]));
    return (rid, roleId, asOf) => fit(next.get(rid) ?? rid, roleId, asOf);
  };
  return { fit, shuffled, coverage: { candidates: cRows.length, withCountry: placed, withSkills: skilled, rolesWithSkills: [...roleInfo.values()].filter((r) => r.skills.length).length } };
}

// Model

interface Spec {
  name: string;
  vectors: Vectors;
  fit?: Fit;
}

async function main() {
  const t0 = Date.now();
  const rd = await loadRoleData();
  const sources = await loadRoleSources();
  const [shipped, noError, noCompany, cand] = await Promise.all([
    loadRoleVectors(),
    variantVectors('no-error-text', sources),
    variantVectors('no-company', sources),
    loadCandidateFit(rd),
  ]);
  console.log('candidate data', cand.coverage, `roles with error text: ${sources.filter((s) => isError(s.companyOverview) || (!s.companyOverview && isError(s.companyAbout))).length}`);

  const hist = new Map<number, HistoryData>();
  for (const a of [...SNAPS.map(([x]) => x), TEST[0]]) hist.set(a.getTime(), await loadHistory(a));
  const contexts = new Map<Vectors, Map<number, FeatureContext>>();
  const indexOf = (v: Vectors, asOf: Date) => buildSemanticIndex(asOf, hist.get(asOf.getTime())!.rows, v, { center: true });
  const contextOf = (v: Vectors, asOf: Date) => {
    if (!contexts.has(v)) contexts.set(v, new Map());
    const m = contexts.get(v)!;
    if (!m.has(asOf.getTime())) m.set(asOf.getTime(), createContext(asOf, rd, hist.get(asOf.getTime())!, indexOf(v, asOf)));
    return m.get(asOf.getTime())!;
  };
  const rowsFor = (s: Spec, rid: string, roleIds: string[], asOf: Date) =>
    centreOnList(contextOf(s.vectors, asOf).featuresFor(rid, roleIds).map((r) => [...BASE_IDX.map((i) => r.x[i]), ...(s.fit ? s.fit(rid, r.roleId, asOf) : [])]));

  const train = new Map<number, Holdout>();
  for (const [asOf, end] of SNAPS) train.set(asOf.getTime(), await loadHoldout({ asOf, end, existingOnly: true }));
  const fitModel = (s: Spec, snaps: [Date, Date][]): LogisticModel => {
    const X: number[][] = [], y: number[] = [];
    for (const [asOf] of snaps)
      for (const [rid, rec] of train.get(asOf.getTime())!.recruiters) {
        if (!rec.any.size) continue;
        rowsFor(s, rid, rec.candidates, asOf).forEach((x, j) => {
          X.push(x);
          y.push(rec.any.has(rec.candidates[j]) ? 1 : 0);
        });
      }
    return fitLogistic(X, y, { features: [...BASE, ...(s.fit ? ['cand_best', 'cand_count'] : [])], l2: L2 });
  };
  const rankerOf = (s: Spec, m: LogisticModel): Ranker => ({
    name: s.name,
    async rank(rid, ctx) {
      const X = rowsFor(s, rid, ctx.candidateRoleIds, ctx.asOf);
      return ctx.candidateRoleIds.map((roleId, i) => ({ roleId, score: logit(m, X[i]), reasons: [] })).sort((a, b) => b.score - a.score);
    },
  });

  const recruiterIds = [...new Set([...train.values()].flatMap((h) => [...h.recruiters.keys()]))];
  const main: Spec[] = [
    { name: 'shipped', vectors: shipped },
    { name: '1a error text removed', vectors: noError },
    { name: '1b company removed', vectors: noCompany },
    { name: '2 candidate fit', vectors: shipped, fit: cand.fit },
    { name: '1b and 2', vectors: noCompany, fit: cand.fit },
  ];
  const { rankers: refs } = await discoverRankers(['popularity', 'semantic']);

  if (process.argv.includes('--why')) return why(cand.fit);

  const report: Record<string, unknown> = { coverage: cand.coverage };
  for (const [label, snaps, [asOf, end]] of [
    ['December check', SNAPS.slice(0, 2), SNAPS[2]],
    ['January to March test', SNAPS, TEST],
  ] as [string, [Date, Date][], [Date, Date]][]) {
    const holdouts = await Promise.all([true, false].map((existingOnly) => loadHoldout({ asOf, end, existingOnly })));
    const all = [...new Set([...recruiterIds, ...holdouts.flatMap((h) => [...h.recruiters.keys()])])].filter((r) => r);
    const shuffles: Spec[] = Array.from({ length: SHUFFLES }, (_, n) => ({ name: `2 shuffled ${n}`, vectors: shipped, fit: cand.shuffled(n, all) }));
    const models = new Map<string, LogisticModel>();
    const rankers = [...main, ...shuffles].map((s) => {
      const m = fitModel(s, snaps);
      models.set(s.name, m);
      return rankerOf(s, m);
    });
    const semantic = ([['semantic, error text removed', noError], ['semantic, company removed', noCompany]] as [string, Vectors][]).map(([name, v]) => {
      const index = Promise.resolve(indexOf(v, asOf));
      return createSemanticRanker({ name, loaders: { index: () => index } });
    });
    const fitOnly: Ranker = {
      name: 'candidate fit only',
      async rank(rid, ctx) {
        return ctx.candidateRoleIds.map((roleId) => {
          const [b, c] = cand.fit(rid, roleId, ctx.asOf);
          return { roleId, score: b + c / 100, reasons: [] };
        });
      },
    };
    for (const h of holdouts) {
      const rows = await evaluate([...rankers, fitOnly, ...semantic, ...refs], h);
      const title = `${label}, ${h.existingOnly ? 'existing' : 'all'} roles (${h.candidateRoleIds.length})`;
      report[title] = summarise(title, rows);
    }
    const m = models.get('2 candidate fit')!;
    const weights = Object.fromEntries(m.features.map((f, i) => [f, +m.coef[i].toFixed(3)]));
    console.log(`${label}: candidate fit model weights`, weights, '\n');
    report[`${label} weights`] = weights;
  }
  const i = process.argv.indexOf('--json');
  if (i >= 0) writeFileSync(process.argv[i + 1], JSON.stringify(report, null, 1));
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

/**
 * Added after the scores were seen, to explain them: does candidate fit find the picks where the candidate
 * was already on file, or the ones where the recruiter brought someone new?
 */
async function why(fit: Fit) {
  for (const [label, [asOf, end]] of [['December', SNAPS[2]], ['January to March', TEST]] as [string, [Date, Date]][]) {
    const h = await loadHoldout({ asOf, end, existingOnly: true });
    const rows = await sql<{ rid: string; role: string; fresh: boolean; strong: boolean }[]>`
      select e.recruiter_id as rid, e.role_id as role,
             coalesce(bool_or(a."createdAt" - c."createdAt" < interval '1 day'), false) as fresh,
             bool_or(e.grade = 'strong') as strong
      from matching.interaction_event e
      join "CandidateApplication" a on a.id = e.source_id join "Candidate" c on c.id = a."candidateId"
      where e.kind = 'submit' and e.at >= ${asOf} and e.at < ${end} group by 1, 2`;
    const groups: [string, (r: (typeof rows)[number]) => boolean][] = [
      ['untagged, candidate already on file', (r) => !r.strong && !r.fresh],
      ['untagged, candidate added that day', (r) => !r.strong && r.fresh],
      ['dashboard submission', (r) => r.strong],
    ];
    for (const [name, keep] of groups) {
      const want = new Map<string, Set<string>>();
      for (const r of rows) {
        if (!keep(r) || !h.recruiters.get(r.rid)?.any.has(r.role)) continue;
        if (!want.has(r.rid)) want.set(r.rid, new Set());
        want.get(r.rid)!.add(r.role);
      }
      const v: number[] = [], chance: number[] = [];
      for (const [rid, pos] of want) {
        const c = h.recruiters.get(rid)!.candidates;
        const top = c
          .map((id) => { const [b, n] = fit(rid, id, asOf); return { id, s: b + n / 100 }; })
          .sort((a, b) => b.s - a.s || seededHash('eval-tiebreak', a.id) - seededHash('eval-tiebreak', b.id))
          .slice(0, 10);
        v.push(top.filter((t) => pos.has(t.id)).length / pos.size);
        chance.push(Math.min(1, 10 / c.length));
      }
      const i = bootstrapMean(v);
      const pairs = [...want.values()].reduce((s, x) => s + x.size, 0);
      console.log(`${label}, ${name}: ${pairs} picks, ${want.size} recruiters, R@10 ${i.mean.toFixed(3)} (${i.low.toFixed(3)} to ${i.high.toFixed(3)}), chance ${bootstrapMean(chance).mean.toFixed(3)}`);
    }
  }
}

function summarise(title: string, rows: EvalRow[]) {
  const by = new Map(rows.map((r) => [r.name, r]));
  const f = (x: number) => x.toFixed(3);
  const diff = (a: EvalRow, b: EvalRow[], k: 'recallStrong' | 'recallAny') => {
    const other = b.map((r) => new Map(r.perRecruiter.map((p) => [p.recruiterId, p[k]])));
    const v = a.perRecruiter.filter((p) => p[k] !== null).map((p) => p[k]! - other.reduce((s, m) => s + m.get(p.recruiterId)!, 0) / other.length);
    return bootstrapMean(v);
  };
  const shuffles = rows.filter((r) => r.name.startsWith('2 shuffled'));
  const avg = (k: 'recallStrong' | 'recallAny') => shuffles.reduce((s, r) => s + r[k], 0) / shuffles.length;
  console.log(`== ${title}. Recruiters: ${rows[0].nStrong} strong, ${rows[0].nAny} any`);
  const out: Record<string, unknown> = { recruiters: { strong: rows[0].nStrong, any: rows[0].nAny } };
  for (const r of rows) {
    if (r.name.startsWith('2 shuffled')) continue;
    out[r.name] = { strong: r.recallStrong, any: r.recallAny, ndcgStrong: r.ndcgStrong, ndcgAny: r.ndcgAny };
    console.log(`${r.name.padEnd(30)} R@10 strong ${f(r.recallStrong)} any ${f(r.recallAny)}  NDCG strong ${f(r.ndcgStrong)} any ${f(r.ndcgAny)}`);
  }
  out['2 shuffled (mean of 10)'] = { strong: avg('recallStrong'), any: avg('recallAny') };
  console.log(`${'2 shuffled (mean of 10)'.padEnd(30)} R@10 strong ${f(avg('recallStrong'))} any ${f(avg('recallAny'))}`);
  const pairs: [string, EvalRow[], string][] = ['1a error text removed', '1b company removed', '2 candidate fit', '1b and 2'].map((n) => [n, [by.get('shipped')!], 'shipped']);
  pairs.push(['2 candidate fit', shuffles, 'shuffled']);
  for (const [a, b, name] of pairs)
    for (const k of ['recallStrong', 'recallAny'] as const) {
      const i = diff(by.get(a)!, b, k);
      out[`${a} minus ${name}, ${k === 'recallStrong' ? 'strong' : 'any'}`] = i;
      console.log(`  ${a} minus ${name}, ${k.slice(6).toLowerCase()}: ${f(i.mean)} (${f(i.low)} to ${f(i.high)})`);
    }
  console.log('');
  return out;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end({ timeout: 1 }));
