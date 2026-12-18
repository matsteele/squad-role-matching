import { NextResponse } from 'next/server';
import { listRecruiters } from '@/app/_data/recruiters';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await listRecruiters());
}
