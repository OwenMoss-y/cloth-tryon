# 用户注册登录 + 历史记录实施计划

> **For agentic workers:** 使用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行此计划

**目标:** 实现用户注册/登录功能，记录历史生成记录，为积分体系做准备

**架构:** Next.js App Router + Neon PostgreSQL + HTTP-only Cookie Session

**技术栈:** bcryptjs密码加密、jose用于JWT、Neon Serverless PostgreSQL

---

## 文件结构

```
virtual-tryon/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   ├── register/route.ts    # 注册
│   │   │   │   ├── login/route.ts       # 登录
│   │   │   │   ├── logout/route.ts      # 登出
│   │   │   │   └── me/route.ts          # 当前用户
│   │   │   ├── history/route.ts         # 历史记录
│   │   │   └── tryon/route.ts          # 修改：关联用户
│   │   ├── login/page.tsx               # 登录页
│   │   ├── register/page.tsx           # 注册页
│   │   └── page.tsx                     # 修改：显示用户状态
│   ├── lib/
│   │   ├── db.ts                        # Neon 数据库连接
│   │   ├── auth.ts                      # 认证工具函数
│   │   └── types.ts                     # 类型定义
│   └── middleware.ts                    # 路由中间件
├── package.json                         # 添加依赖
└── .env.local                           # 数据库连接串
```

---

## 数据库设计

### users 表
| 字段 | 类型 | 说明 |
|------|------|------|
| id | uuid | 主键 |
| username | varchar(50) | 用户名，唯一 |
| password_hash | varchar(255) | bcrypt 加密后的密码 |
| credits | integer | 积分余额，默认 100 |
| created_at | timestamp | 创建时间 |
| updated_at | timestamp | 更新时间 |

### generation_history 表
| 字段 | 类型 | 说明 |
|------|------|------|
| id | uuid | 主键 |
| user_id | uuid | 外键关联 users |
| request_id | varchar(100) | 请求 ID |
| user_image | text | 本人图（base64 或 URL） |
| product_image | text | 商品图 |
| result_image | text | 生成结果图 URL |
| rating | integer | 用户评分 1-5 |
| created_at | timestamp | 创建时间 |

---

## Task 1: 安装依赖

**文件:** package.json

**安装:**
```bash
npm install bcryptjs jose @neondatabase/serverless
npm install -D @types/bcryptjs
```

- [ ] **Step 1: 添加依赖到 package.json**

```json
{
  "dependencies": {
    "bcryptjs": "^2.4.3",
    "jose": "^5.2.0",
    "@neondatabase/serverless": "^0.9.0"
  },
  "devDependencies": {
    "@types/bcryptjs": "^2.4.6"
  }
}
```

- [ ] **Step 2: 安装**

Run: `cd virtual-tryon && npm install`

---

## Task 2: 配置环境变量

**文件:** .env.local

- [ ] **Step 1: 添加环境变量**

```
DATABASE_URL=postgresql://user:password@your-neon-host.neon.tech/markitdown?sslmode=require
AUTH_SECRET=your-32-char-secret-key-here
```

---

## Task 3: 创建数据库连接

**文件:** src/lib/db.ts

- [ ] **Step 1: 创建数据库连接模块**

```typescript
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

export { sql };
```

---

## Task 4: 创建类型定义

**文件:** src/lib/types.ts

- [ ] **Step 1: 定义类型**

```typescript
export interface User {
  id: string;
  username: string;
  credits: number;
  created_at: Date;
}

export interface GenerationHistory {
  id: string;
  user_id: string;
  request_id: string;
  user_image: string;
  product_image: string;
  result_image: string;
  rating: number | null;
  created_at: Date;
}

export interface SessionUser {
  id: string;
  username: string;
  credits: number;
}
```

---

## Task 5: 创建认证工具函数

**文件:** src/lib/auth.ts

- [ ] **Step 1: 创建认证工具**

```typescript
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { sql } from './db';
import type { SessionUser } from './types';

const AUTH_COOKIE_NAME = 'session';
const secret = new TextEncoder().encode(process.env.AUTH_SECRET!);

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createToken(user: SessionUser): Promise<string> {
  return new SignJWT({ ...user })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret);
}

export async function verifyToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/'
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_COOKIE_NAME);
}
```

---

## Task 6: 初始化数据库表

**文件:** src/lib/db-init.ts

- [ ] **Step 1: 创建数据库初始化脚本**

```typescript
import { sql } from './db';

async function initDb() {
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      credits INTEGER DEFAULT 100,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS generation_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id),
      request_id VARCHAR(100) NOT NULL,
      user_image TEXT NOT NULL,
      product_image TEXT NOT NULL,
      result_image TEXT,
      rating INTEGER CHECK (rating >= 1 AND rating <= 5),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;

  console.log('Database initialized');
}

initDb().catch(console.error);
```

Run: `npx tsx src/lib/db-init.ts` (一次性执行)

---

## Task 7: 创建注册 API

**文件:** src/app/api/auth/register/route.ts

- [ ] **Step 1: 创建注册路由**

```typescript
import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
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

    const existing = await sql`SELECT id FROM users WHERE username = ${username}`;
    if (existing.length > 0) {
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

    const user = result[0];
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
```

---

## Task 8: 创建登录 API

**文件:** src/app/api/auth/login/route.ts

- [ ] **Step 1: 创建登录路由**

```typescript
import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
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

    const result = await sql`SELECT * FROM users WHERE username = ${username}`;
    if (result.length === 0) {
      return NextResponse.json(
        { success: false, error: 'INVALID_CREDENTIALS', message: '用户名或密码错误' },
        { status: 401 }
      );
    }

    const user = result[0];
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
```

---

## Task 9: 创建登出 API

**文件:** src/app/api/auth/logout/route.ts

- [ ] **Step 1: 创建登出路由**

```typescript
import { NextResponse } from 'next/server';
import { clearSession } from '@/lib/auth';

export async function POST() {
  await clearSession();
  return NextResponse.json({ success: true });
}
```

---

## Task 10: 获取当前用户 API

**文件:** src/app/api/auth/me/route.ts

- [ ] **Step 1: 创建获取当前用户路由**

```typescript
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { sql } from '@/lib/db';

export async function GET() {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ success: false, authenticated: false });
  }

  const result = await sql`SELECT credits FROM users WHERE id = ${session.id}`;
  const credits = result[0]?.credits ?? 0;

  return NextResponse.json({
    success: true,
    authenticated: true,
    user: { ...session, credits }
  });
}
```

---

## Task 11: 修改试穿 API（关联用户）

**文件:** src/app/api/tryon/route.ts

- [ ] **Step 1: 修改试穿 API 添加用户关联**

```typescript
import { v4 as uuidv4 } from 'uuid';
import { sql } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { VolcEngineService, extractBase64 } from '@/lib/volcengine';

export async function POST(request: Request) {
  const requestId = uuidv4();
  const startTime = Date.now();

  try {
    const session = await getSession();

    if (!session) {
      return Response.json({
        success: false,
        error: 'UNAUTHORIZED',
        message: '请先登录'
      }, { status: 401 });
    }

    const { userImage, productImage } = await request.json();

    if (!userImage || !productImage) {
      return Response.json({
        success: false,
        error: 'MISSING_IMAGE',
        message: '缺少本人图或商品图'
      }, { status: 400 });
    }

    const apiKey = process.env.VOLCENGINE_API_KEY;
    if (!apiKey) {
      return Response.json({
        success: false,
        error: 'API_KEY_MISSING',
        message: '火山引擎 API Key 未配置'
      }, { status: 500 });
    }

    const volcEngine = new VolcEngineService(apiKey);

    const result = await volcEngine.generateImage({
      images: [userImage, productImage],
      prompt: '虚拟试衣：把第二张图片中的服装换为第一张图片的人物身上，保持人物的原始姿势、脸部和体型，仅保留服装的款式、颜色和图案。风格真实自然，不要夸张或动漫化效果。',
      size: '2K',
      watermark: false
    });

    const duration = Date.now() - startTime;

    if (result.success) {
      await sql`
        INSERT INTO generation_history (user_id, request_id, user_image, product_image, result_image)
        VALUES (${session.id}, ${requestId}, ${userImage}, ${productImage}, ${result.imageUrl})
      `;

      return Response.json({
        success: true,
        requestId,
        image: result.imageUrl,
        duration
      });
    }

    return Response.json({
      success: false,
      error: result.error,
      message: result.message
    }, { status: 500 });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Tryon generation error:', errorMessage);

    return Response.json({
      success: false,
      error: 'GENERATION_ERROR',
      message: '图片生成失败'
    }, { status: 500 });
  }
}
```

---

## Task 12: 创建历史记录 API

**文件:** src/app/api/history/route.ts

- [ ] **Step 1: 创建历史记录路由**

```typescript
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { sql } from '@/lib/db';

export async function GET() {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ success: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const history = await sql`
    SELECT id, request_id, result_image, rating, created_at
    FROM generation_history
    WHERE user_id = ${session.id}
    ORDER BY created_at DESC
    LIMIT 50
  `;

  return NextResponse.json({ success: true, history });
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
```

---

## Task 13: 创建登录注册页面

**文件:** src/app/login/page.tsx

- [ ] **Step 1: 创建登录页面**

```tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json();

      if (data.success) {
        router.push('/');
        router.refresh();
      } else {
        setError(data.message || '登录失败');
      }
    } catch {
      setError('网络错误');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>登录</h1>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="用户名"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="密码"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
        <p>
          还没有账号？<a href="/register">注册</a>
        </p>
      </div>
    </div>
  );
}
```

---

## Task 14: 创建注册页面

**文件:** src/app/register/page.tsx

- [ ] **Step 1: 创建注册页面**

```tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('两次密码不一致');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json();

      if (data.success) {
        router.push('/');
        router.refresh();
      } else {
        setError(data.message || '注册失败');
      }
    } catch {
      setError('网络错误');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>注册</h1>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="用户名 (3-20字符)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="密码 (至少6字符)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="确认密码"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? '注册中...' : '注册'}
          </button>
        </form>
        <p>
          已有账号？<a href="/login">登录</a>
        </p>
      </div>
    </div>
  );
}
```

---

## Task 15: 修改主页面（显示用户状态）

**文件:** src/app/page.tsx

- [ ] **Step 1: 添加用户状态显示**

在 page.tsx 开头添加状态：
```typescript
const [user, setUser] = useState<{ id: string; username: string; credits: number } | null>(null);
```

添加获取用户信息：
```typescript
useEffect(() => {
  fetch('/api/auth/me')
    .then(res => res.json())
    .then(data => {
      if (data.authenticated) {
        setUser(data.user);
      }
    });
}, []);
```

添加登出函数：
```typescript
const handleLogout = async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  setUser(null);
  router.push('/login');
};
```

修改 Header：
```tsx
<header className="header">
  <div className="logo">虚拟试衣</div>
  {user ? (
    <div className="user-info">
      <span>{user.username}</span>
      <span>积分: {user.credits}</span>
      <button onClick={handleLogout}>退出</button>
    </div>
  ) : (
    <a href="/login">登录</a>
  )}
</header>
```

---

## Task 16: 添加页面样式

**文件:** src/app/globals.css

- [ ] **Step 1: 添加认证页面样式**

```css
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-secondary);
}

.auth-card {
  background: var(--white);
  padding: 48px;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  width: 100%;
  max-width: 400px;
}

.auth-card h1 {
  text-align: center;
  margin-bottom: 32px;
}

.auth-card form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.auth-card input {
  padding: 14px 16px;
  border: 1.5px solid var(--border);
  border-radius: var(--radius-md);
  font-size: 16px;
}

.auth-card input:focus {
  outline: none;
  border-color: var(--accent);
}

.auth-card button {
  padding: 14px;
  background: var(--text-primary);
  color: var(--white);
  border: none;
  border-radius: 100px;
  font-size: 16px;
  font-weight: 500;
  cursor: pointer;
}

.auth-card button:disabled {
  opacity: 0.6;
}

.auth-card p {
  text-align: center;
  margin-top: 24px;
  color: var(--text-secondary);
}

.auth-card .error {
  color: var(--error);
  font-size: 14px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 16px;
}

.user-info button {
  padding: 8px 16px;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  cursor: pointer;
}
```

---

## Task 17: 部署 Neon 数据库

- [ ] **Step 1: 创建 Neon 项目**
  1. 访问 https://neon.tech
  2. 注册/登录
  3. 创建新项目
  4. 复制连接串到 .env.local

- [ ] **Step 2: 执行数据库初始化**
```bash
cd virtual-tryon
npx tsx src/lib/db-init.ts
```

---

## 验证步骤

1. 访问 /register 注册新用户
2. 登录后应跳转到首页
3. Header 应显示用户名和积分
4. 上传图片生成试穿效果
5. 访问 /api/history 确认历史记录已保存

---

## 回滚方案

如需回滚，执行：
```bash
git checkout HEAD -- src/app/api/auth/
git checkout HEAD -- src/app/login/
git checkout HEAD -- src/app/register/
git checkout HEAD -- src/lib/auth.ts
git checkout HEAD -- src/lib/db.ts
rm src/lib/db-init.ts
```
