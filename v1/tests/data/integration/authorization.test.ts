import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  captureError,
  createTestDb,
  expectDenied,
  loadSeed,
  type TestDb,
} from '../helpers/pglite'

const HARDENING = fileURLToPath(
  new URL('../../../supabase/migrations/20250101000200_c2_authz_hardening.sql', import.meta.url),
)

/**
 * 授权收回与字段完整性回归（对应 v1/docs/reviews/auth-data-implementation.md 的高/中项）。
 *
 * 这些用例在 PGlite 上真实执行 3 个迁移 + seed：班级成员关系与教师角色变化后，
 * 教师可见性必须当场收回；attempts.created_at / 提交初始状态 / 作业创建人由数据库决定。
 */

const TEACHER = 'a11ce000-0000-4000-8000-000000000001'
const STUDENT = 'a11ce000-0000-4000-8000-000000000002'
const OTHER_STUDENT = 'a11ce000-0000-4000-8000-000000000003'

const DEMO_CLASS = 'c1a55000-0000-4000-8000-000000000001'
const DEMO_ASSIGNMENT = 'a5519a00-0000-4000-8000-000000000001'
const SONG_1 = '5a9f0000-0000-4000-8000-000000000001'
const LEVEL_1 = '1e7e1000-0000-4000-8000-000000000001'
const ATTEMPT_STUDENT_1 = 'a7700000-0000-4000-8000-000000000001'
const ATTEMPT_STUDENT_17 = 'a7700000-0000-4000-8000-000000000002'
const TEACHER_OWN_ATTEMPT = 'a7700000-0000-4000-8000-0000000000c1'
const NEW_ATTEMPT_CLIENT_TIME = 'a7700000-0000-4000-8000-0000000000c2'
const NEW_ATTEMPT_TRUSTED_TIME = 'a7700000-0000-4000-8000-0000000000c3'

async function withSeededDb(fn: (testDb: TestDb) => Promise<void>): Promise<void> {
  const testDb = await createTestDb()
  try {
    await loadSeed(testDb)
    await fn(testDb)
  } finally {
    await testDb.close()
  }
}

async function removeMember(testDb: TestDb, classId: string, studentId: string): Promise<number> {
  return testDb.as(TEACHER, async () => {
    const result = await testDb.db.query(
      'delete from public.class_members where class_id = $1 and student_id = $2',
      [classId, studentId],
    )
    return result.affectedRows ?? 0
  })
}

async function teacherSees(testDb: TestDb) {
  return testDb.as(TEACHER, async () => {
    const attempts = await testDb.db.query<{ id: string }>('select id from public.attempts order by id')
    const submissions = await testDb.db.query<{ student_id: string }>(
      'select student_id from public.assignment_submissions order by student_id',
    )
    const profiles = await testDb.db.query<{ id: string }>('select id from public.profiles order by id')
    return {
      attempts: attempts.rows.map(row => row.id),
      submissions: submissions.rows.map(row => row.student_id),
      profiles: profiles.rows.map(row => row.id),
    }
  })
}

test('退班后教师立即失去已共享报告与提交的读取权，学生仍能读本人报告', async () => {
  await withSeededDb(async testDb => {
    const before = await teacherSees(testDb)
    assert.deepEqual(before.attempts, [ATTEMPT_STUDENT_17])
    assert.deepEqual(before.submissions, [STUDENT])
    assert.deepEqual(before.profiles.sort(), [TEACHER, STUDENT].sort())

    assert.equal(await removeMember(testDb, DEMO_CLASS, STUDENT), 1)

    const after = await teacherSees(testDb)
    assert.deepEqual(after.attempts, [], '退班后教师不能读到此前共享的报告')
    assert.deepEqual(after.submissions, [], '退班后教师不能读到提交记录')
    assert.deepEqual(after.profiles, [TEACHER], '退班后教师不能读到该学生资料')

    // 历史提交记录仍然存在（只是教师读不到），学生本人可以继续读自己的报告。
    const owner = await testDb.as(STUDENT, async () => {
      const attempts = await testDb.db.query<{ id: string }>(
        'select id from public.attempts order by created_at',
      )
      const submissions = await testDb.db.query<{ attempt_id: string }>(
        'select attempt_id from public.assignment_submissions',
      )
      return {
        attempts: attempts.rows.map(row => row.id),
        submissions: submissions.rows.map(row => row.attempt_id),
      }
    })
    assert.deepEqual(owner.attempts, [ATTEMPT_STUDENT_1, ATTEMPT_STUDENT_17])
    assert.deepEqual(owner.submissions, [ATTEMPT_STUDENT_17])

    const stillStored = await testDb.asTrusted(() =>
      testDb.db.query<{ n: number }>('select count(*)::int as n from public.assignment_submissions'),
    )
    assert.equal(stillStored.rows[0].n, 1)

    // 学生重新加入后，教师恢复读取（成员关系是按作业所属班级实时判定的）。
    await testDb.as(STUDENT, () => testDb.db.query(`select * from public.join_class('DEMO01')`))
    const rejoined = await teacherSees(testDb)
    assert.deepEqual(rejoined.attempts, [ATTEMPT_STUDENT_17])
    assert.deepEqual(rejoined.submissions, [STUDENT])
  })
})

test('同一位教师的另一个班不能代替原班成员关系', async () => {
  await withSeededDb(async testDb => {
    const created = await testDb.as(TEACHER, () =>
      testDb.db.query<{ id: string; join_code: string }>(
        `select id, join_code from public.create_class('第二课堂')`,
      ),
    )
    const secondClass = created.rows[0]

    assert.equal(await removeMember(testDb, DEMO_CLASS, STUDENT), 1)
    await testDb.as(STUDENT, () =>
      testDb.db.query('select * from public.join_class($1)', [secondClass.join_code]),
    )

    const member = await testDb.as(STUDENT, () =>
      testDb.db.query<{ class_id: string }>('select class_id from public.class_members'),
    )
    assert.deepEqual(member.rows.map(row => row.class_id), [secondClass.id])

    const visible = await teacherSees(testDb)
    // 教师在新班仍是该学生的教师，因此能读资料……
    assert.deepEqual(visible.profiles.sort(), [TEACHER, STUDENT].sort())
    // ……但原班的报告与提交必须按原班成员关系判定，不能被新班关系替代。
    assert.deepEqual(visible.attempts, [])
    assert.deepEqual(visible.submissions, [])
  })
})

test('教师角色被可信端撤销后，保留班级关联但立即失去教师读写权，本人记录仍可读', async () => {
  await withSeededDb(async testDb => {
    // 教师本人先有一条自己的练习记录（学生也会有的能力）。
    await testDb.as(TEACHER, () =>
      testDb.db.query(
        `insert into public.attempts (id, song_id, level_id, mode, score, pitch_pct, completeness)
         values ($1, $2, $3, 'follow', 77, 80, 100)`,
        [TEACHER_OWN_ATTEMPT, SONG_1, LEVEL_1],
      ),
    )

    const before = await teacherSees(testDb)
    assert.deepEqual(before.attempts.sort(), [ATTEMPT_STUDENT_17, TEACHER_OWN_ATTEMPT].sort())
    assert.deepEqual(before.submissions, [STUDENT])

    // 可信服务端把角色降级为学生；classes.teacher_id 保留（历史事实）。
    await testDb.asTrusted(() =>
      testDb.db.query(`update public.profiles set role = 'student' where id = $1`, [TEACHER]),
    )

    const historical = await testDb.asTrusted(() =>
      testDb.db.query<{ teacher_id: string }>(
        'select teacher_id from public.classes where id = $1',
        [DEMO_CLASS],
      ),
    )
    assert.equal(historical.rows[0].teacher_id, TEACHER)
    const role = await testDb.asTrusted(() =>
      testDb.db.query<{ role: string }>('select role::text as role from public.profiles where id = $1', [
        TEACHER,
      ]),
    )
    assert.equal(role.rows[0].role, 'student')

    const after = await teacherSees(testDb)
    assert.deepEqual(after.attempts, [TEACHER_OWN_ATTEMPT], '降级后只保留本人学习记录')
    assert.deepEqual(after.submissions, [])
    assert.deepEqual(after.profiles, [TEACHER])

    const denied = await testDb.as(TEACHER, async () => ({
      classes: await testDb.db.query<{ n: number }>('select count(*)::int as n from public.classes'),
      assignments: await testDb.db.query<{ n: number }>(
        'select count(*)::int as n from public.assignments',
      ),
      createClass: await captureError(() => testDb.db.query(`select * from public.create_class('越权')`)),
      rotate: await captureError(() =>
        testDb.db.query('select public.rotate_join_code($1)', [DEMO_CLASS]),
      ),
      removeMember: await testDb.db.query(
        'delete from public.class_members where class_id = $1 and student_id = $2',
        [DEMO_CLASS, STUDENT],
      ),
      patchAssignment: await testDb.db.query(
        `update public.assignments set title = '越权改名' where id = $1`,
        [DEMO_ASSIGNMENT],
      ),
    }))
    assert.equal(denied.classes.rows[0].n, 0)
    assert.equal(denied.assignments.rows[0].n, 0)
    assert.equal(denied.createClass.code, '42501')
    assert.equal(denied.rotate.code, '42501')
    assert.equal(denied.removeMember.affectedRows, 0)
    assert.equal(denied.patchAssignment.affectedRows, 0)

    // 成员关系没有被误删：教师降级不该改变班级历史。
    const member = await testDb.asTrusted(() =>
      testDb.db.query<{ n: number }>('select count(*)::int as n from public.class_members'),
    )
    assert.equal(member.rows[0].n, 1)

    // 本人资料仍可改。
    const rename = await testDb.as(TEACHER, () =>
      testDb.db.query('update public.profiles set name = $1 where id = $2', ['张老师（已降级）', TEACHER]),
    )
    assert.equal(rename.affectedRows, 1)
  })
})

test('attempts.created_at 由数据库时钟决定，客户端指定值被忽略', async () => {
  await withSeededDb(async testDb => {
    await testDb.as(STUDENT, () =>
      testDb.db.query(
        `insert into public.attempts (id, song_id, level_id, mode, score, pitch_pct, completeness, created_at)
         values ($1, $2, $3, 'follow', 80, 80, 80, '2000-01-01T00:00:00Z')`,
        [NEW_ATTEMPT_CLIENT_TIME, SONG_1, LEVEL_1],
      ),
    )

    const stored = await testDb.as(STUDENT, () =>
      testDb.db.query<{ fresh: boolean; created_at: string }>(
        `select abs(extract(epoch from (now() - created_at))) < 5 as fresh,
                created_at::text as created_at
         from public.attempts where id = $1`,
        [NEW_ATTEMPT_CLIENT_TIME],
      ),
    )
    assert.equal(stored.rows[0].fresh, true, `created_at 应来自数据库时钟，实际 ${stored.rows[0].created_at}`)

    // 可信服务端（seed / 回填）可以显式写入历史时间。
    await testDb.asTrusted(() =>
      testDb.db.query(
        `insert into public.attempts (id, user_id, song_id, level_id, mode, score, pitch_pct, completeness, created_at)
         values ($1, $2, $3, $4, 'follow', 80, 80, 80, '2020-01-02T03:04:05Z')`,
        [NEW_ATTEMPT_TRUSTED_TIME, STUDENT, SONG_1, LEVEL_1],
      ),
    )
    const backfilled = await testDb.asTrusted(() =>
      testDb.db.query<{ created_at: string }>(
        'select created_at::text as created_at from public.attempts where id = $1',
        [NEW_ATTEMPT_TRUSTED_TIME],
      ),
    )
    assert.match(backfilled.rows[0].created_at, /^2020-01-02/)
  })
})

test('作业提交的初始状态固定为 submitted；可信端才能改成 graded', async () => {
  await withSeededDb(async testDb => {
    const created = await testDb.as(TEACHER, () =>
      testDb.db.query<{ id: string }>(
        `insert into public.assignments (class_id, level_id, song_id, title)
         values ($1, $2, $3, '状态校验作业') returning id`,
        [DEMO_CLASS, LEVEL_1, SONG_1],
      ),
    )
    const assignmentId = created.rows[0].id

    await testDb.as(STUDENT, () =>
      testDb.db.query(
        `insert into public.assignment_submissions (assignment_id, attempt_id, status)
         values ($1, $2, 'graded')`,
        [assignmentId, ATTEMPT_STUDENT_1],
      ),
    )

    const stored = await testDb.as(STUDENT, () =>
      testDb.db.query<{ status: string }>(
        'select status from public.assignment_submissions where assignment_id = $1',
        [assignmentId],
      ),
    )
    assert.equal(stored.rows[0].status, 'submitted')

    const change = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query(
          `update public.assignment_submissions set status = 'graded' where assignment_id = $1`,
          [assignmentId],
        ),
      ),
    )
    assert.equal(change.code, '42501')

    const graded = await testDb.asTrusted(() =>
      testDb.db.query(`update public.assignment_submissions set status = 'graded' where assignment_id = $1`, [
        assignmentId,
      ]),
    )
    assert.equal(graded.affectedRows, 1)
  })
})

test('作业创建人不可变：首次写入校验归属，后续更新不能改写', async () => {
  await withSeededDb(async testDb => {
    const forged = await testDb.as(TEACHER, () =>
      captureError(() =>
        testDb.db.query(
          `insert into public.assignments (class_id, level_id, song_id, title, created_by)
           values ($1, $2, $3, '冒名作业', $4)`,
          [DEMO_CLASS, LEVEL_1, SONG_1, OTHER_STUDENT],
        ),
      ),
    )
    assert.ok(expectDenied(forged))

    const renamed = await testDb.as(TEACHER, () =>
      testDb.db.query(`update public.assignments set title = '改名作业' where id = $1`, [
        DEMO_ASSIGNMENT,
      ]),
    )
    assert.equal(renamed.affectedRows, 1)

    const rewrite = await testDb.as(TEACHER, () =>
      captureError(() =>
        testDb.db.query(`update public.assignments set created_by = $1 where id = $2`, [
          OTHER_STUDENT,
          DEMO_ASSIGNMENT,
        ]),
      ),
    )
    assert.equal(rewrite.code, '42501')
    assert.match(rewrite.message, /immutable/)

    const owner = await testDb.asTrusted(() =>
      testDb.db.query<{ created_by: string; title: string }>(
        'select created_by, title from public.assignments where id = $1',
        [DEMO_ASSIGNMENT],
      ),
    )
    assert.deepEqual(owner.rows[0], { created_by: TEACHER, title: '改名作业' })
  })
})

test('加固迁移可重复执行：在已有库上重放不自相矛盾，也不改变既有行为', async () => {
  await withSeededDb(async testDb => {
    const sql = readFileSync(HARDENING, 'utf8')

    // 模拟“已经应用过该迁移的本地库”再执行一次（前向迁移必须幂等）。
    await testDb.db.exec(sql)
    await testDb.db.exec(sql)

    const before = await teacherSees(testDb)
    assert.deepEqual(before.attempts, [ATTEMPT_STUDENT_17])
    assert.deepEqual(before.submissions, [STUDENT])

    assert.equal(await removeMember(testDb, DEMO_CLASS, STUDENT), 1)
    const after = await teacherSees(testDb)
    assert.deepEqual(after.attempts, [])
    assert.deepEqual(after.submissions, [])

    // 触发器没有被重复创建成双份：一次 insert 只产生一行、一个时间戳。
    const inserted = await testDb.as(STUDENT, () =>
      testDb.db.query(
        `insert into public.attempts (id, song_id, level_id, mode, score, pitch_pct, completeness)
         values ('a7700000-0000-4000-8000-0000000000d1', $1, $2, 'follow', 70, 70, 70)`,
        [SONG_1, LEVEL_1],
      ),
    )
    assert.equal(inserted.affectedRows, 1)
  })
})
