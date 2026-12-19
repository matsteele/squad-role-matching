import { NextResponse } from 'next/server';
import { DEFAULT_RANKER, getRanker } from '@/app/_data/rankers';
import { choicesFor } from '@/app/_data/choices';
import { goodMatchRoleIds, signalWeightsFor } from '@/app/_data/feedback';
import { rankFor } from '@/app/_data/rank';
import { getRecruiter } from '@/app/_data/recruiters';
import { roleCards } from '@/app/_data/roles';
import { AS_OF_ISO } from '@/app/_data/config';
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

  // Opt-in: the demo page passes feedback=1 so the recruiter's own starred roles, choices and signal weights count. Default is off.
  const fb = q.get('feedback') === '1';
  const good = fb ? await goodMatchRoleIds(recruiterId) : [];
  const choices = fb ? await choicesFor(recruiterId) : null;
  const signalWeights = fb ? await signalWeightsFor(recruiterId) : null;
  const ranked = await rankFor(recruiterId, { choices, weights: signalWeights, bookmarks: good }, ranker);
  const top = ranked.roles.slice(0, limit);
  const cards = await roleCards(top.map((s) => s.roleId), recruiterId);

  const results: RankedRole[] = [];
  for (const s of top) {
    const card = cards.get(s.roleId);
    if (!card) continue;
    results.push({ ...card, rank: s.rank, score: s.score, reasons: s.reasons, ...(s.signals ? { signals: s.signals } : {}), ...(s.verdicts ? { verdicts: s.verdicts } : {}) });
  }

  const body: RankResponse = {
    ranker: ranker.name,
    asOf: AS_OF_ISO,
    candidates: ranked.candidates,
    ...(good.length ? { goodMatchRoleIds: good } : {}),
    ...(choices && results.some((r) => r.verdicts) ? { choices } : {}),
    ...(signalWeights && results.some((r) => r.signals) ? { signalWeights } : {}),
    results,
    ms: Math.round(performance.now() - t0),
  };
  return NextResponse.json(body);
}
