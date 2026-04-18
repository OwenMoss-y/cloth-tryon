import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { verifyPassword, createToken, setSessionCookie } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const { username, password } = await request.json();

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: 'MISSING_PARAMS', message: '请填写用户名和密码' },
        { status: 400 }
      );
    }

    const sql = await getSql();
    const result = await sql`SELECT * FROM users WHERE username = ${username}`;

    const rows = Array.isArray(result) ? result : [];
    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'INVALID_CREDENTIALS', message: '用户名或密码错误' },
        { status: 401 }
      );
    }

    const user = rows[0] as { id: string; username: string; password_hash: string; credits: number };
    const valid = await verifyPassword(password, user.password_hash);

    if (!valid) {
      return NextResponse.json(
        { success: false, error: 'INVALID_CREDENTIALS', message: '用户名或密码错误' },
        { status: 401 }
      );
    }

    const token = await createToken({
      id: user.id,
      username: user.username,
      credits: user.credits
    });

    await setSessionCookie(token);

    return NextResponse.json({
      success: true,
      user: { id: user.id, username: user.username, credits: user.credits }
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { success: false, error: 'SERVER_ERROR', message: '服务器错误' },
      { status: 500 }
    );
  }
}
