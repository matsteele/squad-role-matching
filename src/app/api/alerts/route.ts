import { NextResponse } from 'next/server';
import { AS_OF_ISO } from '@/app/_data/config';
import { settingsKey, storedAlerts } from '@/app/_data/alertStore';
import { goodMatchRoleIds } from '@/app/_data/feedback';
import { rankFor, type RankedEntry } from '@/app/_data/rank';
import { getRanker } from '@/app/_data/rankers';
import { getRecruiter } from '@/app/_data/recruiters';
import { roleCards } from '@/app/_data/roles';
import type { ApiError } from '@/app/_data/types';
import { alertsAt, factsOf, rateText, WINDOW_DAYS, type AlertEvaluation, type AlertsResponse } from '@/matching/alerts';
import { passes } from '@/matching/choices';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Every alert the recruiter has set, evaluated with the level, choices and signal weights it was set with, whatever the recruiter's current ones are.
 * The list is ranked once per distinct settings, by the same function /api/rank uses, with the recruiter's current bookmarks.
 * An alert looks only at the roles that pass its own filters; weight factors only change the scores.
 */
export async function GET(req: Request) {
  const recruiterId = new URL(req.url).searchParams.get('recruiter');
  if (!recruiterId) return NextResponse.json<ApiError>({ error: 'Missing query parameter: recruiter' }, { status: 400 });
  const ranker = getRanker('hybrid');
  if (!ranker) return NextResponse.json<ApiError>({ error: 'Unknown ranker: hybrid' }, { status: 400 });
  if (!(await getRecruiter(recruiterId))) return NextResponse.json<ApiError>({ error: `Unknown recruiter: ${recruiterId}` }, { status: 404 });

  const alerts = await storedAlerts(recruiterId);
  const good = alerts.length ? await goodMatchRoleIds(recruiterId) : [];
  const lists = new Map<string, Promise<{ candidates: number; roles: RankedEntry[] }>>();
  const listFor = (a: (typeof alerts)[number]) => {
    const k = settingsKey(a);
    if (!lists.has(k)) lists.set(k, rankFor(recruiterId, { choices: a.choices, weights: a.weights, bookmarks: good }, ranker));
    return lists.get(k)!;
  };
  const ranked = await Promise.all(alerts.map(listFor));
  const kept = alerts.map((a, i) => ranked[i].roles.filter((r) => passes(r.verdicts, a.choices ?? {})));
  const cards = await roleCards([...new Set(kept.flatMap((r) => r.map((s) => s.roleId)))], recruiterId);

  const out: AlertEvaluation[] = alerts.map((a, i) => {
    const roles = kept[i].flatMap((s) => {
      const card = cards.get(s.roleId);
      return card ? [{ s, card, roleId: s.roleId, score: s.score, postedAt: card.postedAt }] : [];
    });
    const fired = alertsAt(roles, a.level, AS_OF_ISO).map((r) => {
      const reasons = [...r.s.reasons].sort((x, y) => y.contribution - x.contribution).slice(0, 3);
      return { roleId: r.roleId, title: r.card.title, company: r.card.company, postedAt: r.postedAt, score: r.score, facts: factsOf({ reasons, signals: r.s.signals as never }) };
    });
    const from = new Date(Date.parse(AS_OF_ISO) - WINDOW_DAYS * 86_400_000).toISOString();
    return {
      id: a.id, no: a.no, level: a.level, choices: a.choices, weights: a.weights,
      above: roles.filter((r) => r.score > a.level).length, total: roles.length,
      posted: roles.filter((r) => r.postedAt >= from && r.postedAt < AS_OF_ISO).length,
      rate: rateText(fired), fired,
    };
  });
  return NextResponse.json<AlertsResponse>({ recruiterId, asOf: AS_OF_ISO, alerts: out });
}
