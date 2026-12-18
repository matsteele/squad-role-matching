import { NextResponse } from 'next/server';
import { listRankers } from '@/app/_data/rankers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(listRankers());
}
