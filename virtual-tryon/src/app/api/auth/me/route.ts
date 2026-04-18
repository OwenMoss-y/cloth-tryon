import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getSql } from '@/lib/db';

export async function GET() {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ success: false, authenticated: false });
  }

  const sql = await getSql();
  const result = await sql`SELECT credits FROM users WHERE id = ${session.id}`;

  const rows = Array.isArray(result) ? result : [];
  const credits = (rows[0] as { credits: number } | undefined)?.credits ?? 0;

  return NextResponse.json({
    success: true,
    authenticated: true,
    user: { ...session, credits }
  });
}
