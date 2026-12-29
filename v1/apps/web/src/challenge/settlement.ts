import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Attempt, AttemptInput, DataProvider, Level, Stars } from '@solfege/core/practice'
import { parseAttemptInput, validateHandoffConsistency } from './attempt'
import { formatError } from './errors'
import { bestStarsForLevel, saveChallengeAttempt, starsForStoredScore } from './save'
import type { ChallengeSession, SettlementState } from './types'

/** One report plus the state of the save attempt that belongs to it. */
export interface SettlementEntry {
  /** Session-scoped report identity; every async result is bound to it. */
  token: string
  sessionKey: string
  learnerId: string | null
  /** Immutable snapshot used by every retry; null when the report was invalid. */
  input: AttemptInput | null
  level: Level | null
  status: SettlementState
}

export interface SavedAttemptEvent {
  token: string
  sessionKey: string
  attempt: Attempt
}

export interface SettlementControllerOptions {
  provider: DataProvider
  session: ChallengeSession
  onSaved?: (event: SavedAttemptEvent) => void
}

export interface SettlementController {
  /** Entries that belong to the current session, oldest first. */
  entries: readonly SettlementEntry[]
  /** Latest entry for the current session, or null when there is no report. */
  latest: SettlementEntry | null
  /** Starts (or joins) the settlement for one report; returns its token. */
  begin: (input: unknown, level: Level | null) => string
  /** Retries a failed save with the snapshot taken when it was handed in. */
  retry: (token: string) => void
  /** Re-reads history after a saved attempt and recomputes the best stars. */
  refreshProgress: (token: string) => void
  /** Forgets a report; an in-flight save finishes without rendering. */
  discard: (token: string) => void
  has: (token: string) => boolean
}

/** Stable token for one report inside one session. */
export function settlementToken(sessionKey: string, attemptId: string): string {
  return `${sessionKey}\u0000${attemptId}`
}

let invalidSequence = 0

function invalidToken(sessionKey: string): string {
  invalidSequence += 1
  return `${sessionKey}\u0000invalid-${invalidSequence}`
}

function sessionMatches(
  session: ChallengeSession,
  key: string,
  learnerId: string | null,
): boolean {
  return session.key === key && session.learnerId === learnerId
}

function entryMatchesSession(entry: SettlementEntry, session: ChallengeSession): boolean {
  return sessionMatches(session, entry.sessionKey, entry.learnerId)
}

/**
 * Owns the save lifecycle of handed-in practice reports.
 *
 * The hook is usable above the settlement view: the composition page keeps it
 * mounted while the map is shown, so a save that is still in flight when the
 * learner presses "返回关卡地图" still reaches the map read and unlocks the next
 * level.
 *
 * Every asynchronous result is bound to the token and the session it started
 * from:
 *
 * - a report replaced by a newer one never overwrites the newer report's state;
 * - a save started in another session never reports success and can never be
 *   retried, so an old report cannot be written into a new learner;
 * - retries reuse the snapshot taken for that token, not the current props.
 */
export function useSettlementController({
  provider,
  session,
  onSaved,
}: SettlementControllerOptions): SettlementController {
  const [entries, setEntries] = useState<SettlementEntry[]>([])

  const entriesRef = useRef(entries)
  entriesRef.current = entries
  const runningRef = useRef<Set<string>>(new Set())
  const mountedRef = useRef(true)
  const providerRef = useRef(provider)
  providerRef.current = provider
  const sessionRef = useRef(session)
  sessionRef.current = session
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Old-session entries are dropped for good, so going back to the same learner
  // cannot resurrect a report that was already invalidated by a session change.
  useEffect(() => {
    setEntries(current => {
      const next = current.filter(entry => entryMatchesSession(entry, session))
      return next.length === current.length ? current : next
    })
  }, [session.key, session.learnerId])

  const activeEntries = useMemo(
    () => entries.filter(entry => entryMatchesSession(entry, session)),
    [entries, session.key, session.learnerId],
  )

  const patch = useCallback(
    (token: string, update: (entry: SettlementEntry) => SettlementEntry) => {
      setEntries(current =>
        current.map(entry => (entry.token === token ? update(entry) : entry)),
      )
    },
    [],
  )

  const readEntry = useCallback(
    (token: string) => entriesRef.current.find(entry => entry.token === token) ?? null,
    [],
  )

  /**
   * Adds one entry per token.
   *
   * A host can call `begin` twice in one tick (a replayed effect, a route that
   * remounts synchronously). `entriesRef` only reflects committed state, so the
   * state updater itself has to stay idempotent; the save is separately guarded
   * by `runningRef`.
   */
  const addEntry = useCallback((entry: SettlementEntry) => {
    setEntries(list =>
      list.some(item => item.token === entry.token) ? list : [...list, entry],
    )
  }, [])

  const markStale = useCallback(
    (token: string, message: string) => {
      patch(token, entry => ({ ...entry, status: { kind: 'stale', message } }))
    },
    [patch],
  )

  const startSave = useCallback(
    (token: string, snapshot: AttemptInput, startedIn: ChallengeSession) => {
      if (runningRef.current.has(token)) return
      runningRef.current.add(token)
      const activeProvider = providerRef.current

      saveChallengeAttempt(activeProvider, snapshot).then(
        result => {
          runningRef.current.delete(token)
          if (!mountedRef.current) return

          if (!sessionMatches(sessionRef.current, startedIn.key, startedIn.learnerId)) {
            markStale(token, '保存完成时会话已变更，这笔成绩不会计入当前身份。')
            return
          }

          patch(token, entry => ({ ...entry, status: { kind: 'saved', ...result } }))
          try {
            onSavedRef.current?.({
              token,
              sessionKey: startedIn.key,
              attempt: result.attempt,
            })
          } catch {
            // A host callback failure must not turn a saved attempt into a failure.
          }
        },
        error => {
          runningRef.current.delete(token)
          if (!mountedRef.current) return

          if (!sessionMatches(sessionRef.current, startedIn.key, startedIn.learnerId)) {
            markStale(token, '会话已变更，旧成绩的保存结果已作废，不能重试到当前身份。')
            return
          }

          patch(token, entry => ({
            ...entry,
            status: { kind: 'failed', message: formatError(error) },
          }))
        },
      )
    },
    [markStale, patch],
  )

  const begin = useCallback(
    (rawInput: unknown, level: Level | null) => {
      const current = sessionRef.current
      const parsed = parseAttemptInput(rawInput)
      const rawId = parsed.ok
        ? parsed.input.id
        : typeof (rawInput as { id?: unknown } | null)?.id === 'string' &&
            (rawInput as { id: string }).id.trim() !== ''
          ? (rawInput as { id: string }).id
          : null
      const token = rawId ? settlementToken(current.key, rawId) : invalidToken(current.key)

      // Repeated handoffs of the same report (effect replay, navigation restore)
      // never produce a second save.
      if (readEntry(token)) return token

      const snapshot = parsed.ok ? parsed.input : null
      const consistency = parsed.ok
        ? validateHandoffConsistency(parsed.input, level)
        : parsed.errors

      if (consistency.length > 0) {
        addEntry({
          token,
          sessionKey: current.key,
          learnerId: current.learnerId,
          input: snapshot,
          level,
          status: { kind: 'invalid', errors: consistency },
        })
        return token
      }

      addEntry({
        token,
        sessionKey: current.key,
        learnerId: current.learnerId,
        input: snapshot,
        level,
        status: { kind: 'saving' },
      })
      if (snapshot) startSave(token, snapshot, current)
      return token
    },
    [addEntry, readEntry, startSave],
  )

  const retry = useCallback(
    (token: string) => {
      const entry = readEntry(token)
      if (!entry || entry.input === null) return
      if (entry.status.kind !== 'failed') return
      if (runningRef.current.has(token)) return
      if (!entryMatchesSession(entry, sessionRef.current)) {
        markStale(token, '会话已变更，这笔成绩已作废，不能重试到当前身份。')
        return
      }

      patch(token, current => ({ ...current, status: { kind: 'saving' } }))
      startSave(token, entry.input, {
        key: entry.sessionKey,
        learnerId: entry.learnerId,
      })
    },
    [markStale, patch, readEntry, startSave],
  )

  const refreshProgress = useCallback(
    (token: string) => {
      const entry = readEntry(token)
      if (!entry || entry.status.kind !== 'saved') return
      if (!entryMatchesSession(entry, sessionRef.current)) return

      const savedAttemptId = entry.status.attempt.id
      const inputId = entry.input?.id ?? null

      providerRef.current.listAttempts().then(
        attempts => {
          if (!mountedRef.current) return
          if (!entryMatchesSession(entry, sessionRef.current)) return

          patch(token, current => {
            if (current.status.kind !== 'saved') return current
            const saved = current.status
            const stars = starsForStoredScore(saved.attempt.score)
            const previousBest = bestStarsForLevel(attempts, saved.attempt.levelId, [
              savedAttemptId,
              ...(inputId ? [inputId] : []),
            ])
            const bestStars =
              stars === null ? null : ((previousBest > stars ? previousBest : stars) as Stars)
            return {
              ...current,
              status: {
                ...saved,
                stars,
                previousBest,
                bestStars,
                isNewBest:
                  stars !== null && saved.appliesToChallenge && stars > previousBest,
                progressWarning: null,
              },
            }
          })
        },
        error => {
          if (!mountedRef.current) return
          patch(token, current =>
            current.status.kind === 'saved'
              ? {
                  ...current,
                  status: {
                    ...current.status,
                    progressWarning: `重新读取进度失败：${formatError(error)}`,
                  },
                }
              : current,
          )
        },
      )
    },
    [patch, readEntry],
  )

  const discard = useCallback((token: string) => {
    setEntries(current => current.filter(entry => entry.token !== token))
  }, [])

  const has = useCallback((token: string) => readEntry(token) !== null, [readEntry])

  return {
    entries: activeEntries,
    latest: activeEntries.length > 0 ? activeEntries[activeEntries.length - 1] : null,
    begin,
    retry,
    refreshProgress,
    discard,
    has,
  }
}
