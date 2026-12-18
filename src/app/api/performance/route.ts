import { NextResponse } from 'next/server';
import { getPerformance } from '@/app/_data/performance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await getPerformance());
}
