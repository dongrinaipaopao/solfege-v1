import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AttemptInput, DataProvider, Level } from '@solfege/core/practice'
import type { ChallengeData } from './data'
import { useChallengeData } from './data'
import { buildChallengeProgress, planLevelEntry } from './progress'
import { SettlementPanel } from './SettlementPanel'
import { type SavedAttemptEvent, type SettlementEntry, useSettlementController } from './settlement'
import type {
  ChallengeSession,
  LevelStartPlan,
  PracticeSelection,
} from './types'

export interface ChallengeSettlementViewProps {
  entry: SettlementEntry
  data: ChallengeData
  /** Replay is available only when the host wired a practice route. */
  onReplay?: (selection: PracticeSelection) => void
  onBack?: () => void
  onRetry: (token: string) => void
  onRefreshProgress: (token: string) => void
  onBlocked?: (plan: LevelStartPlan) => void
}

/**
 * Settlement view for one report entry.
 *
 * Replay goes through the same unlock guard as the map, re-evaluated against the
 * current session's progress: a level that is locked (or gone) in this session
 * never starts practice, and every accepted replay carries a fresh attempt id.
 */
export function ChallengeSettlementView({
  entry,
  data,
  onReplay,
  onBack,
  onRetry,
  onRefreshProgress,
  onBlocked,
}: ChallengeSettlementViewProps) {
  const [actionNotice, setActionNotice] = useState<string | null>(null)

  const progress = useMemo(
    () =>
      data.state.status === 'ready'
        ? buildChallengeProgress(data.state.levels, data.state.attempts)
        : null,
    [data.state],
  )

  const handleReplay = useCallback(() => {
    const level = entry.level
    if (!level) {
      setActionNotice('缺少关卡信息，无法重练本关。')
      return
    }
    if (data.state.status === 'loading') {
      setActionNotice('正在读取关卡进度，请稍后再重练。')
      return
    }
    if (data.state.status === 'login-required') {
      setActionNotice('登录状态已失效，请重新登录后再重练。')
      return
    }
    if (data.state.status === 'error' || !progress) {
      setActionNotice('关卡进度读取失败，无法确认本关是否解锁。')
      return
    }

    const plan = planLevelEntry(progress, level.id, true, {
      mode: entry.input?.mode ?? 'follow',
    })
    if (plan.kind !== 'start') {
      const message = 'message' in plan ? plan.message : '无法重练本关。'
      setActionNotice(message)
      onBlocked?.(plan)
      return
    }

    setActionNotice(null)
    onReplay?.(plan.selection)
  }, [data.state, entry.level, entry.input, onReplay, onBlocked, progress])

  const replayable = entry.level !== null && typeof onReplay === 'function'

  return (
    <SettlementPanel
      input={entry.input}
      level={entry.level}
      state={entry.status}
      onRetry={() => onRetry(entry.token)}
      onRefreshProgress={() => onRefreshProgress(entry.token)}
      onBack={onBack}
      onReplay={replayable ? handleReplay : undefined}
      actionNotice={actionNotice}
    />
  )
}

export interface ChallengeSettlementPageProps {
  provider: DataProvider
  session: ChallengeSession
  /** Parsed report snapshot; hosts should pass `SettlementHandoff.input`. */
  input: AttemptInput | null
  level?: Level | null
  reloadKey?: number
  onAttemptSaved?: (event: SavedAttemptEvent) => void
  onBack?: () => void
  onReplay?: (selection: PracticeSelection) => void
  onBlocked?: (plan: LevelStartPlan) => void
}

/**
 * Route-ready settlement container for a dedicated settlement route.
 *
 * It saves automatically with the incoming attempt id, keeps that exact input on
 * failure, and re-reads progress after success. A progress read failure never
 * turns a successful save into a failure.
 *
 * In-flight saves survive the settlement view but not this route: a host that
 * needs the save to finish after navigating back must use `ChallengePage`, whose
 * `useSettlementController` lives above the map.
 */
export function ChallengeSettlementPage({
  provider,
  session,
  input,
  level = null,
  reloadKey = 0,
  onAttemptSaved,
  onBack,
  onReplay,
  onBlocked,
}: ChallengeSettlementPageProps) {
  const data = useChallengeData(provider, session.key, reloadKey)
  const controller = useSettlementController({
    provider,
    session,
    onSaved: onAttemptSaved,
  })
  const [token, setToken] = useState<string | null>(null)

  useEffect(() => {
    if (!input) return
    setToken(controller.begin(input, level))
  }, [input, level, session.key, session.learnerId, controller.begin])

  const entry = token
    ? (controller.entries.find(candidate => candidate.token === token) ?? null)
    : null

  if (!entry) {
    return (
      <section aria-labelledby="settlement-heading">
        <h1 id="settlement-heading" className="text-display font-bold text-ink">
          练习结算
        </h1>
        <p role="alert" className="mt-4 rounded-control border border-[#f8514966] bg-[#f851491a] p-4 text-body text-[#f85149]">
          {input ? '当前会话没有可结算的成绩。' : '没有收到练习成绩。'}
        </p>
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="mt-6 min-h-11 rounded-control border border-line bg-card px-4 text-body font-semibold text-ink hover:border-blue"
          >
            返回关卡地图
          </button>
        ) : null}
      </section>
    )
  }

  return (
    <ChallengeSettlementView
      entry={entry}
      data={data}
      onReplay={onReplay}
      onBack={onBack}
      onRetry={controller.retry}
      onRefreshProgress={controller.refreshProgress}
      onBlocked={onBlocked}
    />
  )
}
