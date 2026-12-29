import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DataProvider, Profile } from '@solfege/core/practice'
import { createAuthController, type AuthClientLike } from '../../../apps/web/src/auth/cloudAuth'
import {
  AuthError,
  LOCAL_DEMO_SESSION,
  RoleGuardError,
  SIGNED_OUT,
  canAccess,
  requireRole,
  type AuthSession,
} from '../../../apps/web/src/auth/session'
import { createSessionDataProvider } from '../../../apps/web/src/auth/sessionDataProvider'

const USER = 'a11ce000-0000-4000-8000-000000000002'
const OTHER = 'a11ce000-0000-4000-8000-000000000003'

function fakeAuthClient(options: {
  user?: { id: string; email?: string | null } | null
  signInError?: { message?: string; code?: string; status?: number } | null
  getSessionUser?: { id: string; email?: string | null } | null
  getSessionError?: { message?: string; code?: string } | null
  signOutError?: { message?: string } | null
} = {}) {
  const calls = {
    signIn: [] as { email: string; password: string }[],
    signOut: 0,
    getSession: 0,
  }
  const client: AuthClientLike = {
    async signInWithPassword(credentials) {
      calls.signIn.push(credentials)
      if (options.signInError) {
        return { data: { user: null }, error: options.signInError }
      }
      return {
        data: { user: options.user === undefined ? { id: USER } : options.user },
        error: null,
      }
    },
    async signOut() {
      calls.signOut += 1
      return { error: options.signOutError ?? null }
    },
    async getSession() {
      calls.getSession += 1
      if (options.getSessionError) {
        return { data: { session: null }, error: options.getSessionError }
      }
      return {
        data: {
          session:
            options.getSessionUser === undefined || options.getSessionUser === null
              ? null
              : { user: options.getSessionUser },
        },
        error: null,
      }
    },
  }
  return { client, calls }
}

const studentProfile: Profile = { id: USER, role: 'student', name: '李同学' }
const teacherProfile: Profile = { id: USER, role: 'teacher', name: '张老师' }

test('云端登录成功：角色来自 profiles（忽略用户 metadata），邮箱归一化', async () => {
  const fake = fakeAuthClient({ user: { id: USER, email: 'Student@Demo.Local' } })
  const loads: string[] = []
  const controller = createAuthController({
    client: fake.client,
    async loadProfile(id) {
      loads.push(id)
      return teacherProfile
    },
  })

  const session = await controller.signIn('  Student@Demo.Local ', 'demo1234')
  assert.deepEqual(session, {
    mode: 'cloud',
    userId: USER,
    role: 'teacher',
    name: '张老师',
    email: 'Student@Demo.Local',
  })
  assert.deepEqual(fake.calls.signIn, [{ email: 'student@demo.local', password: 'demo1234' }])
  assert.deepEqual(loads, [USER])
  assert.deepEqual(controller.getSession(), session)
})

test('登录输入校验：邮箱/密码非法时不调用 Supabase', async () => {
  const fake = fakeAuthClient({ user: { id: USER } })
  const controller = createAuthController({
    client: fake.client,
    loadProfile: async () => studentProfile,
  })

  for (const [email, password] of [
    ['', 'demo1234'],
    ['not-an-email', 'demo1234'],
    ['a@b', '123'],
    ['a@b', 'x'.repeat(73)],
  ] as const) {
    await assert.rejects(
      () => controller.signIn(email, password),
      (error: unknown) => error instanceof AuthError && error.code === 'invalid-input',
      `${email}/${password}`,
    )
  }
  assert.equal(fake.calls.signIn.length, 0)
})

test('登录失败：凭据错误与邮箱未验证有清晰提示', async () => {
  const wrong = fakeAuthClient({
    signInError: { code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 },
  })
  const controller = createAuthController({
    client: wrong.client,
    loadProfile: async () => studentProfile,
  })
  await assert.rejects(
    () => controller.signIn('student@demo.local', 'badpass'),
    (error: unknown) =>
      error instanceof AuthError &&
      error.code === 'invalid-credentials' &&
      error.message === '邮箱或密码不正确',
  )

  const unconfirmed = fakeAuthClient({
    signInError: { code: 'email_not_confirmed', message: 'Email not confirmed', status: 400 },
  })
  const second = createAuthController({
    client: unconfirmed.client,
    loadProfile: async () => studentProfile,
  })
  await assert.rejects(
    () => second.signIn('student@demo.local', 'demo1234'),
    (error: unknown) =>
      error instanceof AuthError &&
      error.code === 'invalid-credentials' &&
      /邮箱尚未验证/.test(error.message),
  )
})

test('账号资料缺失/不属于该用户：登出并拒绝建立会话', async () => {
  for (const profile of [null, { ...studentProfile, id: OTHER }]) {
    const fake = fakeAuthClient({ user: { id: USER } })
    const controller = createAuthController({
      client: fake.client,
      loadProfile: async () => profile as Profile | null,
    })

    await assert.rejects(
      () => controller.signIn('student@demo.local', 'demo1234'),
      (error: unknown) => error instanceof AuthError && error.code === 'profile-missing',
    )
    assert.equal(fake.calls.signOut, 1)
    assert.deepEqual(controller.getSession(), SIGNED_OUT)
  }
})

test('restore：无会话保持登出；有效会话恢复云端身份', async () => {
  const none = fakeAuthClient()
  const controller = createAuthController({
    client: none.client,
    loadProfile: async () => studentProfile,
  })
  assert.deepEqual(await controller.restore(), SIGNED_OUT)

  const existing = fakeAuthClient({ getSessionUser: { id: USER, email: 'student@demo.local' } })
  const restored = createAuthController({
    client: existing.client,
    loadProfile: async () => studentProfile,
  })
  assert.deepEqual(await restored.restore(), {
    mode: 'cloud',
    userId: USER,
    role: 'student',
    name: '李同学',
    email: 'student@demo.local',
  })
})

test('restore 失败/资料缺失：清空会话并上报', async () => {
  const failure = fakeAuthClient({ getSessionError: { message: 'boom' } })
  const controller = createAuthController({
    client: failure.client,
    loadProfile: async () => studentProfile,
  })
  await assert.rejects(
    () => controller.restore(),
    (error: unknown) => error instanceof AuthError && error.code === 'restore-failed',
  )
  assert.deepEqual(controller.getSession(), SIGNED_OUT)

  const missing = fakeAuthClient({ getSessionUser: { id: USER } })
  const second = createAuthController({
    client: missing.client,
    loadProfile: async () => null,
  })
  await assert.rejects(
    () => second.restore(),
    (error: unknown) => error instanceof AuthError && error.code === 'profile-missing',
  )
  assert.equal(missing.calls.signOut, 1)
  assert.deepEqual(second.getSession(), SIGNED_OUT)
})

test('云端登出：即使 Supabase 报错也清空本地会话', async () => {
  const ok = fakeAuthClient({ user: { id: USER } })
  const controller = createAuthController({
    client: ok.client,
    loadProfile: async () => studentProfile,
  })
  await controller.signIn('student@demo.local', 'demo1234')
  const events: AuthSession['mode'][] = []
  controller.subscribe(session => events.push(session.mode))
  await controller.signOut()

  assert.equal(ok.calls.signOut, 1)
  assert.deepEqual(controller.getSession(), SIGNED_OUT)
  assert.deepEqual(events, ['signed-out'])

  const failing = fakeAuthClient({
    user: { id: USER },
    signOutError: { message: 'network down' },
  })
  const second = createAuthController({
    client: failing.client,
    loadProfile: async () => studentProfile,
  })
  await second.signIn('student@demo.local', 'demo1234')
  await assert.rejects(
    () => second.signOut(),
    (error: unknown) => error instanceof AuthError && error.code === 'sign-out-failed',
  )
  assert.deepEqual(second.getSession(), SIGNED_OUT)
})

test('本机演示：显式进入学生身份；退出演示不调用云端登出', async () => {
  const fake = fakeAuthClient({ user: { id: USER } })
  const controller = createAuthController({
    client: fake.client,
    loadProfile: async () => teacherProfile,
  })

  const local = controller.enterLocalDemo()
  assert.deepEqual(local, LOCAL_DEMO_SESSION)
  assert.deepEqual(controller.getSession(), LOCAL_DEMO_SESSION)
  assert.equal(local.role, 'student')

  await controller.signOut()
  assert.equal(fake.calls.signOut, 0)
  assert.deepEqual(controller.getSession(), SIGNED_OUT)
})

test('订阅：session 变化通知；取消订阅后不再通知', async () => {
  const fake = fakeAuthClient({ user: { id: USER } })
  const controller = createAuthController({
    client: fake.client,
    loadProfile: async () => studentProfile,
  })
  const events: AuthSession['mode'][] = []
  const unsubscribe = controller.subscribe(session => events.push(session.mode))

  await controller.signIn('student@demo.local', 'demo1234')
  controller.enterLocalDemo()
  assert.deepEqual(events, ['cloud', 'local'])

  unsubscribe()
  await controller.signOut()
  assert.deepEqual(events, ['cloud', 'local'])
})

test('角色守卫：学生/教师/未登录的允许与拒绝', () => {
  const student: AuthSession = {
    mode: 'cloud',
    userId: USER,
    role: 'student',
    name: '李同学',
    email: null,
  }
  const teacher: AuthSession = { ...student, role: 'teacher', name: '张老师' }
  const local: AuthSession = LOCAL_DEMO_SESSION

  assert.equal(canAccess(student, ['student']), true)
  assert.equal(canAccess(student, ['teacher']), false)
  assert.equal(canAccess(teacher, ['teacher']), true)
  assert.equal(canAccess(local, ['student']), true)
  assert.equal(canAccess(local, ['teacher']), false)
  assert.equal(canAccess(SIGNED_OUT, ['student']), false)

  assert.equal(requireRole(student, ['student']), student)
  assert.throws(
    () => requireRole(student, ['teacher']),
    (error: unknown) =>
      error instanceof RoleGuardError &&
      error.code === 'forbidden' &&
      error.required[0] === 'teacher',
  )
  assert.throws(
    () => requireRole(SIGNED_OUT, ['student']),
    (error: unknown) => error instanceof RoleGuardError && error.code === 'signed-out',
  )
})

test('会话 → provider：登出返回 null，不回落本机演示数据', async () => {
  const fake = fakeAuthClient({ user: { id: USER } })
  const controller = createAuthController({
    client: fake.client,
    loadProfile: async () => studentProfile,
  })
  const cloud = {} as DataProvider
  const local = {} as DataProvider
  let cloudCalls = 0
  let localCalls = 0
  const factories = {
    createCloudProvider: () => {
      cloudCalls += 1
      return cloud
    },
    createLocalProvider: () => {
      localCalls += 1
      return local
    },
  }

  assert.equal(createSessionDataProvider(SIGNED_OUT, factories), null)
  assert.equal(cloudCalls, 0)
  assert.equal(localCalls, 0)

  const cloudSession = await controller.signIn('student@demo.local', 'demo1234')
  assert.equal(createSessionDataProvider(cloudSession, factories), cloud)
  assert.equal(cloudCalls, 1)

  const localSession = controller.enterLocalDemo()
  assert.equal(createSessionDataProvider(localSession, factories), local)
  assert.equal(localCalls, 1)

  await controller.signOut()
  assert.equal(createSessionDataProvider(controller.getSession(), factories), null)
  assert.equal(cloudCalls, 1)
  assert.equal(localCalls, 1)
})
