import { NextResponse } from 'next/server';
import { getRecruiter } from '@/app/_data/recruiters';
import type { ApiError } from '@/app/_data/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getRecruiter(id);
  if (!detail) return NextResponse.json<ApiError>({ error: `Unknown recruiter: ${id}` }, { status: 404 });
  return NextResponse.json(detail);
}
