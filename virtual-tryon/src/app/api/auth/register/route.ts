import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { hashPassword, createToken, setSessionCookie } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const { username, password } = await request.json();

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: 'MISSING_PARAMS', message: '请填写用户名和密码' },
        { status: 400 }
      );
    }

    if (username.length < 3 || username.length > 20) {
      return NextResponse.json(
        { success: false, error: 'INVALID_USERNAME', message: '用户名需要 3-20 个字符' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'INVALID_PASSWORD', message: '密码至少 6 个字符' },
        { status: 400 }
      );
    }

    const sql = await getSql();
    const existing = await sql`SELECT id FROM users WHERE username = ${username}`;
    const existingRows = Array.isArray(existing) ? existing : [];
    if (existingRows.length > 0) {
      return NextResponse.json(
        { success: false, error: 'USERNAME_EXISTS', message: '用户名已存在' },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const result = await sql`
      INSERT INTO users (username, password_hash, credits)
      VALUES (${username}, ${passwordHash}, 100)
      RETURNING id, username, credits
    `;

    const rows = Array.isArray(result) ? result : [];
    const user = (rows[0] as unknown) as { id: string; username: string; credits: number } | undefined;
    if (!user) {
      throw new Error('Failed to create user');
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
    console.error('Register error:', error);
    return NextResponse.json(
      { success: false, error: 'SERVER_ERROR', message: '服务器错误' },
      { status: 500 }
    );
  }
}
