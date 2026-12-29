import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Profile } from '@solfege/core/practice'
import {
  createAuthController,
  type AuthClientLike,
  type AuthStateChangeHandler,
} from '../../../apps/web/src/auth/cloudAuth'
import {
  AuthError,
  LOCAL_DEMO_SESSION,
  SIGNED_OUT,
  type AuthSession,
} from '../../../apps/web/src/auth/session'
import {
  createAuthIntentStorage,
  type AuthIntentStorage,
} from '../../../apps/web/src/auth/authIntent'

/**
 * 账号切换 / 在途请求 / 失败后刷新 的身份一致性回归。
 * 对应评审的高严重度第 3 项与中严重度“离线入口”项。
 */

const USER_A = 'a11ce000-0000-4000-8000-000000000002'
const USER_B = 'a11ce000-0000-4000-8000-000000000003'

interface FakeAuthOptions {
  user?: { id: string; email?: string | null } | null
  getSessionUser?: { id: string; email?: string | null } | null
  signInError?: { message?: string; code?: string; status?: number } | null
  signOutError?: { message?: string } | null
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(res => {
    resolve = res
  })
  return { promise, resolve }
}

type SignInResponse = { data: { user: { id: string } | null }; error: null }

function fakeAuthClient(options: FakeAuthOptions = {}) {
  const calls = { signIn: [] as string[], signOut: 0, getSession: 0 }
  const handlers = new Set<AuthStateChangeHandler>()
  let getSessionUser = options.getSessionUser ?? null
  let signInGate: Deferred<SignInResponse> | null = null

  const client: AuthClientLike = {
    async signInWithPassword(credentials) {
      calls.signIn.push(credentials.email)
      if (signInGate) return signInGate.promise
      if (options.signInError) {
        return { data: { user: null }, error: options.signInError }
      }
      return {
        data: { user: options.user === undefined ? { id: USER_A } : options.user },
        error: null,
      }
    },
    async signOut() {
      calls.signOut += 1
      return { error: options.signOutError ?? null }
    },
    async getSession() {
      calls.getSession += 1
      return { data: { session: getSessionUser ? { user: getSessionUser } : null }, error: null }
    },
    onAuthStateChange(handler: AuthStateChangeHandler) {
      handlers.add(handler)
      return {
        subscription: {
          unsubscribe() {
            handlers.delete(handler)
          },
        },
      }
    },
  }

  return {
    client,
    calls,
    emit(event: string, user: { id: string; email?: string | null } | null) {
      for (const handler of [...handlers]) handler(event, { user })
    },
    subscriberCount() {
      return handlers.size
    },
    setGetSessionUser(user: { id: string; email?: string | null } | null) {
      getSessionUser = user
    },
    holdSignIn(): Deferred<SignInResponse> {
      signInGate = deferred<SignInResponse>()
      return signInGate
    },
  }
}

function profileFor(userId: string, name = '李同学'): Profile {
  return { id: userId, role: 'student', name }
}

function memoryIntent(): AuthIntentStorage & { raw: Map<string, string> } {
  const map = new Map<string, string>()
  return Object.assign(
    createAuthIntentStorage({
      getItem: key => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value)
      },
      removeItem: key => {
        map.delete(key)
      },
    }),
    { raw: map },
  )
}

async function settle(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0))
  await new Promise(resolve => setTimeout(resolve, 0))
}

function makeController(
  fake: ReturnType<typeof fakeAuthClient>,
  options: { intent?: AuthIntentStorage; loadProfile?: (id: string) => Promise<Profile | null> } = {},
) {
  return createAuthController({
    client: fake.client,
    loadProfile: options.loadProfile ?? (async id => profileFor(id)),
    intentStorage: options.intent ?? memoryIntent(),
  })
}

test('跨标签页退出：SDK 事件立即清空本页视图', async () => {
  const fake = fakeAuthClient({ user: { id: USER_A } })
  const controller = makeController(fake)
  const events: AuthSession['mode'][] = []
  controller.subscribe(session => events.push(session.mode))

  await controller.signIn('student@demo.local', 'demo1234')
  assert.equal(controller.getSession().mode, 'cloud')

  // 另一标签页点了退出：supabase-js 会在本页触发 SIGNED_OUT。
  fake.emit('SIGNED_OUT', null)
  assert.deepEqual(controller.getSession(), SIGNED_OUT)
  assert.deepEqual(events, ['cloud', 'signed-out'])
})

test('跨标签页换号：先清空旧视图，再发布新身份', async () => {
  const fake = fakeAuthClient({ user: { id: USER_A } })
  const controller = makeController(fake, {
    loadProfile: async id => profileFor(id, id === USER_B ? '王同学' : '李同学'),
  })
  const events: Array<{ mode: AuthSession['mode']; userId?: string }> = []
  controller.subscribe(session =>
    events.push({ mode: session.mode, userId: session.mode === 'signed-out' ? undefined : session.userId }),
  )

  await controller.signIn('student@demo.local', 'demo1234')
  fake.emit('SIGNED_IN', { id: USER_B, email: 'other@demo.local' })
  // 事件处理是同步清空 + 异步加载资料。
  assert.deepEqual(controller.getSession(), SIGNED_OUT)
  await settle()

  const session = controller.getSession()
  assert.equal(session.mode, 'cloud')
  assert.equal(session.mode === 'cloud' ? session.userId : null, USER_B)
  assert.deepEqual(events, [
    { mode: 'cloud', userId: USER_A },
    { mode: 'signed-out', userId: undefined },
    { mode: 'cloud', userId: USER_B },
  ])
})

test('迟到的云端恢复结果不会覆盖显式选择的本机演示', async () => {
  const fake = fakeAuthClient()
  const controller = makeController(fake)

  const restore = controller.restore()
  const local = controller.enterLocalDemo()
  assert.deepEqual(controller.getSession(), local)

  await restore
  assert.deepEqual(controller.getSession(), LOCAL_DEMO_SESSION)
})

test('保存/登录在途时切到本机演示：云端结果被丢弃并尽力登出', async () => {
  const fake = fakeAuthClient({ user: { id: USER_A } })
  const controller = makeController(fake)

  const held = fake.holdSignIn()
  const signIn = controller.signIn('student@demo.local', 'demo1234')
  controller.enterLocalDemo()
  held.resolve({ data: { user: { id: USER_A } }, error: null })

  await assert.rejects(
    () => signIn,
    (error: unknown) => error instanceof AuthError && error.code === 'superseded',
  )
  assert.deepEqual(controller.getSession(), LOCAL_DEMO_SESSION)
  assert.equal(fake.calls.signOut, 1)
})

test('本机演示优先：之后到达的云端事件不会覆盖演示身份', async () => {
  const fake = fakeAuthClient({ user: { id: USER_A } })
  const controller = makeController(fake)

  controller.enterLocalDemo()
  fake.emit('SIGNED_IN', { id: USER_B, email: 'other@demo.local' })
  await settle()
  assert.deepEqual(controller.getSession(), LOCAL_DEMO_SESSION)
})

test('云端登出网络失败：先清视图并落盘退出标记，刷新后不恢复旧身份', async () => {
  const fake = fakeAuthClient({ user: { id: USER_A }, signOutError: { message: 'network down' } })
  const intent = memoryIntent()
  const controller = makeController(fake, { intent })

  // 模拟 SDK 仍然持有旧 token：getSession 之后仍会返回 A。
  fake.setGetSessionUser({ id: USER_A, email: 'student@demo.local' })
  await controller.signIn('student@demo.local', 'demo1234')

  await assert.rejects(
    () => controller.signOut(),
    (error: unknown) => error instanceof AuthError && error.code === 'sign-out-failed',
  )
  assert.deepEqual(controller.getSession(), SIGNED_OUT, '网络失败也要先清空视图')
  assert.notEqual(intent.read(), null, '退出意图必须落盘，供刷新后判断')

  // 刷新页面：新的控制器实例，SDK 仍能给出旧会话。
  const refreshed = makeController(fake, { intent })
  const restored = await refreshed.restore()
  assert.deepEqual(restored, SIGNED_OUT)
  assert.deepEqual(refreshed.getSession(), SIGNED_OUT)
  assert.equal(fake.calls.getSession, 0, '有退出标记时不应该去读云端会话')
  assert.ok(fake.calls.signOut >= 2, '应尽力让 SDK 也登出')
})

test('登录成功清除退出标记，之后的刷新可以正常恢复', async () => {
  const fake = fakeAuthClient({ user: { id: USER_A } })
  const intent = memoryIntent()
  intent.mark(new Date('2025-09-01T00:00:00.000Z'))

  const controller = makeController(fake, { intent })
  assert.deepEqual(await controller.restore(), SIGNED_OUT)

  fake.setGetSessionUser({ id: USER_A, email: 'student@demo.local' })
  await controller.signIn('student@demo.local', 'demo1234')
  assert.equal(intent.read(), null)

  const refreshed = makeController(fake, { intent })
  const session = await refreshed.restore()
  assert.equal(session.mode, 'cloud')
})

test('dispose 取消 SDK 订阅，之后的事件不再影响会话', async () => {
  const fake = fakeAuthClient({ user: { id: USER_A } })
  const controller = makeController(fake)
  await controller.signIn('student@demo.local', 'demo1234')
  assert.equal(fake.subscriberCount(), 1)

  controller.dispose()
  assert.equal(fake.subscriberCount(), 0)
  fake.emit('SIGNED_OUT', null)
  assert.equal(controller.getSession().mode, 'cloud')
})
