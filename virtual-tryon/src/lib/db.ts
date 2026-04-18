import { neon } from '@neondatabase/serverless';

let _sql: ReturnType<typeof neon> | null = null;

export async function getSql() {
  if (!_sql) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL environment variable is not set');
    }
    _sql = neon(databaseUrl);
  }
  return _sql;
}
