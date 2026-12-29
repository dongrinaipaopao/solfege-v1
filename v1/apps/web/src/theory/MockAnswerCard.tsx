import { useState } from 'react'

/**
 * 答题卡：题号即跳转入口。
 * 桌面端固定在试题右侧常驻展开；手机端默认收起，按需展开，避免把题面挤到首屏之外。
 */
export function MockAnswerCard({
  total,
  index,
  answers,
  onJump,
  onJumpFirstUnanswered,
  className = '',
}: {
  total: number
  index: number
  answers: (number | null)[]
  onJump: (next: number) => void
  onJumpFirstUnanswered: () => void
  /** 版式微调（手机端排到题面之前，桌面端回到右栏）。 */
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const answered = answers.filter(answer => answer !== null).length
  const firstUnanswered = answers.findIndex(answer => answer === null)

  return (
    <section
      aria-labelledby="mock-card-title"
      className={`exam-card rounded-card border border-line bg-card p-3 sm:p-4 lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)] lg:overflow-y-auto ${className}`}
    >
      <div className="card-caption flex items-center justify-between gap-2">
        <h2 id="mock-card-title" className="text-body font-semibold">
          答题卡
        </h2>
        <span className="text-caption text-muted">
          {answered}/{total} 已完成
        </span>
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls="mock-card-body"
        onClick={() => setOpen(current => !current)}
        className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-line px-3 text-body text-ink lg:hidden"
      >
        <span>{open ? '收起答题卡' : '展开答题卡'}</span>
        <span aria-hidden="true" className="text-muted">
          {open ? '▾' : '▸'}
        </span>
      </button>

      <div id="mock-card-body" className={`mt-3 ${open ? 'block' : 'hidden'} lg:block`}>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-label="作答进度"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={answered}
        >
          <div className="h-full rounded-full bg-blue" style={{ width: `${total === 0 ? 0 : (answered / total) * 100}%` }} />
        </div>

        <ul className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-5">
          {answers.map((answer, position) => {
            const isCurrent = position === index
            const isAnswered = answer !== null
            const state = isCurrent ? '当前' : isAnswered ? '已答' : '未答'
            const tone = isCurrent
              ? 'border-blue bg-primary text-white'
              : isAnswered
                ? 'border-blue/50 bg-primary/25 text-ink'
                : 'border-line bg-card-raised text-muted'
            return (
              <li key={position}>
                <button
                  type="button"
                  onClick={() => {
                    onJump(position)
                    // 手机上跳完就收起，把题面让出来；桌面端不受影响。
                    setOpen(false)
                  }}
                  data-answered={isAnswered}
                  aria-current={isCurrent ? 'true' : undefined}
                  aria-label={`第 ${position + 1} 题，${state}`}
                  className={`flex min-h-11 w-full items-center justify-center rounded-control border text-body font-semibold ${tone}`}
                >
                  {position + 1}
                </button>
              </li>
            )
          })}
        </ul>

        <p className="card-key mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-primary" />
            当前
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-primary/25" />
            已答
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-line" />
            未答
          </span>
        </p>

        <button
          type="button"
          onClick={() => {
            onJumpFirstUnanswered()
            setOpen(false)
          }}
          disabled={firstUnanswered < 0}
          className="mt-2 flex min-h-11 w-full items-center justify-center rounded-control border border-line px-3 text-body text-muted hover:text-ink disabled:opacity-40"
        >
          跳到首道未答
        </button>
        <p className="mt-2 text-caption text-muted">点题号直接跳题，交卷前都能改答案。</p>
      </div>
    </section>
  )
}
