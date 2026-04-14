import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getSql } from '@/lib/db';

export async function GET() {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ success: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const sql = await getSql();
  const history = await sql`
    SELECT id, request_id, result_image, rating, created_at
    FROM generation_history
    WHERE user_id = ${session.id}
    ORDER BY created_at DESC
    LIMIT 50
  `;

  return NextResponse.json({ success: true, history: history as unknown[] });
}

export async function POST(request: Request) {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ success: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const { historyId, rating } = await request.json();

    if (!historyId || !rating) {
      return NextResponse.json({ success: false, error: 'MISSING_PARAMS' }, { status: 400 });
    }

    if (rating < 1 || rating > 5) {
      return NextResponse.json({ success: false, error: 'INVALID_RATING' }, { status: 400 });
    }

    const sql = await getSql();
    await sql`
      UPDATE generation_history
      SET rating = ${rating}
      WHERE id = ${historyId} AND user_id = ${session.id}
    `;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Rating error:', error);
    return NextResponse.json({ success: false, error: 'SERVER_ERROR' }, { status: 500 });
  }
}
