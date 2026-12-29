import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  captureError,
  createTestDb,
  expectDenied,
  loadSeed,
  type TestDb,
} from '../helpers/pglite'

const TEACHER = 'a11ce000-0000-4000-8000-000000000001'
const STUDENT = 'a11ce000-0000-4000-8000-000000000002'
const OTHER_STUDENT = 'a11ce000-0000-4000-8000-000000000003'
const SECOND_TEACHER = 'a11ce000-0000-4000-8000-0000000000f1'

const DEMO_CLASS = 'c1a55000-0000-4000-8000-000000000001'
const DEMO_ASSIGNMENT = 'a5519a00-0000-4000-8000-000000000001'
const SONG_1 = '5a9f0000-0000-4000-8000-000000000001'
const SONG_2 = '5a9f0000-0000-4000-8000-000000000002'
const LEVEL_1 = '1e7e1000-0000-4000-8000-000000000001'
const LEVEL_2 = '1e7e1000-0000-4000-8000-000000000002'
const ATTEMPT_STUDENT_1 = 'a7700000-0000-4000-8000-000000000001'
const ATTEMPT_STUDENT_17 = 'a7700000-0000-4000-8000-000000000002'
const ATTEMPT_OTHER_1 = 'a7700000-0000-4000-8000-000000000003'
const NEW_ATTEMPT = 'a7700000-0000-4000-8000-0000000000aa'
const NEW_ATTEMPT_2 = 'a7700000-0000-4000-8000-0000000000bb'

async function withSeededDb(fn: (testDb: TestDb) => Promise<void>): Promise<void> {
  const testDb = await createTestDb()
  try {
    await loadSeed(testDb)
    await fn(testDb)
  } finally {
    await testDb.close()
  }
}

async function addTeacher(testDb: TestDb, id: string): Promise<void> {
  await testDb.asTrusted(() =>
    testDb.db.query(
      `insert into auth.users (id, email, raw_user_meta_data)
       values ($1, $2, '{"name":"第二位教师"}')`,
      [id, `${id}@demo.local`],
    ),
  )
  await testDb.asTrusted(() =>
    testDb.db.query(`update public.profiles set role = 'teacher' where id = $1`, [id]),
  )
}

test('匿名只读题库：29 首 / 20 关，attempts 无权限', async () => {
  await withSeededDb(async testDb => {
    const songs = await testDb.asAnon(() =>
      testDb.db.query<{ n: number }>('select count(*)::int as n from public.songs'),
    )
    assert.equal(songs.rows[0].n, 29)

    const levels = await testDb.asAnon(() =>
      testDb.db.query<{ index: number }>('select "index" from public.levels order by "index"'),
    )
    assert.deepEqual(
      levels.rows.map(row => row.index),
      Array.from({ length: 20 }, (_, i) => i + 1),
    )

    const denied = await testDb.asAnon(() =>
      captureError(() => testDb.db.query('select * from public.attempts')),
    )
    assert.ok(expectDenied(denied))
  })
})

test('学生报告隔离：只能读自己的记录，看不到其他学生', async () => {
  await withSeededDb(async testDb => {
    const mine = await testDb.as(STUDENT, () =>
      testDb.db.query<{ id: string }>('select id from public.attempts order by created_at'),
    )
    assert.deepEqual(mine.rows.map(row => row.id), [ATTEMPT_STUDENT_1, ATTEMPT_STUDENT_17])

    const other = await testDb.as(OTHER_STUDENT, () =>
      testDb.db.query<{ id: string }>('select id from public.attempts order by created_at'),
    )
    assert.deepEqual(other.rows.map(row => row.id), [ATTEMPT_OTHER_1])

    const byId = await testDb.as(STUDENT, () =>
      testDb.db.query('select id from public.attempts where id = $1', [ATTEMPT_OTHER_1]),
    )
    assert.equal(byId.rows.length, 0)
  })
})

test('学生资料隔离：只能读本人 profile，读不到同学/教师', async () => {
  await withSeededDb(async testDb => {
    const mine = await testDb.as(STUDENT, () =>
      testDb.db.query<{ id: string }>('select id from public.profiles'),
    )
    assert.deepEqual(mine.rows.map(row => row.id), [STUDENT])

    const teacher = await testDb.as(STUDENT, () =>
      testDb.db.query('select id from public.profiles where id = $1', [TEACHER]),
    )
    assert.equal(teacher.rows.length, 0)

    const other = await testDb.as(STUDENT, () =>
      testDb.db.query('select id from public.profiles where id = $1', [OTHER_STUDENT]),
    )
    assert.equal(other.rows.length, 0)
  })
})

test('教师只读本班学生：看得到李同学与其已提交作业，看不到王同学与自由练习', async () => {
  await withSeededDb(async testDb => {
    const profiles = await testDb.as(TEACHER, () =>
      testDb.db.query<{ id: string }>('select id from public.profiles order by id'),
    )
    assert.deepEqual(profiles.rows.map(row => row.id).sort(), [TEACHER, STUDENT].sort())

    const attempts = await testDb.as(TEACHER, () =>
      testDb.db.query<{ id: string }>('select id from public.attempts order by created_at'),
    )
    assert.deepEqual(attempts.rows.map(row => row.id), [ATTEMPT_STUDENT_17])

    const otherAttempt = await testDb.as(TEACHER, () =>
      testDb.db.query('select id from public.attempts where id = $1', [ATTEMPT_OTHER_1]),
    )
    assert.equal(otherAttempt.rows.length, 0)

    const freePractice = await testDb.as(TEACHER, () =>
      testDb.db.query('select id from public.attempts where id = $1', [ATTEMPT_STUDENT_1]),
    )
    assert.equal(freePractice.rows.length, 0)

    const otherProfile = await testDb.as(TEACHER, () =>
      testDb.db.query('select id from public.profiles where id = $1', [OTHER_STUDENT]),
    )
    assert.equal(otherProfile.rows.length, 0)
  })
})

test('跨用户写入被 RLS 拒绝；本人的 user_id 由 auth.uid() 默认写入', async () => {
  await withSeededDb(async testDb => {
    const crossWrite = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query(
          `insert into public.attempts (id, user_id, song_id, level_id, mode, score, pitch_pct, completeness)
           values ($1, $2, $3, $4, 'follow', 80, 80, 80)`,
          [NEW_ATTEMPT, OTHER_STUDENT, SONG_1, LEVEL_1],
        ),
      ),
    )
    assert.ok(expectDenied(crossWrite))

    const ownWrite = await testDb.as(STUDENT, () =>
      testDb.db.query(
        `insert into public.attempts (id, song_id, level_id, mode, score, pitch_pct, completeness)
         values ($1, $2, $3, 'follow', 80, 80, 80)`,
        [NEW_ATTEMPT, SONG_1, LEVEL_1],
      ),
    )
    assert.equal(ownWrite.affectedRows, 1)

    const saved = await testDb.as(STUDENT, () =>
      testDb.db.query<{ user_id: string }>(
        'select user_id from public.attempts where id = $1',
        [NEW_ATTEMPT],
      ),
    )
    assert.equal(saved.rows[0].user_id, STUDENT)
  })
})

test('关卡与曲目不匹配 / 未知关卡被复合外键拒绝', async () => {
  await withSeededDb(async testDb => {
    const mismatch = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query(
          `insert into public.attempts (id, song_id, level_id, mode, score, pitch_pct, completeness)
           values ($1, $2, $3, 'follow', 80, 80, 80)`,
          [NEW_ATTEMPT, SONG_2, LEVEL_1],
        ),
      ),
    )
    assert.equal(mismatch.code, '23503')

    const unknownLevel = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query(
          `insert into public.attempts (id, song_id, level_id, mode, score, pitch_pct, completeness)
           values ($1, $2, $3, 'follow', 80, 80, 80)`,
          [NEW_ATTEMPT_2, SONG_1, '1e7e1000-0000-4000-8000-0000000000ff'],
        ),
      ),
    )
    assert.equal(unknownLevel.code, '23503')
  })
})

test('重复提交同一 attempt id：主键冲突（23505）', async () => {
  await withSeededDb(async testDb => {
    const insert = () =>
      testDb.as(STUDENT, () =>
        testDb.db.query(
          `insert into public.attempts (id, song_id, level_id, mode, score, pitch_pct, completeness)
           values ($1, $2, $3, 'follow', 80, 80, 80)`,
          [NEW_ATTEMPT, SONG_1, LEVEL_1],
        ),
      )
    await insert()
    const duplicate = await testDb.as(STUDENT, () => captureError(insert))
    assert.equal(duplicate.code, '23505')
  })
})

test('报告不可改/不可删：学生没有 update/delete 权限', async () => {
  await withSeededDb(async testDb => {
    const update = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query('update public.attempts set score = 100 where id = $1', [
          ATTEMPT_STUDENT_1,
        ]),
      ),
    )
    assert.ok(expectDenied(update))

    const remove = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query('delete from public.attempts where id = $1', [ATTEMPT_STUDENT_1]),
      ),
    )
    assert.ok(expectDenied(remove))
  })
})

test('班级边界：学生只读自己班级；其他班学生看不到作业/成员', async () => {
  await withSeededDb(async testDb => {
    const classes = await testDb.as(STUDENT, () =>
      testDb.db.query<{ id: string }>('select id from public.classes'),
    )
    assert.deepEqual(classes.rows.map(row => row.id), [DEMO_CLASS])

    const otherClasses = await testDb.as(OTHER_STUDENT, () =>
      testDb.db.query('select id from public.classes'),
    )
    assert.equal(otherClasses.rows.length, 0)

    const assignments = await testDb.as(STUDENT, () =>
      testDb.db.query<{ id: string }>('select id from public.assignments'),
    )
    assert.deepEqual(assignments.rows.map(row => row.id), [DEMO_ASSIGNMENT])

    const otherAssignments = await testDb.as(OTHER_STUDENT, () =>
      testDb.db.query('select id from public.assignments'),
    )
    assert.equal(otherAssignments.rows.length, 0)

    const members = await testDb.as(STUDENT, () =>
      testDb.db.query<{ student_id: string }>('select student_id from public.class_members'),
    )
    assert.deepEqual(members.rows.map(row => row.student_id), [STUDENT])
  })
})

test('教师班级越权：第二位教师看不到第一位的班级与作业', async () => {
  await withSeededDb(async testDb => {
    await addTeacher(testDb, SECOND_TEACHER)

    const classes = await testDb.as(SECOND_TEACHER, () =>
      testDb.db.query('select id from public.classes'),
    )
    assert.equal(classes.rows.length, 0)

    const assignments = await testDb.as(SECOND_TEACHER, () =>
      testDb.db.query('select id from public.assignments'),
    )
    assert.equal(assignments.rows.length, 0)

    const profiles = await testDb.as(SECOND_TEACHER, () =>
      testDb.db.query<{ id: string }>('select id from public.profiles'),
    )
    assert.deepEqual(profiles.rows.map(row => row.id), [SECOND_TEACHER])

    // 第一位的教师也不能往第二位教师的班里布置作业。
    const created = await testDb.as(SECOND_TEACHER, () =>
      testDb.db.query<{ id: string; join_code: string }>(
        `select id, join_code from public.create_class('第二课堂')`,
      ),
    )
    const secondClass = created.rows[0]
    const crossAssign = await testDb.as(TEACHER, () =>
      captureError(() =>
        testDb.db.query(
          `insert into public.assignments (class_id, level_id, song_id, title)
           values ($1, $2, $3, '越权作业')`,
          [secondClass.id, LEVEL_1, SONG_1],
        ),
      ),
    )
    assert.ok(expectDenied(crossAssign))
  })
})

test('加入班级：学生用加入码进入；加入码错误/教师加入/直接写成员表都被拒绝', async () => {
  await withSeededDb(async testDb => {
    const direct = await testDb.as(OTHER_STUDENT, () =>
      captureError(() =>
        testDb.db.query(
          'insert into public.class_members (class_id, student_id) values ($1, $2)',
          [DEMO_CLASS, OTHER_STUDENT],
        ),
      ),
    )
    assert.ok(expectDenied(direct))

    const invalid = await testDb.as(OTHER_STUDENT, () =>
      captureError(() => testDb.db.query(`select * from public.join_class('ZZZZZZ')`)),
    )
    assert.equal(invalid.code, 'P0002')

    const joined = await testDb.as(OTHER_STUDENT, () =>
      testDb.db.query<{ id: string; name: string }>(`select * from public.join_class('demo01')`),
    )
    assert.equal(joined.rows[0].id, DEMO_CLASS)
    assert.match(joined.rows[0].name, /演示班/)

    const repeated = await testDb.as(OTHER_STUDENT, () =>
      testDb.db.query<{ id: string }>(`select * from public.join_class('DEMO01')`),
    )
    assert.equal(repeated.rows[0].id, DEMO_CLASS)

    const members = await testDb.as(OTHER_STUDENT, () =>
      testDb.db.query<{ student_id: string }>('select student_id from public.class_members'),
    )
    assert.deepEqual(members.rows.map(row => row.student_id), [OTHER_STUDENT])

    const teacherJoin = await testDb.as(TEACHER, () =>
      captureError(() => testDb.db.query(`select * from public.join_class('DEMO01')`)),
    )
    assert.equal(teacherJoin.code, '42501')
  })
})

test('建班 RPC：学生拒绝；教师生成 6 位加入码；不能改别人的加入码', async () => {
  await withSeededDb(async testDb => {
    const studentCreate = await testDb.as(STUDENT, () =>
      captureError(() => testDb.db.query(`select * from public.create_class('学生班级')`)),
    )
    assert.equal(studentCreate.code, '42501')

    const blank = await testDb.as(TEACHER, () =>
      captureError(() => testDb.db.query(`select * from public.create_class('   ')`)),
    )
    assert.equal(blank.code, '22023')

    const created = await testDb.as(TEACHER, () =>
      testDb.db.query<{ id: string; name: string; join_code: string }>(
        `select * from public.create_class('  新班级  ')`,
      ),
    )
    assert.equal(created.rows[0].name, '新班级')
    assert.match(created.rows[0].join_code, /^[A-Z0-9]{6}$/)

    await addTeacher(testDb, SECOND_TEACHER)
    const secondClass = await testDb.as(SECOND_TEACHER, () =>
      testDb.db.query<{ id: string }>(`select id from public.create_class('第二课堂')`),
    )

    const rotateOther = await testDb.as(TEACHER, () =>
      captureError(() =>
        testDb.db.query('select public.rotate_join_code($1)', [secondClass.rows[0].id]),
      ),
    )
    assert.equal(rotateOther.code, '42501')

    const rotated = await testDb.as(TEACHER, () =>
      testDb.db.query<{ rotate_join_code: string }>(
        'select public.rotate_join_code($1)',
        [created.rows[0].id],
      ),
    )
    assert.match(rotated.rows[0].rotate_join_code, /^[A-Z0-9]{6}$/)
  })
})

test('角色升级被拒绝：学生不能改 role，但能改自己的名字', async () => {
  await withSeededDb(async testDb => {
    const escalate = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query(`update public.profiles set role = 'teacher' where id = $1`, [STUDENT]),
      ),
    )
    assert.equal(escalate.code, '42501')
    assert.match(escalate.message, /trusted server/)

    const rename = await testDb.as(STUDENT, () =>
      testDb.db.query(`update public.profiles set name = '李同学（改名）' where id = $1`, [
        STUDENT,
      ]),
    )
    assert.equal(rename.affectedRows, 1)

    const row = await testDb.as(STUDENT, () =>
      testDb.db.query<{ role: string; name: string }>(
        'select role, name from public.profiles where id = $1',
        [STUDENT],
      ),
    )
    assert.deepEqual(row.rows[0], { role: 'student', name: '李同学（改名）' })

    // 直接插入 teacher profile 也被 RLS 拒绝。
    await testDb.asTrusted(() =>
      testDb.db.query(
        `insert into auth.users (id, email) values ('a11ce000-0000-4000-8000-0000000000e1', 'new@demo.local')`,
      ),
    )
    // 删除注册触发器自动建的学生资料，单独验证“自建 teacher profile”会被 RLS 拒绝。
    await testDb.asTrusted(() =>
      testDb.db.query(`delete from public.profiles where id = 'a11ce000-0000-4000-8000-0000000000e1'`),
    )
    const selfInsert = await testDb.as('a11ce000-0000-4000-8000-0000000000e1', () =>
      captureError(() =>
        testDb.db.query(
          `insert into public.profiles (id, role, name)
           values ('a11ce000-0000-4000-8000-0000000000e1', 'teacher', '假教师')`,
        ),
      ),
    )
    assert.ok(expectDenied(selfInsert))
  })
})

test('注册只建学生：raw_user_meta_data.role=teacher 也被忽略', async () => {
  await withSeededDb(async testDb => {
    const newUser = 'a11ce000-0000-4000-8000-0000000000e2'
    await testDb.asTrusted(() =>
      testDb.db.query(
        `insert into auth.users (id, email, raw_user_meta_data)
         values ($1, 'evil@demo.local', '{"role":"teacher","name":"冒充教师"}')`,
        [newUser],
      ),
    )
    const profile = await testDb.asTrusted(() =>
      testDb.db.query<{ role: string; name: string }>(
        'select role, name from public.profiles where id = $1',
        [newUser],
      ),
    )
    assert.deepEqual(profile.rows[0], { role: 'student', name: '冒充教师' })
  })
})

test('作业提交：只能提交自己的报告；状态只能由可信服务端改', async () => {
  await withSeededDb(async testDb => {
    const assignmentId = await testDb.as(TEACHER, () =>
      testDb.db.query<{ id: string }>(
        `insert into public.assignments (class_id, level_id, song_id, title)
         values ($1, $2, $3, '第二份作业') returning id`,
        [DEMO_CLASS, LEVEL_2, SONG_2],
      ),
    )

    const foreignAttempt = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query(
          `insert into public.assignment_submissions (assignment_id, student_id, attempt_id)
           values ($1, $2, $3)`,
          [assignmentId.rows[0].id, STUDENT, ATTEMPT_OTHER_1],
        ),
      ),
    )
    assert.ok(expectDenied(foreignAttempt))

    const own = await testDb.as(STUDENT, () =>
      testDb.db.query(
        `insert into public.assignment_submissions (assignment_id, attempt_id)
         values ($1, $2)`,
        [assignmentId.rows[0].id, ATTEMPT_STUDENT_1],
      ),
    )
    assert.equal(own.affectedRows, 1)

    const submitted = await testDb.as(STUDENT, () =>
      testDb.db.query<{ student_id: string; attempt_id: string }>(
        `select student_id, attempt_id from public.assignment_submissions where assignment_id = $1`,
        [assignmentId.rows[0].id],
      ),
    )
    assert.deepEqual(submitted.rows[0], {
      student_id: STUDENT,
      attempt_id: ATTEMPT_STUDENT_1,
    })

    const statusChange = await testDb.as(STUDENT, () =>
      captureError(() =>
        testDb.db.query(
          `update public.assignment_submissions set status = 'graded' where assignment_id = $1`,
          [assignmentId.rows[0].id],
        ),
      ),
    )
    assert.equal(statusChange.code, '42501')

    const teacherView = await testDb.as(TEACHER, () =>
      testDb.db.query<{ student_id: string }>(
        'select student_id from public.assignment_submissions where assignment_id = $1',
        [assignmentId.rows[0].id],
      ),
    )
    assert.deepEqual(teacherView.rows.map(row => row.student_id), [STUDENT])
  })
})

test('八张业务表都启用了 RLS', async () => {
  await withSeededDb(async testDb => {
    const tables = await testDb.db.query<{ relname: string }>(`
      select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      order by c.relname
    `)
    assert.deepEqual(tables.rows.map(row => row.relname), [
      'assignment_submissions',
      'assignments',
      'attempts',
      'class_members',
      'classes',
      'levels',
      'profiles',
      'songs',
    ])
  })
})
