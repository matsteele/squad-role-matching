'use client';
import Box from '@mui/material/Box';
import type { GroupSignal, RankedRole } from '@/app/_data/types';

/** 3 strong, 2 typical, 1 weak, 0 none (a true zero), null no data. */
export type Level = 3 | 2 | 1 | 0 | null;
export const WORD: Record<number, string> = { 3: 'Strong', 2: 'Typical', 1: 'Weak', 0: 'None' };
export const wordOf = (l: Level) => (l === null ? 'No data yet' : WORD[l]);

export type FitGroup = 'semantic' | 'skills' | 'track_record' | 'preferences' | 'company';
export const FIT_GROUPS: { key: FitGroup; label: string }[] = [
  { key: 'semantic', label: 'Similar work' },
  { key: 'skills', label: 'Skills' },
  { key: 'track_record', label: 'Your record' },
  { key: 'preferences', label: 'Preferences' },
  { key: 'company', label: 'Company' },
];

/** The one plain question the popover asks about each fact (Yes saves `right`, No saves `not_right`). Company asks only when the fact states past roles there. */
export const QUESTIONS: Record<FitGroup, string> = {
  semantic: 'Is this close to the work you do?',
  skills: 'Do you recruit for these skills?',
  track_record: 'Is this record correct?',
  preferences: 'Are these still your preferences?',
  company: 'Have you worked with this company?',
};

const ZERO_IS_NONE: FitGroup[] = ['skills', 'preferences', 'company'];

const num = (v: unknown) => (typeof v === 'number' ? v : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export interface Fit {
  group: FitGroup;
  label: string;
  level: Level;
  /** Short fact for the strip. */
  short: string;
  /** Evidence sentence for the expanded row. */
  text: string;
  chips?: { name: string; on: boolean }[];
  /** True when the row states something from the recruiter's history or preferences. */
  stated: boolean;
}

export function fitOf(role: RankedRole, group: FitGroup, label: string, historyRoles: number): Fit {
  const sig: GroupSignal | undefined = role.signals?.[group];
  const ev = sig?.evidence ?? {};
  const dt = sig?.detail ?? {};
  const value = sig?.fact?.value ?? null;
  const pct = sig?.fact?.percentile ?? null;
  const base = { group, label, chips: undefined as Fit['chips'] };
  const lvl = (hasData: boolean): Level => {
    if (!hasData || value === null || pct === null) return null;
    if (value === 0 && ZERO_IS_NONE.includes(group)) return 0;
    return pct >= 67 ? 3 : pct >= 33 ? 2 : 1;
  };
  const none = (text: string): Fit => ({ ...base, level: null, short: 'No data yet', text, stated: false });
  const mk = (level: Level, short: string, text: string, chips?: Fit['chips']): Fit => ({
    ...base, level, short, text, chips, stated: level === 3 || level === 2 || level === 1,
  });

  if (group === 'semantic') {
    const title = str(ev.title);
    if (lvl(!!title) === null) return none('We have no past role to compare this one with yet.');
    const co = str(ev.company);
    const marked = ev.viaGoodMatch === true;
    return mk(lvl(true), co ? `${title}, ${co}` : title, `${title}${co ? ` at ${co}` : ''}. ${marked ? 'You bookmarked this.' : 'The closest role you have worked.'}`);
  }
  if (group === 'skills') {
    const matched = (dt.matched as string[] | undefined) ?? [];
    const unmatched = (dt.unmatched as string[] | undefined) ?? [];
    const of = num(dt.of);
    const level = lvl(of > 0);
    if (level === null) return none(of === 0 && sig?.available === false && historyRoles > 0 ? 'This role lists no skills.' : 'You have no history to compare skills with yet.');
    const viaMarked = num(dt.viaMarked);
    const verb = viaMarked > 0 ? 'worked or bookmarked' : 'worked';
    const text =
      matched.length === 0
        ? `None of the ${of} listed skills are ones you have worked.`
        : `${matched.length} of ${of} listed ${of === 1 ? 'skill is one' : 'skills are ones'} you have ${verb}.`;
    return mk(level, viaMarked > 0 ? `${matched.length} of ${of} known` : `${matched.length} of ${of} worked`, text, [
      ...matched.map((name) => ({ name, on: true })),
      ...(unmatched.length ? [{ name: `${unmatched.length} new to you`, on: false }] : []),
    ]);
  }
  if (group === 'track_record') {
    const reached = num(ev.reached);
    const submitted = num(ev.submitted);
    if (lvl(submitted > 0) === null) return none('You have no submissions to roles like this yet.');
    // With submissions but none reaching the client the mark is Weak, whatever the smoothed rate says.
    const level = reached === 0 ? (1 as Level) : lvl(true);
    return mk(level, `${reached} of ${submitted} reached client`, `${reached} of your ${submitted} ${submitted === 1 ? 'submission' : 'submissions'} to similar roles reached the client.`);
  }
  if (group === 'preferences') {
    const stated = (dt.stated as string[] | undefined) ?? [];
    const matched = (dt.matched as string[] | undefined) ?? [];
    const pinned = (dt.pinned as string[] | undefined) ?? [];
    const pinMet = (dt.pinnedMatched as string[] | undefined) ?? [];
    if (lvl(stated.length > 0 || pinned.length > 0) === null) return none('You have not told Squad your preferences.');
    const noun = (n: number, one: string, many: string) => (n === 1 ? one : many);
    const parts: string[] = [];
    if (pinned.length) parts.push(`Matches ${pinMet.length} of your ${pinned.length} ${noun(pinned.length, 'weight factor', 'weight factors')}.`);
    if (stated.length) parts.push(`Matches ${matched.filter((m) => stated.includes(m)).length} of your ${stated.length} stated ${noun(stated.length, 'preference', 'preferences')}.`);
    const shorts: string[] = [];
    if (pinned.length) shorts.push(`${pinMet.length} of ${pinned.length} ${noun(pinned.length, 'weight factor', 'weight factors')}`);
    if (stated.length) shorts.push(`${matched.filter((m) => stated.includes(m)).length} of ${stated.length} stated`);
    const fit = mk(
      lvl(true),
      shorts.join(', '),
      parts.join(' '),
      [
        ...pinned.map((name) => ({ name: `Weight factor: ${name}`, on: pinMet.includes(name) })),
        ...stated.map((name) => ({ name, on: matched.includes(name) })),
      ],
    );
    // The question asks about stated preferences; a weight factor the recruiter just set needs no verdict.
    return stated.length === 0 ? { ...fit, stated: false } : fit;
  }
  // company
  const n = num(dt.pastRoles);
  const k = num(dt.markedRoles);
  const co = str(dt.company) || role.company;
  if (historyRoles === 0 && k === 0) return none(`You have no history to compare ${co} with yet.`);
  if (sig?.available === false && k === 0) return none(`You have no history to compare ${co} with yet.`);
  if (n === 0 && k === 0) return { ...base, level: 0, short: 'None', stated: false, text: `You have not worked with ${co}.` };
  const titles = (dt.titles as string[] | undefined) ?? [];
  const mtitles = (dt.markedTitles as string[] | undefined) ?? [];
  const parts: string[] = [];
  if (n > 0) parts.push(`${n} past ${n === 1 ? 'role' : 'roles'} at ${co}${titles.length ? `: ${titles.join(', ')}` : ''}.`);
  if (k > 0) parts.push(`You bookmarked ${k} ${k === 1 ? 'role' : 'roles'} at ${co}${mtitles.length ? `: ${mtitles.join(', ')}` : ''}.`);
  const fit = mk(lvl(true), n > 0 ? `${n} past ${n === 1 ? 'role' : 'roles'} here` : `${k} bookmarked here`, parts.join(' '));
  // The question speaks of past roles, so it is asked only when the fact states some (not for a bookmark alone).
  return n > 0 ? fit : { ...fit, stated: false };
}

const EDGE = '#8A93A3';
const PRI = '#6B3BF5';

/** Three segments, or one thin dashed outline when there is no data. */
export function Mark({ level, label }: { level: Level; label: string }) {
  const name = `${label}: ${wordOf(level)}`;
  if (level === null) {
    return <Box role="img" aria-label={name} title={name} sx={{ display: 'inline-block', width: 40, height: 10, border: `1px dashed ${EDGE}`, borderRadius: '3px', flex: 'none', verticalAlign: 'middle' }} />;
  }
  return (
    <Box role="img" aria-label={name} title={name} sx={{ display: 'inline-flex', gap: '2px', flex: 'none', verticalAlign: 'middle' }}>
      {[1, 2, 3].map((i) => (
        <Box key={i} component="i" sx={{ width: 12, height: 8, borderRadius: '2px', border: `1px solid ${i <= level ? PRI : EDGE}`, bgcolor: i <= level ? PRI : '#fff' }} />
      ))}
    </Box>
  );
}
