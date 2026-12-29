import { useCallback, useEffect, useRef, useState } from 'react'
import type { DataProvider } from '@solfege/core/practice'
import { ChallengeMapView } from './ChallengeMapPage'
import { ChallengeSettlementView } from './ChallengeSettlementPage'
import { useChallengeData } from './data'
import { readSettlementHandoff, validateHandoffSession } from './handoff'
import { type SavedAttemptEvent, useSettlementController } from './settlement'
import type {
  AttemptMode,
  ChallengeSession,
  HandoffRejection,
  LevelStartPlan,
  MapNotice,
  PendingSettlementNotice,
  PracticeSelection,
  SettlementHandoff,
} from './types'

export interface ChallengePageProps {
  provider: DataProvider
  /**
   * Session the page is bound to. It must change with the data source (cloud /
   * local), the signed-in learner and the auth session generation: every read,
   * in-flight save and handed-in report is keyed by it, and an old report is
   * discarded instead of being saved into the new identity.
   */
  session: ChallengeSession
  onStartPractice?: (selection: PracticeSelection) => void | Promise<void>
  focusLevelId?: string | null
  mode?: AttemptMode
  reloadKey?: number
  onBlocked?: (plan: LevelStartPlan) => void
  /**
   * Report handed over by the practice route. The page validates it as runtime
   * input and rejects a handoff captured in another session. The host should
   * clear it in `onHandoffConsumed` so a reload cannot resettle it.
   */
  handoff?: SettlementHandoff | null
  onHandoffConsumed?: () => void
  onHandoffRejected?: (rejection: HandoffRejection) => void
  onAttemptSaved?: (event: SavedAttemptEvent) => void
  onReplay?: (selection: PracticeSelection) => void
}

/**
 * Single-route composition of the challenge map and the settlement.
 *
 * The settlement controller lives here, above both views. That is what makes
 * "return to the map while saving" safe: the save keeps running after the
 * settlement view is dismissed, and its result refreshes the map instead of being
 * dropped (previously the next level stayed locked until a manual reload).
 */
export function ChallengePage({
  provider,
  session,
  onStartPractice,
  focusLevelId = null,
  mode = 'follow',
  reloadKey = 0,
  onBlocked,
  handoff = null,
  onHandoffConsumed,
  onHandoffRejected,
  onAttemptSaved,
  onReplay,
}: ChallengePageProps) {
  const [reloadNonce, setReloadNonce] = useState(0)
  const [dismissedToken, setDismissedToken] = useState<string | null>(null)
  const [rejectionNotice, setRejectionNotice] = useState<MapNotice | null>(null)

  const data = useChallengeData(provider, session.key, reloadKey + reloadNonce)

  const handleSaved = useCallback(
    (event: SavedAttemptEvent) => {
      setReloadNonce(value => value + 1)
      // The report behind this save is now consumed; a later reload must not
      // settle it again.
      onHandoffConsumed?.()
      try {
        onAttemptSaved?.(event)
      } catch {
        // Host callback failures must not break the page.
      }
    },
    [onAttemptSaved, onHandoffConsumed],
  )

  const settlement = useSettlementController({
    provider,
    session,
    onSaved: handleSaved,
  })

  const rejectHandoff = useCallback(
    (rejection: HandoffRejection) => {
      setRejectionNotice({ kind: 'handoff-rejected', message: rejection.message })
      try {
        onHandoffRejected?.(rejection)
      } catch {
        // Host callback failures must not break the page.
      }
    },
    [onHandoffRejected],
  )

  const handledHandoff = useRef<string | null>(null)

  useEffect(() => {
    if (!handoff) return

    const parsed = readSettlementHandoff(handoff)
    const identity = `${session.key}\u0000${session.learnerId ?? ''}\u0000${
      parsed.ok
        ? `${parsed.handoff.sessionKey}\u0000${parsed.handoff.input.id}`
        : parsed.errors.join('|')
    }`
    if (handledHandoff.current === identity) return
    handledHandoff.current = identity

    if (!parsed.ok) {
      rejectHandoff({
        reason: 'invalid-handoff',
        message: `无法解析练习成绩，已作废：${parsed.errors.join('；')}`,
      })
      return
    }

    const rejection = validateHandoffSession(session, parsed.handoff)
    if (rejection) {
      rejectHandoff(rejection)
      return
    }

    setRejectionNotice(null)
    // A newly handed-in report is what the learner just finished, so it is
    // shown even when an earlier settlement was dismissed.
    setDismissedToken(null)
    settlement.begin(parsed.handoff.input, parsed.handoff.level)
  }, [
    handoff,
    session.key,
    session.learnerId,
    rejectHandoff,
    settlement.begin,
  ])

  const latest = settlement.latest
  const visibleEntry = latest && latest.token !== dismissedToken ? latest : null
  const visibleToken = visibleEntry?.token ?? null

  // Only the newest report may speak for the learner. A superseded report that
  // finishes (or fails) later must not resurface as a banner on the map.
  const pendingEntry =
    latest &&
    latest.token !== visibleToken &&
    (latest.status.kind === 'saving' || latest.status.kind === 'failed')
      ? latest
      : null

  const pendingSave: PendingSettlementNotice | null = pendingEntry
    ? {
        status: pendingEntry.status.kind === 'saving' ? 'saving' : 'failed',
        message:
          pendingEntry.status.kind === 'saving'
            ? '上一笔成绩正在后台保存，完成后会自动刷新关卡进度。'
            : `上一笔成绩保存失败：${
                pendingEntry.status.kind === 'failed' ? pendingEntry.status.message : ''
              }`,
        onRetry:
          pendingEntry.status.kind === 'failed'
            ? () => settlement.retry(pendingEntry.token)
            : undefined,
        onDiscard: () => {
          // Keep the older entries hidden: discarding the newest report must not
          // make a previously dismissed settlement pop back up.
          const remaining = settlement.entries.filter(
            entry => entry.token !== pendingEntry.token,
          )
          setDismissedToken(
            remaining.length > 0 ? remaining[remaining.length - 1].token : null,
          )
          settlement.discard(pendingEntry.token)
        },
      }
    : null

  const handleBack = useCallback(() => {
    if (visibleEntry) setDismissedToken(visibleEntry.token)
    onHandoffConsumed?.()
  }, [visibleEntry, onHandoffConsumed])

  const handleReplay = useCallback(
    (selection: PracticeSelection) => {
      if (visibleEntry) setDismissedToken(visibleEntry.token)
      onHandoffConsumed?.()
      onReplay?.(selection)
    },
    [visibleEntry, onHandoffConsumed, onReplay],
  )

  if (visibleEntry) {
    return (
      <ChallengeSettlementView
        entry={visibleEntry}
        data={data}
        onReplay={onReplay ? handleReplay : undefined}
        onBack={handleBack}
        onRetry={settlement.retry}
        onRefreshProgress={settlement.refreshProgress}
        onBlocked={onBlocked}
      />
    )
  }

  return (
    <ChallengeMapView
      data={data}
      onStartPractice={onStartPractice}
      focusLevelId={focusLevelId}
      mode={mode}
      onBlocked={onBlocked}
      notice={rejectionNotice}
      pendingSave={pendingSave}
    />
  )
}
