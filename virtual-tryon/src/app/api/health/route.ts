import { NextResponse } from 'next/server';

const VOLCENGINE_MODEL = 'doubao-seedream-5.0-lite';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    model: VOLCENGINE_MODEL
  });
}
