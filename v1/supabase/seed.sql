-- 由 v1/supabase/scripts/generate-seed.mjs 从 apps/web/src/data/catalog.ts 生成。
-- 不要手改；改目录后重新生成并运行 `generate-seed.mjs --check`。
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
  ('00000000-0000-0000-0000-000000000000', 'a11ce000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'teacher@demo.local', extensions.crypt('demo1234', extensions.gen_salt('bf')),
   '2025-09-01T08:00:00Z', '{"provider":"email","providers":["email"]}',
   '{"name":"张老师"}', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a11ce000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'student@demo.local', extensions.crypt('demo1234', extensions.gen_salt('bf')),
   '2025-09-01T08:00:00Z', '{"provider":"email","providers":["email"]}',
   '{"name":"李同学"}', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a11ce000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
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
  ('a11ce100-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'email',
   jsonb_build_object('sub', 'a11ce000-0000-4000-8000-000000000001', 'email', 'teacher@demo.local', 'email_verified', true),
   '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z'),
  ('a11ce100-0000-4000-8000-000000000002', 'a11ce000-0000-4000-8000-000000000002', 'a11ce000-0000-4000-8000-000000000002', 'email',
   jsonb_build_object('sub', 'a11ce000-0000-4000-8000-000000000002', 'email', 'student@demo.local', 'email_verified', true),
   '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z'),
  ('a11ce100-0000-4000-8000-000000000003', 'a11ce000-0000-4000-8000-000000000003', 'a11ce000-0000-4000-8000-000000000003', 'email',
   jsonb_build_object('sub', 'a11ce000-0000-4000-8000-000000000003', 'email', 'other@demo.local', 'email_verified', true),
   '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z', '2025-09-01T08:00:00Z')
on conflict (provider_id, provider) do update set
  identity_data = excluded.identity_data,
  updated_at = excluded.updated_at;

-- 注册触发器已经把三个账号建成 student；这里按演示角色校正（service_role 才允许改 role）。
insert into public.profiles (id, role, name) values
  ('a11ce000-0000-4000-8000-000000000001', 'teacher', '张老师'),
  ('a11ce000-0000-4000-8000-000000000002', 'student', '李同学'),
  ('a11ce000-0000-4000-8000-000000000003', 'student', '王同学')
on conflict (id) do update set
  role = excluded.role,
  name = excluded.name;

insert into public.songs (
  id, title, category, difficulty, tonic_midi, range_low_midi, range_high_midi,
  tips, license, license_note, source_ref
) values
  ('5a9f0000-0000-4000-8000-000000000001', 'C 大调音阶（上行）', 'scale', 1, 60, 60, 72, '注意半音位置：3–4、7–1 之间只隔半音。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000002', 'C 大调音阶（下行）', 'scale', 1, 60, 60, 72, '下行容易偏低，注意气息支撑。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000003', 'G 大调音阶', 'scale', 2, 67, 67, 79, 'F 要唱成 ♯F（升 fa），首调时是第 7 级。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000004', 'F 大调音阶', 'scale', 2, 65, 65, 77, 'B 要唱成 ♭B（降 si），首调时是第 4 级。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000005', 'a 自然小调音阶', 'scale', 2, 57, 57, 69, '自然小调：2–3、5–6 之间是半音。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000006', '小二度', 'interval', 2, 60, 60, 62, '小二度最紧张，先在心里听到“半音”。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000007', '大二度', 'interval', 2, 60, 60, 64, '大二度＝全音，注意别唱成半音。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000008', '大三度', 'interval', 2, 60, 60, 65, '大三度是明亮色彩，可对照 do–mi。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000009', '纯四度', 'interval', 2, 60, 60, 67, '纯四度上行要站住，不要滑音。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000010', '纯五度', 'interval', 2, 60, 60, 69, '纯五度是空五度色彩，注意高音别偏低。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000011', '大六度', 'interval', 3, 60, 60, 69, '大六度跨度大，先找高音的“位置”。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000012', '纯八度', 'interval', 3, 60, 60, 72, '八度最容易偏低，高音要多给一点气息。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000013', 'C 大三和弦（分解）', 'chord', 2, 60, 60, 72, '大三和弦＝大三度＋小三度。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000014', 'G 大三和弦（分解）', 'chord', 2, 67, 67, 79, '注意 ♯F 的音准。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000015', 'F 大三和弦（分解）', 'chord', 2, 65, 65, 77, '注意 ♭B 的音准。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000016', 'a 小三和弦（分解）', 'chord', 2, 57, 57, 69, '小三和弦＝小三度＋大三度。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000017', 'C 大调琶音（do–mi–sol–do）', 'chord', 3, 60, 60, 72, '琶音上下行各一遍，注意换声区。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000018', '五声音阶（C 宫）', 'pentatonic', 2, 60, 60, 72, '五声音阶没有 4、7 级。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000019', '五声音阶（G 宫）', 'pentatonic', 2, 67, 67, 79, 'G 宫五声：宫商角徵羽。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000020', '五声音阶（D 宫）', 'pentatonic', 3, 62, 62, 74, '注意 ♯F 的音准。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000021', '四分音符（平稳）', 'rhythm', 2, 60, 60, 60, '“哒 哒 哒 哒”，每个音一样长。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000022', '八分组合', 'rhythm', 3, 60, 60, 60, '“哒哒 哒，哒哒 哒”，短音不要拖。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000023', '附点节奏', 'rhythm', 3, 60, 60, 60, '附点＝长音占 3 份、短音占 1 份。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000024', '切分节奏', 'rhythm', 4, 60, 60, 60, '重音移到中间那个音。', 'self-authored', '项目自编练习音型，仅使用音高序列；无第三方谱例、歌词或录音。', 'v0.7 src/melody.js（项目自编练习）'),
  ('5a9f0000-0000-4000-8000-000000000025', '小星星（第一句）', 'melody', 2, 60, 60, 69, '先听整条，再跟着唱。', 'public-domain', '旋律为法国民谣《Ah! vous dirai-je, maman》（约 1761），公版；仅使用前 7 个音的音高序列，不含歌词与录音。', 'Traditional, public domain; pitch sequence from v0.7 src/melody.js'),
  ('5a9f0000-0000-4000-8000-000000000026', '两只老虎（前四音）', 'melody', 1, 60, 60, 64, '级进为主，注意二度不要唱大。', 'public-domain', '旋律为法国民谣《Frère Jacques》（约 1780），公版；仅使用前 4 个音的音高序列，不含歌词与录音。', 'Traditional, public domain; pitch sequence from v0.7 src/melody.js'),
  ('5a9f0000-0000-4000-8000-000000000027', '欢乐颂（第一句）', 'melody', 3, 60, 60, 67, '注意第 7 音到第 8 音的半音。', 'public-domain', '旋律为贝多芬《第九交响曲》第四乐章主题（1824），公版；仅使用第一句音高序列，不含歌词与录音。', 'Beethoven, Symphony No. 9 (1824), public domain; pitch sequence from v0.7 src/melody.js'),
  ('5a9f0000-0000-4000-8000-000000000028', '生日快乐（前两句）', 'melody', 3, 60, 67, 74, '注意 6 度、7 度跳进。', 'public-domain', '旋律为《Good Morning to All》（1893，Mildred J. Hill / Patty S. Hill），美国已判为公版（2016）；仅使用前两句音高序列，不含歌词与录音。', 'Mildred J. Hill & Patty S. Hill (1893), public domain in the US; pitch sequence from v0.7 src/melody.js'),
  ('5a9f0000-0000-4000-8000-000000000029', '铃儿响叮当（第一句）', 'melody', 3, 60, 60, 67, '同音重复要稳定，不要越唱越高。', 'public-domain', '旋律为 James Lord Pierpont《Jingle Bells》（1857），公版；仅使用第一句音高序列，不含歌词与录音。', 'James Lord Pierpont (1857), public domain; pitch sequence from v0.7 src/melody.js')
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
  ('1e7e1000-0000-4000-8000-000000000001', '5a9f0000-0000-4000-8000-000000000001', 1, 1, 'C 大调音阶（上行）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000002', '5a9f0000-0000-4000-8000-000000000002', 1, 2, 'C 大调音阶（下行）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000003', '5a9f0000-0000-4000-8000-000000000003', 1, 3, 'G 大调音阶', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000004', '5a9f0000-0000-4000-8000-000000000004', 1, 4, 'F 大调音阶', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000005', '5a9f0000-0000-4000-8000-000000000007', 2, 5, '大二度', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000006', '5a9f0000-0000-4000-8000-000000000008', 2, 6, '大三度', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000007', '5a9f0000-0000-4000-8000-000000000009', 2, 7, '纯四度', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000008', '5a9f0000-0000-4000-8000-000000000010', 2, 8, '纯五度', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000009', '5a9f0000-0000-4000-8000-000000000013', 3, 9, 'C 大三和弦（分解）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000010', '5a9f0000-0000-4000-8000-000000000014', 3, 10, 'G 大三和弦（分解）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000011', '5a9f0000-0000-4000-8000-000000000018', 3, 11, '五声音阶（C 宫）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000012', '5a9f0000-0000-4000-8000-000000000019', 3, 12, '五声音阶（G 宫）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000013', '5a9f0000-0000-4000-8000-000000000021', 4, 13, '四分音符（平稳）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000014', '5a9f0000-0000-4000-8000-000000000022', 4, 14, '八分组合', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000015', '5a9f0000-0000-4000-8000-000000000023', 4, 15, '附点节奏', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000016', '5a9f0000-0000-4000-8000-000000000024', 4, 16, '切分节奏', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000017', '5a9f0000-0000-4000-8000-000000000025', 5, 17, '小星星（第一句）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000018', '5a9f0000-0000-4000-8000-000000000026', 5, 18, '两只老虎（前四音）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000019', '5a9f0000-0000-4000-8000-000000000027', 5, 19, '欢乐颂（第一句）', 1, '{}'::jsonb),
  ('1e7e1000-0000-4000-8000-000000000020', '5a9f0000-0000-4000-8000-000000000029', 5, 20, '铃儿响叮当（第一句）', 1, '{}'::jsonb)
on conflict (id) do update set
  song_id = excluded.song_id,
  chapter = excluded.chapter,
  "index" = excluded."index",
  title = excluded.title,
  target_stars = excluded.target_stars,
  config = excluded.config;

insert into public.classes (id, teacher_id, name, join_code) values
  ('c1a55000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', '演示班（湖南艺考）', 'DEMO01')
on conflict (id) do update set
  teacher_id = excluded.teacher_id,
  name = excluded.name,
  join_code = excluded.join_code;

insert into public.class_members (class_id, student_id) values
  ('c1a55000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000002')
on conflict (class_id, student_id) do nothing;

insert into public.assignments (
  id, class_id, level_id, song_id, title, due_at, created_by
) values
  ('a5519a00-0000-4000-8000-000000000001', 'c1a55000-0000-4000-8000-000000000001', '1e7e1000-0000-4000-8000-000000000017', '5a9f0000-0000-4000-8000-000000000025',
   '第 17 关：小星星', '2025-09-30T12:00:00Z', 'a11ce000-0000-4000-8000-000000000001')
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
  ('a7700000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000002', '5a9f0000-0000-4000-8000-000000000001',
   '1e7e1000-0000-4000-8000-000000000001', 'follow', 82, 86, 100, 78, -12.4, '2025-09-02T09:15:00Z'),
  ('a7700000-0000-4000-8000-000000000002', 'a11ce000-0000-4000-8000-000000000002', '5a9f0000-0000-4000-8000-000000000025',
   '1e7e1000-0000-4000-8000-000000000017', 'continuous', 91, 93, 100, 84, 6.2, '2025-09-05T09:40:00Z'),
  ('a7700000-0000-4000-8000-000000000003', 'a11ce000-0000-4000-8000-000000000003', '5a9f0000-0000-4000-8000-000000000001',
   '1e7e1000-0000-4000-8000-000000000001', 'follow', 64, 70, 80, null, null, '2025-09-03T10:05:00Z')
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
  ('5ab00000-0000-4000-8000-000000000001', 'a5519a00-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000002',
   'a7700000-0000-4000-8000-000000000002', 'submitted', '2025-09-05T10:00:00Z')
on conflict (assignment_id, student_id) do update set
  attempt_id = excluded.attempt_id,
  status = excluded.status,
  created_at = excluded.created_at;

commit;
