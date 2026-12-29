import type { ReactNode } from 'react'
import type { Role } from '@solfege/core/practice'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { canAccess } from './session'

function GuardLoading() {
  return (
    <div className="rounded-card border border-line bg-card p-5 text-body text-muted" role="status">
      正在恢复登录状态…
    </div>
  )
}

function AccessDenied() {
  return (
    <section className="rounded-card border border-line bg-card p-5" role="alert">
      <h1 className="text-heading font-semibold">无权访问</h1>
      <p className="mt-2 text-body text-muted">
        当前账号没有这个页面的权限。学生只能查看本人数据；教师页面只对教师开放。
      </p>
      <Link
        to="/"
        className="mt-4 inline-flex min-h-11 items-center rounded-control px-1 text-body text-blue hover:underline"
      >
        返回首页
      </Link>
    </section>
  )
}

/**
 * 路由级角色守卫（UX 层）。
 * 真正的数据隔离在 Supabase RLS；这里只避免渲染无权页面。
 */
export function RequireRole({
  allow,
  children,
  denied,
}: {
  allow: readonly Role[]
  children: ReactNode
  denied?: ReactNode
}) {
  const { session, status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <GuardLoading />
  if (session.mode === 'signed-out') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (!canAccess(session, allow)) {
    return <>{denied ?? <AccessDenied />}</>
  }
  return <>{children}</>
}

/** 登录页/公开页使用：已登录则回到来源页（只接受站内路径）。 */
export function SignedInRedirect({ children }: { children: ReactNode }) {
  const { session, status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <GuardLoading />
  if (session.mode !== 'signed-out') {
    const raw = (location.state as { from?: unknown } | null)?.from
    const target = typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
    return <Navigate to={target} replace />
  }
  return <>{children}</>
}
