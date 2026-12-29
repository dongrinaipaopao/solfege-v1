import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from './AuthContext'

const roleLabel = { student: '学生', teacher: '教师' } as const

/** 应用壳里显示当前身份，明确区分“云端”与“本机演示”。 */
export function SessionBadge() {
  const { session } = useAuth()
  if (session.mode === 'signed-out') return null

  const mode = session.mode === 'cloud' ? '云端' : '本机演示'
  return (
    <span className="inline-flex items-center gap-1.5 rounded-control border border-line bg-card-raised px-2 py-1 text-caption text-muted">
      <span className={session.mode === 'cloud' ? 'text-blue' : 'text-ink'}>{mode}</span>
      <span aria-hidden="true">·</span>
      <span className="text-ink">{session.name}</span>
      <span aria-hidden="true">·</span>
      <span>{roleLabel[session.role]}</span>
    </span>
  )
}

/** 登出按钮；云端登出会清空会话视图。 */
export function LogoutButton() {
  const { session, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (session.mode === 'signed-out') {
    return (
      <Link to="/login" className="text-caption text-blue hover:underline">
        登录
      </Link>
    )
  }

  async function handleSignOut() {
    setError(null)
    setBusy(true)
    try {
      await signOut()
    } catch (error) {
      setError(error instanceof Error ? error.message : '退出失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      {error ? (
        <span className="text-caption text-ink" role="alert">
          {error}
        </span>
      ) : null}
      <button
        type="button"
        onClick={handleSignOut}
        disabled={busy}
        className="min-h-9 rounded-control border border-line px-2 text-caption text-muted hover:border-blue hover:text-blue disabled:opacity-60"
      >
        {busy ? '退出中…' : session.mode === 'cloud' ? '退出登录' : '退出演示'}
      </button>
    </span>
  )
}
