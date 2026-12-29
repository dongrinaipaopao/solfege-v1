import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * 全局错误边界（现场演示兜底）。
 *
 * 为什么需要：React 的渲染异常会导致整棵树卸载，页面上只剩白屏 —— 现场演示
 * 最尴尬的情况。这里把异常接住，展示一句可读的说明、一个「重新加载」和一个
 * 「回到首页」，让人至少能继续往下走。
 *
 * 边界内的错误只记到 console，不上报、不写入学习数据（AGENTS.md：不虚构数据）。
 */
interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  error: Error | null
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // 只在控制台留痕，便于现场排查；不发送到任何外部服务。
    console.error('[AppErrorBoundary]', error, info.componentStack)
  }

  private reload = () => {
    window.location.reload()
  }

  private goHome = () => {
    window.location.assign('/')
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <main className="sea atlas route-error px-4 py-10">
        <section className="rounded-card border border-line bg-card p-5" role="alert">
          <p className="text-caption font-semibold text-blue">出了点问题</p>
          <h1 className="mt-2 text-title font-bold leading-tight">这个页面没能打开</h1>
          <p className="mt-2 text-body leading-relaxed text-muted">
            你的练习记录存在本机，不会因为这次出错丢失。可以先重新加载，或者回到首页换一关。
          </p>
          <p className="mt-3 rounded-control border border-line bg-card-raised px-3 py-2 text-caption text-muted break-words">
            {error.message || '未知错误'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.reload}
              className="flex min-h-11 flex-1 items-center justify-center rounded-control bg-primary px-4 text-body font-semibold text-white"
            >
              重新加载
            </button>
            <button
              type="button"
              onClick={this.goHome}
              className="flex min-h-11 flex-1 items-center justify-center rounded-control border border-line px-4 text-body text-muted hover:text-ink"
            >
              回到首页
            </button>
          </div>
        </section>
      </main>
    )
  }
}
