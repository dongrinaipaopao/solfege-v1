import { useState, type FormEvent } from 'react'
import { useAuth } from './AuthContext'
import { SignedInRedirect } from './RequireRole'

/**
 * 登录/离线入口。主控只需挂路由：<Route path="/login" element={<LoginPage />} />。
 *
 * 演示与云端在入口处显式区分，避免把本机数据误认为云端数据。
 * 未配置云端（`AuthProvider` 的 `cloudAvailable === false`）时：
 *   - 不渲染云端表单，直接给出“本机演示模式”主按钮；
 *   - 页面仍然完全可用，不需要任何 Supabase 配置或网络。
 */
export function LoginPage({ showDemoAccounts = false }: { showDemoAccounts?: boolean }) {
  const { error, clearError, signIn, enterLocalDemo, cloudAvailable } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const message = localError ?? error

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError(null)
    clearError()
    setBusy(true)
    try {
      await signIn(email, password)
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : '登录失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  function handleLocalDemo() {
    setLocalError(null)
    clearError()
    enterLocalDemo()
  }

  return (
    <SignedInRedirect>
      <section className="rounded-card border border-line bg-card p-5 sm:p-6">
        <h1 className="text-display font-bold">{cloudAvailable ? '登录' : '本机演示模式'}</h1>
        <p className="mt-2 text-body text-muted">
          {cloudAvailable
            ? '云端账号可把练习报告保存到服务器，教师能看到你提交的班级作业。'
            : '无需注册，打开就能跟唱、测音或跟着谱子练节奏。'}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-control border border-line bg-card-raised p-3">
            <p className="text-body font-semibold text-blue">本机演示</p>
            <p className="mt-1 text-caption text-muted">记录只存在当前浏览器。换设备或清除网站数据后无法查看。</p>
          </div>
          <div className="rounded-control border border-line bg-card-raised p-3">
            <p className="text-body font-semibold">云端模式</p>
            <p className="mt-1 text-caption text-muted">
              {cloudAvailable
                ? '换设备登录可继续练习，退出后隐藏账号数据。'
                : '此版本未启用云端登录。练习记录不会上传。'}
            </p>
          </div>
        </div>

        {cloudAvailable ? (
          <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
            <div>
              <label className="text-body font-medium" htmlFor="login-email">
                邮箱
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={event => {
                  setEmail(event.target.value)
                  setLocalError(null)
                  clearError()
                }}
                className="mt-1.5 min-h-11 w-full rounded-control border border-line bg-canvas px-3 text-body text-ink outline-none focus:border-blue"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="text-body font-medium" htmlFor="login-password">
                密码
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={event => {
                  setPassword(event.target.value)
                  setLocalError(null)
                  clearError()
                }}
                className="mt-1.5 min-h-11 w-full rounded-control border border-line bg-canvas px-3 text-body text-ink outline-none focus:border-blue"
                placeholder="至少 6 位"
              />
            </div>

            {message ? (
              <p
                className="rounded-control border border-line bg-card-raised px-3 py-2 text-caption text-ink"
                role="alert"
              >
                {message}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-control bg-primary px-4 text-body font-semibold text-white disabled:opacity-60"
            >
              {busy ? '登录中…' : '登录云端账号'}
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-3">
            {message ? (
              <p
                className="rounded-control border border-line bg-card-raised px-3 py-2 text-caption text-ink"
                role="alert"
              >
                {message}
              </p>
            ) : null}
            <button
              type="button"
              onClick={handleLocalDemo}
              disabled={busy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-control bg-primary px-4 text-body font-semibold text-white disabled:opacity-60"
            >
              进入本机演示模式（离线）
            </button>
            <p className="text-caption text-muted">
              使用本机学生身份进入。
            </p>
          </div>
        )}

        {cloudAvailable ? (
          <div className="mt-5 border-t border-line pt-5">
            <button
              type="button"
              onClick={handleLocalDemo}
              disabled={busy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-control border border-line bg-card-raised px-4 text-body font-semibold text-ink disabled:opacity-60"
            >
              本机演示模式（离线）
            </button>
            <p className="mt-2 text-caption text-muted">
              演示模式使用本机学生身份，与云端账号完全分开。
            </p>
          </div>
        ) : null}

        {showDemoAccounts && cloudAvailable ? (
          <div className="mt-5 rounded-control border border-line bg-canvas p-3 text-caption text-muted">
            <p className="font-semibold text-ink">本地 seed 演示账号（仅本地环境）</p>
            <p className="mt-1">教师：teacher@demo.local / demo1234</p>
            <p>学生：student@demo.local / demo1234</p>
            <p>隔离测试：other@demo.local / demo1234（不同班）</p>
          </div>
        ) : null}
      </section>
    </SignedInRedirect>
  )
}
