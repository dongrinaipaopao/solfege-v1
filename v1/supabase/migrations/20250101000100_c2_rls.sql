-- C2 账号与数据：RLS、租户隔离与班级 RPC
--
-- 角色模型：
--   anon         只看题库（songs / levels）
--   authenticated 学生只看/写本人 attempts 与本人资料；教师只读自己班级
--   service_role 仅可信服务端（绝不进前端）用于改角色、维护题库
--
-- 说明：所有 helper 都是 security definer + 固定 search_path，避免 RLS 递归。

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher'
  );
$$;

create function public.teaches_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.class_members m
    join public.classes c on c.id = m.class_id
    where m.student_id = p_student and c.teacher_id = auth.uid()
  );
$$;

create function public.is_class_member(p_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.class_members
    where class_id = p_class and student_id = auth.uid()
  );
$$;

create function public.teaches_class(p_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.classes
    where id = p_class and teacher_id = auth.uid()
  );
$$;

/**
 * 教师只能读“已提交到本班作业”的练习报告；自由练习报告不共享。
 */
create function public.teacher_can_read_attempt(p_attempt uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.assignment_submissions s
    join public.assignments a on a.id = s.assignment_id
    join public.classes c on c.id = a.class_id
    where s.attempt_id = p_attempt
      and s.student_id = p_student
      and c.teacher_id = auth.uid()
  );
$$;

create function public.teacher_can_read_submission(p_assignment uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.assignments a
    join public.classes c on c.id = a.class_id
    where a.id = p_assignment and c.teacher_id = auth.uid()
  );
$$;

create function public.generate_join_code()
returns text
language sql
volatile
as $$
  select string_agg(
    substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (floor(random() * 32) + 1)::int, 1),
    ''
  )
  from generate_series(1, 6);
$$;

-- ---------------------------------------------------------------------------
-- 班级 RPC：加入码不通过可枚举的客户端查询暴露
-- ---------------------------------------------------------------------------

create function public.create_class(p_name text)
returns public.classes
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_code text;
  v_id uuid;
  v_class public.classes;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.is_teacher() then
    raise exception 'only teachers can create classes' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 60 then
    raise exception 'class name must be 1-60 characters' using errcode = '22023';
  end if;

  loop
    v_code := public.generate_join_code();
    begin
      insert into public.classes (teacher_id, name, join_code)
      values (auth.uid(), v_name, v_code)
      returning id into v_id;
      exit;
    exception when unique_violation then
      -- 6 位加入码碰撞，重试。
    end;
  end loop;

  select * into v_class from public.classes where id = v_id;
  return v_class;
end;
$$;

create function public.join_class(p_code text)
returns public.classes
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_class public.classes;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'student'
  ) then
    raise exception 'only students can join classes' using errcode = '42501';
  end if;
  if char_length(v_code) <> 6 then
    raise exception 'invalid join code' using errcode = '22023';
  end if;

  select * into v_class from public.classes where join_code = v_code;
  if not found then
    raise exception 'invalid join code' using errcode = 'P0002';
  end if;

  insert into public.class_members (class_id, student_id)
  values (v_class.id, auth.uid())
  on conflict (class_id, student_id) do nothing;

  return v_class;
end;
$$;

create function public.rotate_join_code(p_class uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.teaches_class(p_class) then
    raise exception 'only the class teacher can rotate the join code' using errcode = '42501';
  end if;

  loop
    v_code := public.generate_join_code();
    begin
      update public.classes set join_code = v_code where id = p_class;
      exit;
    exception when unique_violation then
      -- 重试。
    end;
  end loop;

  return v_code;
end;
$$;

-- 提交状态只能由可信服务端改；学生重交只更新 attempt_id。
create function public.protect_submission_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_trusted boolean := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
begin
  if not v_trusted and new.status is distinct from old.status then
    raise exception 'submission status is read-only for clients' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger assignment_submissions_protect_status
  before update on public.assignment_submissions
  for each row execute function public.protect_submission_status();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.songs enable row level security;
alter table public.levels enable row level security;
alter table public.attempts enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;

-- profiles：本人 + 本人所带班级的学生；普通用户不能改 id / role（触发器兜底）。
create policy profiles_select_self
  on public.profiles for select to authenticated
  using (id = auth.uid());

create policy profiles_select_teacher
  on public.profiles for select to authenticated
  using (public.teaches_student(id));

create policy profiles_insert_self
  on public.profiles for insert to authenticated
  with check (id = auth.uid() and role = 'student');

create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- songs / levels：公开只读；没有任何写入策略（service_role 绕过 RLS）。
create policy songs_read_public
  on public.songs for select to anon, authenticated
  using (true);

create policy levels_read_public
  on public.levels for select to anon, authenticated
  using (true);

-- attempts：学生只读/写本人；教师只读本班学生已提交作业对应的报告。
create policy attempts_select_own
  on public.attempts for select to authenticated
  using (user_id = auth.uid());

create policy attempts_select_teacher
  on public.attempts for select to authenticated
  using (public.teacher_can_read_attempt(id, user_id));

create policy attempts_insert_own
  on public.attempts for insert to authenticated
  with check (user_id = auth.uid());

-- classes：教师管自己班级；学生只读自己加入的班级。
create policy classes_select_teacher
  on public.classes for select to authenticated
  using (teacher_id = auth.uid());

create policy classes_select_member
  on public.classes for select to authenticated
  using (public.is_class_member(id));

create policy classes_insert_teacher
  on public.classes for insert to authenticated
  with check (teacher_id = auth.uid() and public.is_teacher());

create policy classes_update_teacher
  on public.classes for update to authenticated
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid());

create policy classes_delete_teacher
  on public.classes for delete to authenticated
  using (teacher_id = auth.uid());

-- class_members：学生只读自己的成员关系；教师读/移除本班成员。
-- 加入班级只能走 join_class RPC，避免知道 class_id 就能绕过加入码。
create policy class_members_select_self
  on public.class_members for select to authenticated
  using (student_id = auth.uid());

create policy class_members_select_teacher
  on public.class_members for select to authenticated
  using (public.teaches_class(class_id));

create policy class_members_delete_teacher
  on public.class_members for delete to authenticated
  using (public.teaches_class(class_id));

-- assignments：教师管本班作业；学生只读本班作业。
create policy assignments_select_teacher
  on public.assignments for select to authenticated
  using (public.teaches_class(class_id));

create policy assignments_select_member
  on public.assignments for select to authenticated
  using (public.is_class_member(class_id));

create policy assignments_insert_teacher
  on public.assignments for insert to authenticated
  with check (public.teaches_class(class_id) and created_by = auth.uid());

create policy assignments_update_teacher
  on public.assignments for update to authenticated
  using (public.teaches_class(class_id))
  with check (public.teaches_class(class_id));

create policy assignments_delete_teacher
  on public.assignments for delete to authenticated
  using (public.teaches_class(class_id));

-- assignment_submissions：学生只能提交自己的 attempt；教师只读本班提交。
create policy assignment_submissions_select_own
  on public.assignment_submissions for select to authenticated
  using (student_id = auth.uid());

create policy assignment_submissions_select_teacher
  on public.assignment_submissions for select to authenticated
  using (public.teacher_can_read_submission(assignment_id));

create policy assignment_submissions_insert_own
  on public.assignment_submissions for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.attempts a
      where a.id = attempt_id and a.user_id = auth.uid()
    )
    and exists (
      select 1 from public.assignments a
      where a.id = assignment_id and public.is_class_member(a.class_id)
    )
  );

create policy assignment_submissions_update_own
  on public.assignment_submissions for update to authenticated
  using (student_id = auth.uid())
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.attempts a
      where a.id = attempt_id and a.user_id = auth.uid()
    )
    and exists (
      select 1 from public.assignments a
      where a.id = assignment_id and public.is_class_member(a.class_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 权限：只授予 RLS 需要的表/列操作，撤销 Supabase 默认的宽授权
-- ---------------------------------------------------------------------------

revoke all on table
  public.profiles,
  public.songs,
  public.levels,
  public.attempts,
  public.classes,
  public.class_members,
  public.assignments,
  public.assignment_submissions
from anon, authenticated;

grant usage on schema public to anon, authenticated;

grant select on public.songs, public.levels to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.attempts to authenticated;
grant select, insert, update, delete on public.classes to authenticated;
grant select, delete on public.class_members to authenticated;
grant select, insert, update, delete on public.assignments to authenticated;
grant select, insert, update on public.assignment_submissions to authenticated;

revoke all on function public.is_teacher() from public, anon, authenticated;
revoke all on function public.teaches_student(uuid) from public, anon, authenticated;
revoke all on function public.is_class_member(uuid) from public, anon, authenticated;
revoke all on function public.teaches_class(uuid) from public, anon, authenticated;
revoke all on function public.teacher_can_read_attempt(uuid, uuid) from public, anon, authenticated;
revoke all on function public.teacher_can_read_submission(uuid) from public, anon, authenticated;
revoke all on function public.generate_join_code() from public, anon, authenticated;
revoke all on function public.create_class(text) from public, anon, authenticated;
revoke all on function public.join_class(text) from public, anon, authenticated;
revoke all on function public.rotate_join_code(uuid) from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.protect_profile_fields() from public, anon, authenticated;
revoke all on function public.protect_submission_status() from public, anon, authenticated;

grant execute on function public.is_teacher() to authenticated;
grant execute on function public.teaches_student(uuid) to authenticated;
grant execute on function public.is_class_member(uuid) to authenticated;
grant execute on function public.teaches_class(uuid) to authenticated;
grant execute on function public.teacher_can_read_attempt(uuid, uuid) to authenticated;
grant execute on function public.teacher_can_read_submission(uuid) to authenticated;
grant execute on function public.create_class(text) to authenticated;
grant execute on function public.join_class(text) to authenticated;
grant execute on function public.rotate_join_code(uuid) to authenticated;
