import type { ReactNode } from 'react'
import { starsForScore } from '@solfege/core/practice'
import type { AttemptInput, Level, Stars as StarValue } from '@solfege/core/practice'
import { Stars } from './Stars'
import type { SettlementState } from './types'

export interface SettlementPanelProps {
  /** Parsed report snapshot, or null when the handed-in report was invalid. */
  input: AttemptInput | null
  level: Level | null
  state: SettlementState
  onRetry?: () => void
  onRefreshProgress?: () => void
  onBack?: () => void
  onReplay?: () => void
  /** Refusal message for a replay that the current session does not allow. */
  actionNotice?: string | null
}

/**
 * Formats a value that may come from an untrusted report.
 *
 * The panel used to call `toFixed` on whatever it was given, so one missing
 * `pitchPct` (or a string `avgCents`) crashed the whole settlement container.
 * Rendering now tolerates any input and shows a placeholder instead.
 */
function formatNumber(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function formatPercent(value: unknown): string {
  return value === null ? '—' : `${formatNumber(value)}%`
}

function formatCents(value: unknown): string {
  return value === null ? '—' : `${formatNumber(value)} 音分`
}

/** Uses the core rule instead of duplicating star thresholds in the UI. */
function starCount(score: unknown): StarValue | null {
  if (typeof score !== 'number') return null
  try {
    return starsForScore(score)
  } catch {
    return null
  }
}

function ScoreStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control bg-card-raised px-2 py-2 text-center">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="text-body font-semibold text-ink">{value}</dd>
    </div>
  )
}

function AlertBlock({
  tone,
  title,
  children,
}: {
  tone: 'error' | 'warning' | 'success'
  title: string
  children?: ReactNode
}) {
  const classes = {
    error: 'border-[#f8514966] bg-[#f851491a] text-[#f85149]',
    warning: 'border-[#d2992266] bg-[#d299221a] text-[#d29922]',
    success: 'border-[#3fb95066] bg-[#3fb9501a] text-ink',
  }[tone]
  return (
    <div role="alert" className={`rounded-control border p-3 text-body ${classes}`}>
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  )
}

/**
 * Presentational settlement. The container owns the save lifecycle; this panel
 * renders saving, invalid, stale, failed and saved states.
 *
 * An invalid or stale report shows its error first and never renders the score
 * card or a retry button: nothing was sent to the provider, and retrying the
 * same payload cannot succeed.
 */
export function SettlementPanel({
  input,
  level,
  state,
  onRetry,
  onRefreshProgress,
  onBack,
  onReplay,
  actionNotice = null,
}: SettlementPanelProps) {
  const blocked = state.kind === 'invalid' || state.kind === 'stale'
  const heading = level
    ? `第 ${level.index} 关 · ${level.title}`
    : input?.levelId
      ? `关卡 ${input.levelId}`
      : '独立练习'

  const currentStars: StarValue | null =
    state.kind === 'saved' ? state.stars : starCount(input?.score)

  return (
    <section
      aria-labelledby="settlement-heading"
      data-settlement-state={state.kind}
      data-attempt-id={input?.id ?? undefined}
    >
      <p className="text-caption uppercase tracking-[0.18em] text-muted">结算</p>
      <h1 id="settlement-heading" className="mt-1 text-display font-bold text-ink">
        练习结算
      </h1>
      <p className="mt-1 text-body text-muted">{heading}</p>

      {blocked ? (
        <div className="mt-4" aria-live="polite">
          <AlertBlock
            tone="error"
            title={
              state.kind === 'invalid'
                ? '成绩数据不合法，无法保存。'
                : '这笔成绩已作废，不能保存。'
            }
          >
            {state.kind === 'invalid' ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-caption">
                {state.errors.map(error => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-caption">{state.message}</p>
            )}
            <p className="mt-2 text-caption">
              本次没有向数据源写入任何成绩，可以安全返回关卡地图。
            </p>
          </AlertBlock>
        </div>
      ) : (
        <div className="mt-6 rounded-card border border-line bg-card p-5 text-center">
          <p className="text-[52px] font-extrabold leading-none text-[#3fb950]">
            {formatNumber(input?.score)}
            <span className="ml-1 text-body font-normal text-muted">分</span>
          </p>
          <div className="mt-3 flex items-center justify-center gap-2">
            {currentStars === null ? (
              <span className="text-body text-muted">本次星数待确认</span>
            ) : (
              <>
                <Stars value={currentStars} size={22} />
                <span className="text-body text-muted">本次 {currentStars} 星</span>
              </>
            )}
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <ScoreStat label="音准" value={formatPercent(input?.pitchPct)} />
            <ScoreStat label="完整度" value={formatPercent(input?.completeness)} />
            <ScoreStat label="时值" value={formatPercent(input?.rhythmPct)} />
            <ScoreStat label="平均音分" value={formatCents(input?.avgCents)} />
          </dl>
        </div>
      )}

      <div className="mt-4 space-y-3" aria-live="polite">
        {state.kind === 'saving' ? (
          <p
            role="status"
            className="rounded-control border border-line bg-card-raised p-3 text-body text-muted"
          >
            正在保存成绩…
          </p>
        ) : null}

        {state.kind === 'failed' ? (
          <AlertBlock tone="error" title={`保存失败：${state.message}`}>
            <p className="mt-1 text-caption">
              成绩仍保留在当前页面，重试会沿用同一次成绩，不会重复计分。
            </p>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 min-h-11 rounded-control border border-[#f8514988] px-4 text-body font-semibold text-ink hover:bg-[#f8514922]"
              >
                重试保存
              </button>
            ) : null}
          </AlertBlock>
        ) : null}

        {state.kind === 'saved' ? (
          <div
            role="status"
            className="rounded-control border border-[#3fb95066] bg-[#3fb9501a] p-3 text-body"
          >
            <p className="font-semibold text-[#3fb950]">已保存</p>
            {state.appliesToChallenge ? (
              state.bestStars !== null && state.previousBest !== null ? (
                <p className="mt-1 text-ink">
                  本关最高 {state.bestStars} 星
                  {state.isNewBest ? <span className="ml-2 text-[#d29922]">新纪录</span> : null}
                </p>
              ) : (
                <p className="mt-1 text-muted">
                  本关最高星数暂不可用：历史进度没有读到，只能确认本次成绩已保存。
                </p>
              )
            ) : (
              <p className="mt-1 text-muted">独立练习不计入闯关进度。</p>
            )}
            {state.stars === null ? (
              <p className="mt-1 text-[#d29922]">
                服务端返回的分数不在 0–100 内，本次星数无法确认。
              </p>
            ) : null}
            <p className="mt-2 text-caption text-muted">
              成绩 id：<code>{state.attempt.id}</code>
              {' · '}
              <time dateTime={state.attempt.createdAt}>{state.attempt.createdAt}</time>
            </p>
          </div>
        ) : null}

        {state.kind === 'saved' && state.progressWarning ? (
          <AlertBlock tone="warning" title={state.progressWarning}>
            {onRefreshProgress ? (
              <button
                type="button"
                onClick={onRefreshProgress}
                className="mt-3 min-h-11 rounded-control border border-[#d2992288] px-4 text-body font-semibold text-ink hover:bg-[#d2992222]"
              >
                重新读取进度
              </button>
            ) : null}
          </AlertBlock>
        ) : null}

        {actionNotice ? (
          <AlertBlock tone="warning" title={actionNotice} />
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 rounded-control border border-line bg-card px-4 text-body font-semibold text-ink hover:border-blue"
          >
            返回关卡地图
          </button>
        ) : null}
        {!blocked && onReplay ? (
          <button
            type="button"
            onClick={onReplay}
            className="min-h-11 rounded-control border border-blue bg-primary/15 px-4 text-body font-semibold text-blue hover:bg-primary/25"
          >
            重练本关
          </button>
        ) : null}
      </div>
    </section>
  )
}
