import { useCallback, useEffect, useState } from 'react'
import type { DataProvider } from '@solfege/core/practice'
import { formatError } from './errors'
import type { ChallengeLoadState } from './types'

/**
 * Loads the three provider reads the challenge map needs.
 *
 * The reads run in parallel, but a signed-out session is not an error: when
 * `getProfile()` resolves to null the state is `login-required` even if
 * `listAttempts()` rejected because the learner is not authenticated. A real
 * read failure with a profile present stays an error the page can retry.
 *
 * `listAttempts` is always scoped by the provider to the current learner; the
 * challenge layer never invents attempts or a demo identity.
 */
export async function loadChallengeData(provider: DataProvider): Promise<ChallengeLoadState> {
  const [profileResult, levelsResult, attemptsResult] = await Promise.allSettled([
    provider.getProfile(),
    provider.listLevels(),
    provider.listAttempts(),
  ])

  if (profileResult.status === 'rejected') throw profileResult.reason
  if (profileResult.value === null) return { status: 'login-required' }

  if (levelsResult.status === 'rejected') throw levelsResult.reason
  if (attemptsResult.status === 'rejected') throw attemptsResult.reason

  return {
    status: 'ready',
    profile: profileResult.value,
    levels: levelsResult.value,
    attempts: attemptsResult.value,
  }
}

export interface ChallengeData {
  state: ChallengeLoadState
  reload: () => void
  /** Session key the returned state was read for. */
  sessionKey: string
}

interface StoredRead {
  requestKey: string
  state: ChallengeLoadState
}

/**
 * Container hook for the map and settlement pages.
 *
 * `provider` and `sessionKey` must be stable within one session. The hook keys
 * every read by `sessionKey`, so a provider that swaps identity in place
 * (sign-out, account switch, cloud → local) immediately reports `loading`
 * instead of rendering the previous learner's name and levels, and a late reply
 * from the previous session is dropped.
 */
export function useChallengeData(
  provider: DataProvider,
  sessionKey: string,
  reloadKey = 0,
): ChallengeData {
  const [nonce, setNonce] = useState(0)
  const requestKey = `${sessionKey}\u0000${reloadKey}\u0000${nonce}`
  const [stored, setStored] = useState<StoredRead>({
    requestKey,
    state: { status: 'loading' },
  })
  const reload = useCallback(() => {
    setNonce(value => value + 1)
  }, [])

  useEffect(() => {
    let active = true
    const key = requestKey

    loadChallengeData(provider).then(
      next => {
        if (active) setStored({ requestKey: key, state: next })
      },
      error => {
        if (active) {
          setStored({
            requestKey: key,
            state: { status: 'error', message: formatError(error) },
          })
        }
      },
    )

    return () => {
      active = false
    }
  }, [provider, requestKey])

  const state = stored.requestKey === requestKey ? stored.state : { status: 'loading' as const }

  return { state, reload, sessionKey }
}
