import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { CATALOG_LEVELS, CATALOG_SONGS } from '../../../apps/web/src/data/catalog'
import { createTestDb, loadSeed } from '../helpers/pglite'

const V1_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const GENERATOR = `${V1_ROOT}/supabase/scripts/generate-seed.mjs`
const SEED = `${V1_ROOT}/supabase/seed.sql`

test('seed.sql 由 catalog 生成且没有漂移（生成器 --check）', () => {
  const output = execFileSync(process.execPath, [GENERATOR, '--check'], {
    encoding: 'utf8',
  })
  assert.match(output, /已是最新/)
})

test('seed.sql 覆盖全部稳定 ID，关卡按 index 顺序写入', () => {
  const sql = readFileSync(SEED, 'utf8')
  for (const song of CATALOG_SONGS) {
    assert.ok(sql.includes(song.id), `missing song ${song.legacyId}`)
  }
  for (const level of CATALOG_LEVELS) {
    assert.ok(sql.includes(level.id), `missing level ${level.index}`)
  }

  const positions = CATALOG_LEVELS.map(level => sql.indexOf(level.id))
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b),
    'levels 应按 index 1..20 顺序出现在 seed 中',
  )
})

test('seed 可重复执行：两次运行后数据计数完全一致', async () => {
  const testDb = await createTestDb()
  try {
    const counts = async () => {
      const result = await testDb.db.query<{ name: string; n: number }>(`
        select 'auth_users' as name, count(*)::int as n from auth.users
        union all select 'auth_identities', count(*)::int from auth.identities
        union all select 'profiles', count(*)::int from public.profiles
        union all select 'songs', count(*)::int from public.songs
        union all select 'levels', count(*)::int from public.levels
        union all select 'attempts', count(*)::int from public.attempts
        union all select 'classes', count(*)::int from public.classes
        union all select 'class_members', count(*)::int from public.class_members
        union all select 'assignments', count(*)::int from public.assignments
        union all select 'assignment_submissions', count(*)::int from public.assignment_submissions
        order by name
      `)
      return Object.fromEntries(result.rows.map(row => [row.name, row.n]))
    }

    await loadSeed(testDb)
    const first = await counts()
    await loadSeed(testDb)
    const second = await counts()

    assert.deepEqual(second, first)
    assert.deepEqual(first, {
      assignment_submissions: 1,
      assignments: 1,
      attempts: 3,
      auth_identities: 3,
      auth_users: 3,
      class_members: 1,
      classes: 1,
      levels: 20,
      profiles: 3,
      songs: 29,
    })
  } finally {
    await testDb.close()
  }
})

test('seed 数据满足角色/授权约束，且 20 关 index 唯一连续', async () => {
  const testDb = await createTestDb()
  try {
    await loadSeed(testDb)

    const roles = await testDb.asTrusted(() =>
      testDb.db.query<{ role: string; n: number }>(
        'select role::text, count(*)::int as n from public.profiles group by role order by role',
      ),
    )
    assert.deepEqual(roles.rows, [
      { role: 'student', n: 2 },
      { role: 'teacher', n: 1 },
    ])

    const licenses = await testDb.asTrusted(() =>
      testDb.db.query<{ license: string; n: number }>(
        `select license, count(*)::int as n from public.songs
         where license_note = '' or source_ref = '' group by license`,
      ),
    )
    assert.deepEqual(licenses.rows, [])

    const indexes = await testDb.asTrusted(() =>
      testDb.db.query<{ index: number }>(
        'select "index" from public.levels order by "index"',
      ),
    )
    assert.deepEqual(
      indexes.rows.map(row => row.index),
      Array.from({ length: 20 }, (_, i) => i + 1),
    )

    const publicDomain = await testDb.asTrusted(() =>
      testDb.db.query<{ n: number }>(
        `select count(*)::int as n from public.songs where license = 'public-domain'`,
      ),
    )
    assert.equal(publicDomain.rows[0].n, 5)
  } finally {
    await testDb.close()
  }
})
