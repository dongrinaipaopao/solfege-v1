/**
 * 从 apps/web/src/data/catalog.ts 生成可重复执行的 seed.sql。
 *
 * 用法：
 *   node supabase/scripts/generate-seed.mjs          # 写入 supabase/seed.sql
 *   node supabase/scripts/generate-seed.mjs --check  # 仅校验 seed.sql 是否最新
 *
 * seed.sql 面向本地 Supabase（`supabase db reset`），包含演示账号与演示数据；
 * 生产环境不执行 seed，账号通过注册流程创建。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoV1 = resolve(here, '..', '..')
const catalogPath = resolve(repoV1, 'apps/web/src/data/catalog.ts')
const seedPath = resolve(repoV1, 'supabase/seed.sql')

const { CATALOG_LEVELS, CATALOG_SONGS } = await import(catalogPath)

const uuid = {
  teacher: 'a11ce000-0000-4000-8000-000000000001',
  student: 'a11ce000-0000-4000-8000-000000000002',
  otherStudent: 'a11ce000-0000-4000-8000-000000000003',
  identityTeacher: 'a11ce100-0000-4000-8000-000000000001',
  identityStudent: 'a11ce100-0000-4000-8000-000000000002',
  identityOther: 'a11ce100-0000-4000-8000-000000000003',
  demoClass: 'c1a55000-0000-4000-8000-000000000001',
  assignment: 'a5519a00-0000-4000-8000-000000000001',
  attemptStudentLevel1: 'a7700000-0000-4000-8000-000000000001',
  attemptStudentLevel17: 'a7700000-0000-4000-8000-000000000002',
  attemptOtherLevel1: 'a7700000-0000-4000-8000-000000000003',
  submission: '5ab00000-0000-4000-8000-000000000001',
}

const level1 = CATALOG_LEVELS.find(level => level.index === 1)
const level17 = CATALOG_LEVELS.find(level => level.index === 17)
if (!level1) throw new Error('catalog is missing level 1')
if (!level17) throw new Error('catalog is missing level 17')

function sqlText(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

function songValues(song) {
  return `(${[
    sqlText(song.id),
    sqlText(song.title),
    sqlText(song.category),
    song.difficulty,
    song.tonicMidi,
    song.rangeLowMidi,
    song.rangeHighMidi,
    sqlText(song.tips),
    sqlText(song.license),
    sqlText(song.licenseNote),
    sqlText(song.sourceRef),
  ].join(', ')})`
}

function levelValues(level) {
  return `(${[
    sqlText(level.id),
    sqlText(level.songId),
    level.chapter,
    level.index,
    sqlText(level.title),
    level.targetStars,
    "'{}'::jsonb",
  ].join(', ')})`
}

function buildSeed() {
  const songs = CATALOG_SONGS.map(songValues).join(',\n  ')
  const levels = CATALOG_LEVELS.map(levelValues).join(',\n  ')

  return `-- 由 v1/supabase/scripts/generate-seed.mjs 从 apps/web/src/data/catalog.ts 生成。
-- 不要手改；改目录后重新生成并运行 \`generate-seed.mjs --check\`。
--
-- 仅用于本地 Supabase（supabase db reset / supabase start）。生产环境不要执行 seed。
-- 演示密码统一为 demo1234；账号已预确认邮箱。
-- 本文件可重复执行：所有写入都带稳定主键或冲突处理。

begin;

-- 让受保护字段（profiles.role）在 seed 期间按 service_role 处理。
select set_config('request.jwt.claim.role', 'service_role', true);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values
  ('00000000-0000-0000-0000-000000000000', ${sqlText(uuid.teacher)}, 'authenticated', 'authenticated',
   'teacher@demo.local', extensions.crypt('demo1234', extensions.gen_salt('bf')),
   '2025-09-01T08:00:00Z', '{"provider":"email","providers":["email"]}',
   '{"name":"张老师"}', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', ${sqlText(uuid.student)}, 'authenticated', 'authenticated',
   'student@demo.local', extensions.crypt('demo1234', extensions.gen_salt('bf')),
   '2025-09-01T08:00:00Z', '{"provider":"email","providers":["email"]}',
   '{"name":"李同学"}', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', ${sqlText(uuid.otherStudent)}, 'authenticated', 'authenticated',
   'other@demo.local', extensions.crypt('demo1234', extensions.gen_salt('bf')),
   '2025-09-01T08:00:00Z', '{"provider":"email","providers":["email"]}',
   '{"name":"王同学"}', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '', '', '', '')
on conflict (id) do update set
  email = excluded.email,
  encrypted_password = excluded.encrypted_password,
  email_confirmed_at = excluded.email_confirmed_at,
  raw_app_meta_data = excluded.raw_app_meta_data,
  raw_user_meta_data = excluded.raw_user_meta_data,
  updated_at = excluded.updated_at;

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
) values
  (${sqlText(uuid.identityTeacher)}, ${sqlText(uuid.teacher)}, ${sqlText(uuid.teacher)}, 'email',
   jsonb_build_object('sub', ${sqlText(uuid.teacher)}, 'email', 'teacher@demo.local', 'email_verified', true),
   '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z'),
  (${sqlText(uuid.identityStudent)}, ${sqlText(uuid.student)}, ${sqlText(uuid.student)}, 'email',
   jsonb_build_object('sub', ${sqlText(uuid.student)}, 'email', 'student@demo.local', 'email_verified', true),
   '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z'),
  (${sqlText(uuid.identityOther)}, ${sqlText(uuid.otherStudent)}, ${sqlText(uuid.otherStudent)}, 'email',
   jsonb_build_object('sub', ${sqlText(uuid.otherStudent)}, 'email', 'other@demo.local', 'email_verified', true),
   '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z')
on conflict (provider_id, provider) do update set
  identity_data = excluded.identity_data,
  updated_at = excluded.updated_at;

-- 注册触发器已经把三个账号建成 student；这里按演示角色校正（service_role 才允许改 role）。
insert into public.profiles (id, role, name) values
  (${sqlText(uuid.teacher)}, 'teacher', '张老师'),
  (${sqlText(uuid.student)}, 'student', '李同学'),
  (${sqlText(uuid.otherStudent)}, 'student', '王同学')
on conflict (id) do update set
  role = excluded.role,
  name = excluded.name;

insert into public.songs (
  id, title, category, difficulty, tonic_midi, range_low_midi, range_high_midi,
  tips, license, license_note, source_ref
) values
  ${songs}
on conflict (id) do update set
  title = excluded.title,
  category = excluded.category,
  difficulty = excluded.difficulty,
  tonic_midi = excluded.tonic_midi,
  range_low_midi = excluded.range_low_midi,
  range_high_midi = excluded.range_high_midi,
  tips = excluded.tips,
  license = excluded.license,
  license_note = excluded.license_note,
  source_ref = excluded.source_ref;

insert into public.levels (
  id, song_id, chapter, "index", title, target_stars, config
) values
  ${levels}
on conflict (id) do update set
  song_id = excluded.song_id,
  chapter = excluded.chapter,
  "index" = excluded."index",
  title = excluded.title,
  target_stars = excluded.target_stars,
  config = excluded.config;

insert into public.classes (id, teacher_id, name, join_code) values
  (${sqlText(uuid.demoClass)}, ${sqlText(uuid.teacher)}, '演示班（湖南艺考）', 'DEMO01')
on conflict (id) do update set
  teacher_id = excluded.teacher_id,
  name = excluded.name,
  join_code = excluded.join_code;

insert into public.class_members (class_id, student_id) values
  (${sqlText(uuid.demoClass)}, ${sqlText(uuid.student)})
on conflict (class_id, student_id) do nothing;

insert into public.assignments (
  id, class_id, level_id, song_id, title, due_at, created_by
) values
  (${sqlText(uuid.assignment)}, ${sqlText(uuid.demoClass)}, ${sqlText(level17.id)}, ${sqlText(level17.songId)},
   '第 17 关：小星星', '2025-09-30T12:00:00Z', ${sqlText(uuid.teacher)})
on conflict (id) do update set
  class_id = excluded.class_id,
  level_id = excluded.level_id,
  song_id = excluded.song_id,
  title = excluded.title,
  due_at = excluded.due_at,
  created_by = excluded.created_by;

insert into public.attempts (
  id, user_id, song_id, level_id, mode, score, pitch_pct, completeness, rhythm_pct, avg_cents, created_at
) values
  (${sqlText(uuid.attemptStudentLevel1)}, ${sqlText(uuid.student)}, ${sqlText(level1.songId)},
   ${sqlText(level1.id)}, 'follow', 82, 86, 100, 78, -12.4, '2025-09-02T09:15:00Z'),
  (${sqlText(uuid.attemptStudentLevel17)}, ${sqlText(uuid.student)}, ${sqlText(level17.songId)},
   ${sqlText(level17.id)}, 'continuous', 91, 93, 100, 84, 6.2, '2025-09-05T09:40:00Z'),
  (${sqlText(uuid.attemptOtherLevel1)}, ${sqlText(uuid.otherStudent)}, ${sqlText(level1.songId)},
   ${sqlText(level1.id)}, 'follow', 64, 70, 80, null, null, '2025-09-03T10:05:00Z')
on conflict (id) do update set
  song_id = excluded.song_id,
  level_id = excluded.level_id,
  mode = excluded.mode,
  score = excluded.score,
  pitch_pct = excluded.pitch_pct,
  completeness = excluded.completeness,
  rhythm_pct = excluded.rhythm_pct,
  avg_cents = excluded.avg_cents,
  created_at = excluded.created_at;

insert into public.assignment_submissions (
  id, assignment_id, student_id, attempt_id, status, created_at
) values
  (${sqlText(uuid.submission)}, ${sqlText(uuid.assignment)}, ${sqlText(uuid.student)},
   ${sqlText(uuid.attemptStudentLevel17)}, 'submitted', '2025-09-05T10:00:00Z')
on conflict (assignment_id, student_id) do update set
  attempt_id = excluded.attempt_id,
  status = excluded.status,
  created_at = excluded.created_at;

commit;
`
}

const seed = buildSeed()

if (process.argv.includes('--check')) {
  let current = ''
  try {
    current = readFileSync(seedPath, 'utf8')
  } catch {
    console.error('seed.sql 不存在，请先运行 generate-seed.mjs')
    process.exit(1)
  }
  if (current !== seed) {
    console.error('seed.sql 与 catalog 不一致，请运行 node supabase/scripts/generate-seed.mjs')
    process.exit(1)
  }
  console.log(`seed.sql 已是最新（${CATALOG_SONGS.length} 首歌曲 / ${CATALOG_LEVELS.length} 关）`)
} else {
  writeFileSync(seedPath, seed)
  console.log(`wrote ${seedPath}（${CATALOG_SONGS.length} 首歌曲 / ${CATALOG_LEVELS.length} 关）`)
}
