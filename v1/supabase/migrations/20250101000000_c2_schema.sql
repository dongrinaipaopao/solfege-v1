-- C2 账号与数据：schema（profiles / songs / levels / attempts / classes / class_members / assignments / assignment_submissions）
--
-- 约定：
-- - 数据库列使用 snake_case，DataProvider 在 TS 侧映射为 camelCase。
-- - attempts.id 由一次练习生成并固定；重复保存靠主键与 DataProvider 幂等比较处理。
-- - attempts.level_id 可空；非空时通过复合外键保证 song_id 与 levels.song_id 一致。
-- - 角色只能来自 profiles，普通注册由 auth.users 触发器固定创建 student。

create type public.user_role as enum ('student', 'teacher');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'student',
  name text not null default '新同学' check (char_length(btrim(name)) between 1 and 40),
  school text check (school is null or char_length(btrim(school)) <= 80),
  grade text check (grade is null or char_length(btrim(grade)) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is '账号资料；role 只能由可信服务端（service_role）变更。';

create table public.songs (
  id uuid primary key,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category text not null check (category in ('scale', 'interval', 'chord', 'pentatonic', 'rhythm', 'melody')),
  difficulty smallint not null check (difficulty between 1 and 5),
  tonic_midi smallint not null check (tonic_midi between 0 and 127),
  range_low_midi smallint check (range_low_midi between 0 and 127),
  range_high_midi smallint check (range_high_midi between 0 and 127),
  tips text not null default '' check (char_length(tips) <= 400),
  musicxml text,
  license text not null check (license in ('public-domain', 'self-authored')),
  license_note text not null check (char_length(btrim(license_note)) between 1 and 400),
  source_ref text not null check (char_length(btrim(source_ref)) between 1 and 300),
  created_at timestamptz not null default now(),
  constraint songs_range_order check (
    range_low_midi is null or range_high_midi is null or range_low_midi <= range_high_midi
  )
);

comment on table public.songs is '题库；只收录公版旋律与项目自编练习，license_note 记录授权来源。';

create table public.levels (
  id uuid primary key,
  song_id uuid not null references public.songs (id) on delete restrict,
  chapter smallint not null check (chapter between 1 and 20),
  "index" smallint not null unique check ("index" between 1 and 20),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  target_stars smallint not null default 1 check (target_stars between 1 and 3),
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  -- 供 attempts / assignments 的复合外键引用，确保 level 与 song 匹配。
  constraint levels_id_song_unique unique (id, song_id)
);

create index levels_song_id_idx on public.levels (song_id);

comment on table public.levels is '闯关目录；"index" 唯一且从 1 到 20，seed 与本地目录共用稳定 ID。';

create table public.attempts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  song_id uuid not null references public.songs (id) on delete restrict,
  level_id uuid,
  mode text not null check (mode in ('follow', 'continuous')),
  score double precision not null check (score >= 0 and score <= 100),
  pitch_pct double precision not null check (pitch_pct >= 0 and pitch_pct <= 100),
  completeness double precision not null check (completeness >= 0 and completeness <= 100),
  rhythm_pct double precision check (rhythm_pct is null or (rhythm_pct >= 0 and rhythm_pct <= 100)),
  avg_cents double precision,
  created_at timestamptz not null default now(),
  constraint attempts_level_song_fk foreign key (level_id, song_id)
    references public.levels (id, song_id) on delete restrict
);

create index attempts_user_created_idx on public.attempts (user_id, created_at);
create index attempts_song_idx on public.attempts (song_id);
create index attempts_level_idx on public.attempts (level_id);

comment on table public.attempts is '练习报告；user_id 由会话（auth.uid()）默认写入，created_at 由数据库写入。';

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  join_code text not null unique check (join_code ~ '^[A-Z0-9]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.class_members (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

create index class_members_student_idx on public.class_members (student_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  level_id uuid,
  song_id uuid references public.songs (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  due_at timestamptz,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assignments_level_needs_song check (level_id is null or song_id is not null),
  constraint assignments_level_song_fk foreign key (level_id, song_id)
    references public.levels (id, song_id) on delete restrict,
  constraint assignments_target_present check (level_id is not null or song_id is not null)
);

create index assignments_class_idx on public.assignments (class_id);

create table public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  status text not null default 'submitted' check (status in ('submitted', 'graded')),
  created_at timestamptz not null default now(),
  constraint assignment_submissions_one_per_student unique (assignment_id, student_id)
);

create index assignment_submissions_attempt_idx on public.assignment_submissions (attempt_id);

-- ---------------------------------------------------------------------------
-- 触发器：updated_at / 注册建学生 / 保护 role 与 id
-- ---------------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger classes_set_updated_at
  before update on public.classes
  for each row execute function public.set_updated_at();

create trigger assignments_set_updated_at
  before update on public.assignments
  for each row execute function public.set_updated_at();

/**
 * 普通注册只建学生：忽略 raw_user_meta_data 里的 role，绝不信任客户端自报角色。
 * 教师账号只能由可信服务端（service_role）在注册后设置。
 */
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), '');
  if v_name is null then
    v_name := nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), '');
  end if;
  if v_name is null then
    v_name := '新同学';
  end if;

  insert into public.profiles (id, role, name)
  values (new.id, 'student', left(v_name, 40))
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

/**
 * profiles.id 不可变；role 只能由 service_role 变更。
 * 普通登录用户即使绕过前端直接调 PostgREST 也不能把自己升级为教师。
 */
create function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_trusted boolean := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
begin
  if tg_op = 'INSERT' then
    if new.role <> 'student' and not v_trusted then
      raise exception 'role must be student unless set by a trusted server' using errcode = '42501';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if new.id <> old.id then
    raise exception 'profile id is immutable' using errcode = '42501';
  end if;
  if new.role <> old.role and not v_trusted then
    raise exception 'role changes require a trusted server' using errcode = '42501';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_protect_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_fields();
