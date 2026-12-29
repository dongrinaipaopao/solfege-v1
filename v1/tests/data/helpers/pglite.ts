import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const V1_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const MIGRATIONS = [
  'supabase/migrations/20250101000000_c2_schema.sql',
  'supabase/migrations/20250101000100_c2_rls.sql',
  // 授权/字段完整性加固：前向迁移，可重复执行。
  'supabase/migrations/20250101000200_c2_authz_hardening.sql',
]

/**
 * 用 PGlite（WASM Postgres）在本地隔离数据库里执行真实迁移与 seed。
 * 只补 Supabase 自带的 auth schema / 角色 / pgcrypto 函数，不改迁移 SQL。
 */
const SUPABASE_STUBS = `
  create schema auth;

  create table auth.users (
    instance_id uuid,
    id uuid primary key,
    aud text,
    role text,
    email text unique,
    encrypted_password text,
    email_confirmed_at timestamptz,
    raw_app_meta_data jsonb,
    raw_user_meta_data jsonb,
    created_at timestamptz,
    updated_at timestamptz,
    confirmation_token text,
    recovery_token text,
    email_change_token_new text,
    email_change text
  );

  create table auth.identities (
    id uuid primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    provider_id text not null,
    provider text not null,
    identity_data jsonb not null,
    last_sign_in_at timestamptz,
    created_at timestamptz,
    updated_at timestamptz,
    unique (provider_id, provider)
  );

  create function auth.uid()
  returns uuid
  language sql
  stable
  as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

  create role anon nologin;
  create role authenticated nologin;

  -- Supabase 的 pgcrypto 位于 extensions schema；PGlite 不自带，故只补函数签名。
  create schema extensions;
  create function extensions.gen_salt(text)
  returns text language sql immutable as $$ select 'test-salt' $$;
  create function extensions.crypt(text, text)
  returns text language sql immutable as $$ select 'test-password-hash' $$;
`

export interface TestDb {
  db: PGlite
  as<T>(userId: string, fn: () => Promise<T>): Promise<T>
  asAnon<T>(fn: () => Promise<T>): Promise<T>
  /** postgres 连接 + service_role claim：模拟可信服务端（仅测试用）。 */
  asTrusted<T>(fn: () => Promise<T>): Promise<T>
  close(): Promise<void>
}

async function setClaims(db: PGlite, sub: string, role: string): Promise<void> {
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false),
            set_config('request.jwt.claim.role', $2, false)`,
    [sub, role],
  )
}

export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite()
  await db.exec(SUPABASE_STUBS)
  for (const migration of MIGRATIONS) {
    await db.exec(readFileSync(`${V1_ROOT}/${migration}`, 'utf8'))
  }

  return {
    db,
    async as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
      await db.exec('reset role; set role authenticated;')
      await setClaims(db, userId, 'authenticated')
      try {
        return await fn()
      } finally {
        await db.exec('reset role;')
        await setClaims(db, '', '')
      }
    },
    async asAnon<T>(fn: () => Promise<T>): Promise<T> {
      await db.exec('reset role; set role anon;')
      await setClaims(db, '', 'anon')
      try {
        return await fn()
      } finally {
        await db.exec('reset role;')
        await setClaims(db, '', '')
      }
    },
    async asTrusted<T>(fn: () => Promise<T>): Promise<T> {
      await db.exec('reset role;')
      await setClaims(db, '', 'service_role')
      try {
        return await fn()
      } finally {
        await setClaims(db, '', '')
      }
    },
    async close() {
      await db.close()
    },
  }
}

/** seed.sql 原样执行（含 auth.users / auth.identities / profiles / 目录 / 演示数据）。 */
export async function loadSeed(testDb: TestDb): Promise<void> {
  await testDb.db.exec(readFileSync(`${V1_ROOT}/supabase/seed.sql`, 'utf8'))
}

export interface PgError {
  message: string
  code?: string
}

export async function captureError(fn: () => Promise<unknown>): Promise<PgError> {
  try {
    await fn()
  } catch (error) {
    const value = error as { message?: unknown; code?: unknown }
    return {
      message: typeof value.message === 'string' ? value.message : String(error),
      code: typeof value.code === 'string' ? value.code : undefined,
    }
  }
  throw new Error('expected the operation to fail, but it succeeded')
}

export function expectDenied(error: PgError): boolean {
  return (
    error.code === '42501' ||
    /permission denied|row-level security|violates row-level security/i.test(error.message)
  )
}
