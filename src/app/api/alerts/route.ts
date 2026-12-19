import { NextResponse } from 'next/server';
import { AS_OF, AS_OF_ISO } from '@/app/_data/config';
import { choicesToPins, settingsKey, storedAlerts } from '@/app/_data/alertStore';
import { goodMatchRoleIds } from '@/app/_data/feedback';
import { rankWith, type RankedList } from '@/app/_data/rankList';
import { getRanker } from '@/app/_data/rankers';
import { getRecruiter } from '@/app/_data/recruiters';
import { candidateRoleIds, roleCards } from '@/app/_data/roles';
import type { ApiError } from '@/app/_data/types';
import { alertsAt, factsOf, rateText, type AlertEvaluation, type AlertsResponse } from '@/matching/alerts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The page asks for the whole list in one go; an alert is evaluated on the same list. */
const LIMIT = 100;

/**
 * Every alert the recruiter has set, evaluated with the level, choices and signal weights it was set with, whatever the recruiter's current ones are.
 * The list is ranked once per distinct choices and weights, by the same function /api/rank uses, with the recruiter's current bookmarks.
 */
export async function GET(req: Request) {
  const recruiterId = new URL(req.url).searchParams.get('recruiter');
  if (!recruiterId) return NextResponse.json<ApiError>({ error: 'Missing query parameter: recruiter' }, { status: 400 });
  const ranker = getRanker('hybrid');
  if (!ranker) return NextResponse.json<ApiError>({ error: 'Unknown ranker: hybrid' }, { status: 400 });
  if (!(await getRecruiter(recruiterId))) return NextResponse.json<ApiError>({ error: `Unknown recruiter: ${recruiterId}` }, { status: 404 });

  const alerts = await storedAlerts(recruiterId);
  const [candidateIds, good] = alerts.length ? await Promise.all([candidateRoleIds(recruiterId, AS_OF), goodMatchRoleIds(recruiterId)]) : [[], []];
  const lists = new Map<string, Promise<RankedList>>();
  const listFor = (a: (typeof alerts)[number]) => {
    const k = settingsKey(a);
    if (!lists.has(k)) lists.set(k, rankWith(ranker, recruiterId, { feedback: true, limit: LIMIT, pins: choicesToPins(a.choices), signalWeights: a.weights, candidateIds, good }));
    return lists.get(k)!;
  };
  const ranked = await Promise.all(alerts.map(listFor));
  const cards = await roleCards([...new Set(ranked.flatMap((r) => r.top.map((s) => s.roleId)))], recruiterId);

  const out: AlertEvaluation[] = alerts.map((a, i) => {
    const { top, pins } = ranked[i];
    const pinned = pins.length > 0;
    const roles = top.flatMap((s) => {
      const card = cards.get(s.roleId);
      return card ? [{ s, card, roleId: s.roleId, score: s.score, postedAt: card.postedAt, passes: s.meetsPins === true }] : [];
    });
    const fired = alertsAt(roles, a.level, AS_OF_ISO, pinned).map((r) => {
      const reasons = [...r.s.reasons].sort((x, y) => y.contribution - x.contribution).slice(0, 3);
      return { roleId: r.roleId, title: r.card.title, company: r.card.company, postedAt: r.postedAt, score: r.score, facts: factsOf({ reasons, signals: r.s.signals as never }) };
    });
    const above = roles.filter((r) => r.score > a.level);
    return {
      id: a.id, no: a.no, level: a.level, choices: a.choices, weights: a.weights,
      above: above.length, total: roles.length, aboveMeeting: pinned ? above.filter((r) => r.passes).length : above.length,
      rate: rateText(fired), fired,
    };
  });
  return NextResponse.json<AlertsResponse>({ recruiterId, asOf: AS_OF_ISO, alerts: out });
}
