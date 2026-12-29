import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DataProvider, Profile } from '@solfege/core/practice'
import { AuthError, LOCAL_DEMO_SESSION, SIGNED_OUT } from '../../../apps/web/src/auth/session'
import { createLocalAuthController } from '../../../apps/web/src/auth/localAuth'
import {
  createAuthEntry,
  createOptionalCloudAuth,
  resolveCloudConfig,
} from '../../../apps/web/src/auth/entry'
import {
  createSessionDataScope,
  sessionScopeKey,
} from '../../../apps/web/src/auth/sessionDataProvider'

const USER_A = 'a11ce000-0000-4000-8000-000000000002'
const USER_B = 'a11ce000-0000-4000-8000-000000000003'

function profileFor(userId: string): Profile {
  return { id: userId, role: 'student', name: '李同学' }
}

test('会话 → provider：换号改变作用域键，旧页面的 provider 不会被复用', () => {
  const created: string[] = []
  const factories = {
    createCloudProvider: (session: { userId: string }) => {
      created.push(session.userId)
      return { marker: session.userId } as unknown as DataProvider
    },
  }
  const sessionA = { mode: 'cloud', userId: USER_A, role: 'student', name: '李同学', email: null } as const
  const sessionB = { mode: 'cloud', userId: USER_B, role: 'student', name: '王同学', email: null } as const

  const scopeA = createSessionDataScope(sessionA, factories)
  const scopeB = createSessionDataScope(sessionB, factories)
  assert.equal(scopeA.key, `cloud:${USER_A}`)
  assert.equal(scopeB.key, `cloud:${USER_B}`)
  assert.notEqual(scopeA.key, scopeB.key)
  assert.deepEqual(created, [USER_A, USER_B])

  assert.equal(sessionScopeKey(SIGNED_OUT), 'signed-out')
  assert.equal(createSessionDataScope(SIGNED_OUT, factories).provider, null)

  const withLocal = createSessionDataScope(LOCAL_DEMO_SESSION, {
    ...factories,
    createLocalProvider: session => ({ marker: `local:${session.userId}` }) as unknown as DataProvider,
  })
  assert.equal(withLocal.key, `local:${LOCAL_DEMO_SESSION.userId}`)
  assert.ok(withLocal.provider)
})

test('未配置云端：入口只提供本机演示，登录给出明确提示而不是崩溃', async () => {
  const entry = createAuthEntry()
  assert.equal(entry.cloudAvailable, false)
  assert.deepEqual(await entry.controller.restore(), SIGNED_OUT)

  await assert.rejects(
    () => entry.controller.signIn('student@demo.local', 'demo1234'),
    (error: unknown) => error instanceof AuthError && error.code === 'cloud-unavailable',
  )

  const local = entry.controller.enterLocalDemo()
  assert.deepEqual(local, LOCAL_DEMO_SESSION)
  assert.equal(entry.controller.getSession().mode, 'local')
  await entry.controller.signOut()
  assert.deepEqual(entry.controller.getSession(), SIGNED_OUT)
})

test('云端配置可缺省：env 不完整或可疑时返回 null，不抛错', () => {
  assert.equal(resolveCloudConfig(undefined), null)
  assert.equal(resolveCloudConfig({}), null)
  assert.equal(resolveCloudConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co' }), null)
  assert.equal(
    resolveCloudConfig({ VITE_SUPABASE_URL: 'not-a-url', VITE_SUPABASE_ANON_KEY: 'anon' }),
    null,
  )
  assert.equal(
    resolveCloudConfig({
      VITE_SUPABASE_URL: 'https://x.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'service_role-secret',
    }),
    null,
    'service_role key 不允许出现在前端配置里',
  )
  assert.deepEqual(
    resolveCloudConfig({ VITE_SUPABASE_URL: ' https://x.supabase.co ', VITE_SUPABASE_ANON_KEY: ' anon ' }),
    { url: 'https://x.supabase.co', anonKey: 'anon' },
  )
})

test('createOptionalCloudAuth：缺配置返回 cloud=null，构造失败给出可显示的错误', () => {
  const missing = createOptionalCloudAuth({
    env: { VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon' },
    createClient: () => {
      throw new Error('bad key')
    },
    createProfileLoader: () => async () => null,
  })
  assert.equal(missing.configured, true)
  assert.equal(missing.cloud, null)
  assert.match(missing.error ?? '', /云端初始化失败/)

  const absent = createOptionalCloudAuth({
    env: {},
    createClient: () => ({}),
    createProfileLoader: () => async () => null,
  })
  assert.deepEqual(absent, { cloud: null, supabase: null, configured: false, error: null })

  const client = {
    auth: {
      signInWithPassword: async () => ({ data: { user: null }, error: null }),
      signOut: async () => ({ error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  }
  const ok = createOptionalCloudAuth({
    env: { VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon' },
    createClient: () => client,
    createProfileLoader: () => async (id: string) => profileFor(id),
  })
  assert.equal(ok.configured, true)
  assert.equal(ok.error, null)
  assert.equal(ok.cloud?.client, client.auth)
  assert.equal(ok.supabase, client)

  const withCloud = createAuthEntry({ cloud: ok.cloud })
  assert.equal(withCloud.cloudAvailable, true)
  const local = createLocalAuthController()
  assert.equal(local.cloudAvailable, false)
})
