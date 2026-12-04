import { NextResponse } from 'next/server';
import { getVersionInfo } from '@/lib/version';

// GET /api/version - which build is running: { version, commit, builtAt, environment }
export function GET() {
  return NextResponse.json(getVersionInfo(), { headers: { 'Cache-Control': 'no-store' } });
}
