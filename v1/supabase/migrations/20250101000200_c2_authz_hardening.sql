-- C2 授权与字段完整性加固（前向迁移）
--
-- 本文件不修改 20250101000000_c2_schema.sql / 20250101000100_c2_rls.sql，
-- 只对既有对象做 create or replace / drop ... if exists + 重建，因此：
--   1. 空库按顺序执行三个迁移即可；
--   2. 已经应用过前两个迁移的本地库（supabase db reset 之前）只需再应用本文件；
--   3. 可重复执行（幂等），不会重复创建策略或触发器。
--
-- 修复内容：
--   A. 教师可见性必须持续满足「当前仍是教师」且「学生当前仍在该作业所属班级」；
--      退班或可信端撤销教师角色后，旧班级关联保留但不再授予任何教师读写权。
--   B. 服务端字段由数据库决定：attempts.created_at 用数据库时钟；作业提交的初始
--      status 固定为 submitted；assignments.created_by 首次写入后不可变。
--
-- service_role 是可信服务端（seed / 运维回填），允许显式指定上述字段。

-- ---------------------------------------------------------------------------
-- A1. 角色与班级 helper：教师能力 = 当前角色为教师 且 班级/成员关系成立
-- ---------------------------------------------------------------------------

create or replace function public.teaches_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_teacher() and exists (
    select 1
    from public.class_members m
    join public.classes c on c.id = m.class_id
    where m.student_id = p_student and c.teacher_id = auth.uid()
  );
$$;

create or replace function public.teaches_class(p_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_teacher() and exists (
    select 1 from public.classes
    where id = p_class and teacher_id = auth.uid()
  );
$$;

/**
 * 教师能读某条报告，当且仅当：
 *   - 调用者当前仍是教师；
 *   - 报告已作为作业提交，且提交人当前仍在该作业所属班级。
 * 学生退班后，历史提交记录保留，但教师不再能读报告正文。
 */
create or replace function public.teacher_can_read_attempt(p_attempt uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_teacher() and exists (
    select 1
    from public.assignment_submissions s
    join public.assignments a on a.id = s.assignment_id
    join public.classes c on c.id = a.class_id
    join public.class_members m on m.class_id = a.class_id and m.student_id = s.student_id
    where s.attempt_id = p_attempt
      and s.student_id = p_student
      and c.teacher_id = auth.uid()
  );
$$;

-- 旧的一参数版本只按班主任判定，无法核对提交人当前是否在班；先删策略再删函数。
drop policy if exists assignment_submissions_select_teacher on public.assignment_submissions;
drop function if exists public.teacher_can_read_submission(uuid);

create or replace function public.teacher_can_read_submission(p_assignment uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_teacher() and exists (
    select 1
    from public.assignments a
    join public.classes c on c.id = a.class_id
    join public.class_members m on m.class_id = a.class_id and m.student_id = p_student
    where a.id = p_assignment and c.teacher_id = auth.uid()
  );
$$;

revoke all on function public.teacher_can_read_submission(uuid, uuid) from public, anon, authenticated;
grant execute on function public.teacher_can_read_submission(uuid, uuid) to authenticated;

-- 重建教师策略（学生策略不变）。

drop policy if exists profiles_select_teacher on public.profiles;
create policy profiles_select_teacher
  on public.profiles for select to authenticated
  using (public.teaches_student(id));

drop policy if exists classes_select_teacher on public.classes;
create policy classes_select_teacher
  on public.classes for select to authenticated
  using (public.teaches_class(id));

drop policy if exists classes_update_teacher on public.classes;
create policy classes_update_teacher
  on public.classes for update to authenticated
  using (public.teaches_class(id))
  with check (public.teaches_class(id));

drop policy if exists classes_delete_teacher on public.classes;
create policy classes_delete_teacher
  on public.classes for delete to authenticated
  using (public.teaches_class(id));

drop policy if exists class_members_select_teacher on public.class_members;
create policy class_members_select_teacher
  on public.class_members for select to authenticated
  using (public.teaches_class(class_id));

drop policy if exists class_members_delete_teacher on public.class_members;
create policy class_members_delete_teacher
  on public.class_members for delete to authenticated
  using (public.teaches_class(class_id));

drop policy if exists assignments_select_teacher on public.assignments;
create policy assignments_select_teacher
  on public.assignments for select to authenticated
  using (public.teaches_class(class_id));

drop policy if exists assignments_update_teacher on public.assignments;
create policy assignments_update_teacher
  on public.assignments for update to authenticated
  using (public.teaches_class(class_id))
  with check (public.teaches_class(class_id));

drop policy if exists assignments_delete_teacher on public.assignments;
create policy assignments_delete_teacher
  on public.assignments for delete to authenticated
  using (public.teaches_class(class_id));

drop policy if exists attempts_select_teacher on public.attempts;
create policy attempts_select_teacher
  on public.attempts for select to authenticated
  using (public.teacher_can_read_attempt(id, user_id));

create policy assignment_submissions_select_teacher
  on public.assignment_submissions for select to authenticated
  using (public.teacher_can_read_submission(assignment_id, student_id));

-- ---------------------------------------------------------------------------
-- B. 服务端字段：数据库时钟 / 初始提交状态 / 作业创建人
-- ---------------------------------------------------------------------------

/**
 * attempts 的时间由数据库决定：
 *   - created_at 一律由数据库时钟写入，客户端指定的值被忽略（service_role 可回填）；
 *   - user_id 仍由 RLS（user_id = auth.uid()）判定归属，显式冒用他人 id 直接拒绝，
 *     不在触发器里静默改写，避免把越权写入“洗白”成正常写入；
 *   - 更新路径（目前无授权）也不能改 user_id / created_at。
 */
create or replace function public.stamp_attempt_server_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_trusted boolean := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
begin
  if tg_op = 'INSERT' then
    if not v_trusted then
      new.created_at := now();
    end if;
    return new;
  end if;

  new.user_id := old.user_id;
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists attempts_stamp_server_fields on public.attempts;
create trigger attempts_stamp_server_fields
  before insert or update on public.attempts
  for each row execute function public.stamp_attempt_server_fields();

/**
 * 作业提交的初始状态固定为 submitted（客户端自带的 status 被忽略）；
 * status 之后只能由可信服务端修改（更新路径由 20250101000100 的 protect_submission_status 负责）。
 * student_id / attempt_id 的归属仍由 RLS 校验，不做静默改写。
 */
create or replace function public.force_initial_submission_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_trusted boolean := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
begin
  if not v_trusted then
    new.status := 'submitted';
  end if;
  return new;
end;
$$;

drop trigger if exists assignment_submissions_force_initial_status on public.assignment_submissions;
create trigger assignment_submissions_force_initial_status
  before insert on public.assignment_submissions
  for each row execute function public.force_initial_submission_status();

/**
 * assignments.created_by 首次写入后不可变（作业归属不能被后续 UPDATE 改写）。
 * 首次写入的归属仍由 assignments_insert_teacher 的 with check (created_by = auth.uid()) 校验。
 */
create or replace function public.protect_assignment_creator()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    return new;
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'assignment creator is immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists assignments_protect_creator on public.assignments;
create trigger assignments_protect_creator
  before insert or update on public.assignments
  for each row execute function public.protect_assignment_creator();

revoke all on function public.stamp_attempt_server_fields() from public, anon, authenticated;
revoke all on function public.force_initial_submission_status() from public, anon, authenticated;
revoke all on function public.protect_assignment_creator() from public, anon, authenticated;
