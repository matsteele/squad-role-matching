import type { Reason, ReasonKind } from '../types';
import type { FeatureGroup, GroupEvidence, ReasonBuilder } from './types';

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function build(group: FeatureGroup, ev: Record<string, unknown> | undefined): { kind: ReasonKind; text: string } | null {
  if (!ev) return null;
  switch (group) {
    case 'semantic': {
      const title = str(ev.title);
      if (title) {
        const company = str(ev.company);
        let text = `Similar to ${title}${company ? ` at ${company}` : ''}`;
        const sub = num(ev.submitted);
        const reached = num(ev.reached);
        // Only a positive outcome is worth stating; a zero is true but argues against the role.
        if (sub !== undefined && reached !== undefined && sub > 0 && reached > 0) {
          text += `, where ${reached} of your ${plural(sub, 'submission')} reached the client`;
          const iv = num(ev.interviewed);
          if (iv) text += ` and ${iv} got interviews`;
        }
        return { kind: 'similar_past_role', text };
      }
      const s = num(ev.profileSimilarity) ?? num(ev.similarity);
      return s === undefined ? null : { kind: 'semantic', text: `Close in content to roles you worked or saved (similarity ${s.toFixed(2)})` };
    }
    case 'skills': {
      const skills = Array.isArray(ev.skills) ? (ev.skills as unknown[]).filter((s): s is string => typeof s === 'string') : [];
      return skills.length ? { kind: 'skill_overlap', text: `Uses skills from roles you worked or saved: ${skills.join(', ')}` } : null;
    }
    case 'company': {
      const company = str(ev.company);
      const count = num(ev.count);
      return company && count ? { kind: 'company', text: `You have worked or saved ${plural(count, 'role')} at ${company}` } : null;
    }
    case 'track_record': {
      const reached = num(ev.reached);
      const sub = num(ev.submitted);
      if (!reached || !sub) return null;
      const roles = Array.isArray(ev.roles) ? (ev.roles as unknown[]).filter((s): s is string => typeof s === 'string') : [];
      return {
        kind: 'track_record',
        text: `${reached} of your ${plural(sub, 'submission')} to similar roles reached the client${roles.length ? ` (${roles.join(', ')})` : ''}`,
      };
    }
    case 'preferences': {
      const m = Array.isArray(ev.matched) ? (ev.matched as unknown[]).filter((s): s is string => typeof s === 'string') : [];
      const pin = ev.pinned && typeof ev.pinned === 'object' ? (ev.pinned as Record<string, unknown>) : null;
      const met = pin ? num(pin.met) : undefined;
      const of = pin ? num(pin.of) : undefined;
      if (met && of) {
        // A pin is what the recruiter chose for this list, not something they told Squad: say so.
        const pinText = met === of ? (of === 1 ? 'Matches your pin' : `Matches all ${of} of your pins`) : `Matches ${met} of your ${of} pins`;
        return { kind: 'preference', text: m.length ? `${pinText}; also your stated preference: ${m.join(', ')}` : pinText };
      }
      return m.length ? { kind: 'preference', text: `Matches your stated preference: ${m.join(', ')}` } : null;
    }
    case 'popularity': {
      const recent = num(ev.recent);
      const days = num(ev.windowDays);
      return recent && days ? { kind: 'popularity', text: `Picked up by ${plural(recent, 'recruiter')} in the last ${days} days` } : null;
    }
    case 'saved': {
      if (ev.viaGoodMatch === true) return { kind: 'preference', text: 'You marked this a good match' };
      const at = str(ev.savedAt);
      const d = at ? new Date(at) : null;
      if (!d || Number.isNaN(d.getTime())) return { kind: 'preference', text: 'You saved this role' };
      return { kind: 'preference', text: `You saved this role on ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
    }
    default:
      return null; // comp is never shown as a reason
  }
}

export const buildReasons: ReasonBuilder = (contrib, evidence: GroupEvidence) => {
  const groups = (Object.entries(contrib) as [FeatureGroup, number][])
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1]);
  const out: Reason[] = [];
  for (const [g, c] of groups) {
    const r = build(g, evidence[g]);
    if (!r) continue;
    out.push({ kind: r.kind, text: r.text, contribution: c, evidence: evidence[g] });
    if (out.length === 3) break;
  }
  return out;
};
