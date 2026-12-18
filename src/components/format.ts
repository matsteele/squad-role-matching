export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function formatMonth(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function humaniseKey(key: string): string {
  const s = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatEvidenceValue(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(formatEvidenceValue).join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
  return String(v);
}

export interface CompShort {
  text: string;
  /** True when text is a shortened form of the full comp text. */
  shortened: boolean;
  missing: boolean;
}

export function formatComp(compText: string | null, maxComp: number | null): CompShort {
  const full = (compText ?? '').trim();
  if (full.length >= 1 && full.length <= 30) return { text: full, shortened: false, missing: false };
  if (maxComp !== null && maxComp > 0) {
    const text = maxComp >= 1e6 ? `Up to $${(maxComp / 1e6).toFixed(1).replace(/\.0$/, '')}M` : `Up to $${Math.round(maxComp / 1000)}K`;
    return { text, shortened: full.length > 0, missing: false };
  }
  if (full.length > 0) {
    const cut = full.slice(0, 30);
    const sp = cut.lastIndexOf(' ');
    return { text: `${(sp > 10 ? cut.slice(0, sp) : cut).trimEnd()}…`, shortened: true, missing: false };
  }
  return { text: 'Comp not listed', shortened: false, missing: true };
}

/** "In-person, Hybrid" -> "In-person / Hybrid". */
export function formatArrangement(a: string | null): string | null {
  const s = (a ?? '').split(',').map((x) => x.trim()).filter(Boolean).join(' / ');
  return s || null;
}

const KEY_FIELDS: Record<string, string[]> = {
  company: ['company', 'pastRoles'],
  track_record: ['reachedClient', 'reached', 'submitted'],
  preference: ['matched', 'values'],
  skill_overlap: ['skills'],
  popularity: ['recent'],
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isHiddenEvidence(key: string, value: unknown): boolean {
  if (/id$/i.test(key)) return true;
  return typeof value === 'string' && UUID_RE.test(value);
}

function keyValues(kind: string, evidence: Record<string, unknown>): string[] {
  const fields = KEY_FIELDS[kind];
  const keys = fields ?? Object.keys(evidence).filter((k) => !/id$/i.test(k));
  const out: string[] = [];
  for (const k of keys) {
    const v = evidence[k];
    const items = Array.isArray(v) ? v : [v];
    for (const it of items) {
      if (typeof it === 'string' && it.trim()) out.push(it.trim());
      else if (typeof it === 'number' && Number.isFinite(it)) out.push(String(it));
    }
  }
  return out;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Splits reason text into runs, marking the first verbatim occurrence of each key evidence value. */
export function highlightParts(
  text: string,
  kind: string,
  evidence: Record<string, unknown> | undefined,
): { t: string; strong: boolean }[] {
  const ranges: [number, number][] = [];
  // A preference reason is a list of equal matches, so bold all of them or none.
  const maxStrong = kind === 'preference' ? Infinity : 3;
  if (evidence) {
    const seen = new Set<string>();
    for (const v of keyValues(kind, evidence)) {
      if (seen.has(v) || ranges.length >= maxStrong) continue;
      seen.add(v);
      const re = new RegExp(`(?<![\\w.])${escapeRe(v)}(?![\\w])`);
      const m = re.exec(text);
      if (!m) continue;
      const a = m.index;
      const b = a + v.length;
      if (ranges.some(([x, y]) => a < y && b > x)) continue;
      ranges.push([a, b]);
    }
  }
  ranges.sort((x, y) => x[0] - y[0]);
  const parts: { t: string; strong: boolean }[] = [];
  let pos = 0;
  for (const [a, b] of ranges) {
    if (a > pos) parts.push({ t: text.slice(pos, a), strong: false });
    parts.push({ t: text.slice(a, b), strong: true });
    pos = b;
  }
  if (pos < text.length) parts.push({ t: text.slice(pos), strong: false });
  return parts.length ? parts : [{ t: text, strong: false }];
}
