import { NextResponse } from 'next/server';
import { AS_OF, AS_OF_ISO } from '@/app/_data/config';
import { DEFAULT_RANKER, getRanker } from '@/app/_data/rankers';
import { goodMatchRoleIds, pinsFor, signalWeightsFor } from '@/app/_data/feedback';
import { getRecruiter } from '@/app/_data/recruiters';
import { candidateRoleIds, roleCards } from '@/app/_data/roles';
import type { ApiError, RankedRole, RankResponse } from '@/app/_data/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const err = (error: string, status: number) => NextResponse.json<ApiError>({ error }, { status });

export async function GET(req: Request) {
  const t0 = performance.now();
  const q = new URL(req.url).searchParams;
  const recruiterId = q.get('recruiter');
  const rankerName = q.get('ranker') ?? DEFAULT_RANKER;
  const limitRaw = Number(q.get('limit') ?? 20);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 20;

  if (!recruiterId) return err('Missing query parameter: recruiter', 400);
  const ranker = getRanker(rankerName);
  if (!ranker) return err(`Unknown ranker: ${rankerName}`, 400);
  const recruiter = await getRecruiter(recruiterId);
  if (!recruiter) return err(`Unknown recruiter: ${recruiterId}`, 404);

  const candidateIds = await candidateRoleIds(recruiterId, AS_OF);
  // Opt-in: the demo page passes feedback=1 so the recruiter's own starred roles count as history. Default is off.
  const good = q.get('feedback') === '1' ? await goodMatchRoleIds(recruiterId) : [];
  const pins = q.get('feedback') === '1' ? await pinsFor(recruiterId) : [];
  const signalWeights = q.get('feedback') === '1' ? await signalWeightsFor(recruiterId) : null;
  const scored = await ranker.rank(recruiterId, {
    asOf: AS_OF, candidateRoleIds: candidateIds,
    ...(good.length ? { goodMatchRoleIds: good } : {}), ...(pins.length ? { pins } : {}),
    ...(signalWeights ? { signalWeights } : {}),
  });
  // The Ranker contract does not promise an order, so sort here, as the eval harness does.
  // Roles meeting every pinned group come first (meetsPins is only set when pins were applied), each part in model order.
  const top = [...scored].sort((a, b) => Number(b.meetsPins === true) - Number(a.meetsPins === true) || b.score - a.score).slice(0, limit);
  const cards = await roleCards(top.map((s) => s.roleId), recruiterId);

  const results: RankedRole[] = [];
  top.forEach((s, i) => {
    const card = cards.get(s.roleId);
    if (!card) return;
    const reasons = [...s.reasons].sort((a, b) => b.contribution - a.contribution).slice(0, 3);
    results.push({ ...card, rank: i + 1, score: s.score, reasons, ...(s.signals ? { signals: s.signals } : {}), ...(s.pins ? { pins: s.pins, meetsPins: s.meetsPins === true } : {}) });
  });

  const body: RankResponse = {
    ranker: ranker.name,
    asOf: AS_OF_ISO,
    candidates: candidateIds.length,
    ...(good.length ? { goodMatchRoleIds: good } : {}),
    ...(pins.length && results.some((r) => r.pins) ? { pins } : {}),
    ...(signalWeights && results.some((r) => r.signals) ? { signalWeights } : {}),
    results,
    ms: Math.round(performance.now() - t0),
  };
  return NextResponse.json(body);
}
