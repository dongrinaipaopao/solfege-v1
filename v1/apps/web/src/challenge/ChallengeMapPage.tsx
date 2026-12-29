import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ChallengeMap } from './ChallengeMap'
import type { ChallengeData } from './data'
import { useChallengeData } from './data'
import { formatError } from './errors'
import { buildChallengeProgress, planLevelEntry } from './progress'
import type {
  AttemptMode,
  ChallengeProgressView,
  ChallengeSession,
  DataProvider,
  LevelStartPlan,
  MapNotice,
  PendingSettlementNotice,
  PracticeSelection,
} from './types'

const EMPTY_PROGRESS: ChallengeProgressView = buildChallengeProgress([], [])

export interface ChallengeMapPageProps {
  provider: DataProvider
  /** Session the page is bound to; see `ChallengeSession`. */
  session: ChallengeSession
  /**
   * Real practice entry point. Receives only levels that passed the unlock
   * guard, plus the attempt id the practice module must keep. Omit it until the
   * practice module is wired; the page then shows an honest "pending wiring"
   * state and never fabricates a result.
   */
  onStartPractice?: (selection: PracticeSelection) => void | Promise<void>
  /** Deep link target; a locked or unknown id is refused with a notice. */
  focusLevelId?: string | null
  mode?: AttemptMode
  reloadKey?: number
  onBlocked?: (plan: LevelStartPlan) => void
  /** Notice owned by the parent route (handoff rejection, replay refusal). */
  notice?: MapNotice | null
  pendingSave?: PendingSettlementNotice | null
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="challenge-heading">
      <p className="text-caption uppercase tracking-[0.18em] text-muted">闯关</p>
      <h1 id="challenge-heading" className="mt-1 text-display font-bold text-ink">
        关卡地图
      </h1>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export interface ChallengeMapViewProps extends Omit<ChallengeMapPageProps, 'provider' | 'session'> {
  data: ChallengeData
}

/**
 * Map container that renders an already-loaded `ChallengeData`.
 *
 * Split out so the composition page can share one read (and its session key)
 * between the map and the replay guard in the settlement view.
 */
export function ChallengeMapView({
  data,
  onStartPractice,
  focusLevelId = null,
  mode = 'follow',
  onBlocked,
  notice = null,
  pendingSave = null,
}: ChallengeMapViewProps) {
  const { state, reload } = data
  const [localNotice, setLocalNotice] = useState<MapNotice | null>(null)

  const progress = useMemo(
    () => (state.status === 'ready' ? buildChallengeProgress(state.levels, state.attempts) : null),
    [state],
  )
  const canStart = typeof onStartPractice === 'function'
  const shownNotice = notice ?? localNotice

  useEffect(() => {
    if (!progress || !focusLevelId) return
    const plan = planLevelEntry(progress, focusLevelId, canStart, { mode })
    if (plan.kind === 'start') return
    const next: MapNotice = { kind: plan.kind, message: plan.message }
    setLocalNotice(previous =>
      previous && previous.kind === next.kind && previous.message === next.message ? previous : next,
    )
  }, [progress, focusLevelId, canStart, mode])

  const handleSelect = useCallback(
    (levelId: string) => {
      if (!progress) return
      const plan = planLevelEntry(progress, levelId, canStart, { mode })
      if (plan.kind === 'start') {
        setLocalNotice(null)
        try {
          const started = onStartPractice?.(plan.selection)
          if (started && typeof started.then === 'function') {
            void started.catch(error => {
              setLocalNotice({ kind: 'practice-error', message: `无法开始练习：${formatError(error)}` })
            })
          }
        } catch (error) {
          setLocalNotice({ kind: 'practice-error', message: `无法开始练习：${formatError(error)}` })
        }
        return
      }
      setLocalNotice({ kind: plan.kind, message: plan.message })
      onBlocked?.(plan)
    },
    [progress, canStart, mode, onStartPractice, onBlocked],
  )

  if (state.status === 'loading') {
    return (
      <Frame>
        <p role="status" className="rounded-control border border-line bg-card p-4 text-body text-muted">
          正在读取闯关进度…
        </p>
      </Frame>
    )
  }

  if (state.status === 'error') {
    return (
      <Frame>
        <div role="alert" className="rounded-control border border-[#f8514966] bg-[#f851491a] p-4 text-body text-[#f85149]">
          <p className="font-semibold">读取闯关进度失败：{state.message}</p>
          <button
            type="button"
            onClick={reload}
            className="mt-3 min-h-11 rounded-control border border-[#f8514988] px-4 text-body font-semibold text-ink hover:bg-[#f8514922]"
          >
            重试读取
          </button>
        </div>
      </Frame>
    )
  }

  if (state.status === 'login-required') {
    return (
      <Frame>
        <p role="status" className="rounded-control border border-line bg-card p-4 text-body text-muted">
          请先登录或进入演示身份，再开始闯关。
        </p>
      </Frame>
    )
  }

  return (
    <div>
      {pendingSave ? <PendingSaveBanner pending={pendingSave} /> : null}
      <ChallengeMap
        profile={state.profile}
        progress={progress ?? EMPTY_PROGRESS}
        canStart={canStart}
        notice={shownNotice}
        focusLevelId={focusLevelId}
        onSelectLevel={handleSelect}
      />
    </div>
  )
}

function PendingSaveBanner({ pending }: { pending: PendingSettlementNotice }) {
  return (
    <div
      data-pending-save={pending.status}
      className="mb-4 rounded-control border border-[#d2992266] bg-[#d299221a] p-3 text-body"
    >
      <p className="font-semibold text-[#d29922]">{pending.message}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {pending.onRetry ? (
          <button
            type="button"
            onClick={pending.onRetry}
            className="min-h-11 rounded-control border border-[#d2992288] px-4 text-body font-semibold text-ink hover:bg-[#d2992222]"
          >
            重试保存
          </button>
        ) : null}
        {pending.onDiscard ? (
          <button
            type="button"
            onClick={pending.onDiscard}
            className="min-h-11 rounded-control border border-line px-4 text-body font-semibold text-muted hover:border-blue"
          >
            丢弃这笔成绩
          </button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Route-ready map container: reads real provider data, applies the unlock guard
 * and delegates the actual recording to the injected practice callback.
 */
export function ChallengeMapPage({ provider, session, ...viewProps }: ChallengeMapPageProps) {
  const data = useChallengeData(provider, session.key, viewProps.reloadKey ?? 0)
  return <ChallengeMapView data={data} {...viewProps} />
}
