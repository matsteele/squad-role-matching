import { NextResponse } from 'next/server';
import { pinOptions } from '@/app/_data/pins';
import type { ApiError } from '@/app/_data/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const err = (error: string, status: number) => NextResponse.json<ApiError>({ error }, { status });

/** Values a recruiter can pin, per group, with the number of their open candidate roles each matches. */
export async function GET(req: Request) {
  const recruiterId = new URL(req.url).searchParams.get('recruiter');
  if (!recruiterId) return err('Missing query parameter: recruiter', 400);
  const body = await pinOptions(recruiterId);
  if (!body) return err(`Unknown recruiter: ${recruiterId}`, 404);
  return NextResponse.json(body);
}
