import { starsForScore } from '@solfege/core/practice'
import type { Attempt, AttemptInput, DataProvider, Stars } from '@solfege/core/practice'
import { assertValidAttemptInput } from './attempt'
import { formatError } from './errors'
import type { SaveResult } from './types'

/**
 * Stars for a score that came back from the provider.
 *
 * The provider may normalize on write (the local one stores two decimals, so
 * 74.999 becomes 75). Stars are always recomputed from the stored value with the
 * same core rule the map uses, which keeps the settlement and the map in
 * agreement at a threshold. A provider that returns an unusable score yields
 * null instead of throwing inside render.
 */
export function starsForStoredScore(score: unknown): Stars | null {
  if (typeof score !== 'number') return null
  try {
    return starsForScore(score)
  } catch {
    return null
  }
}

/**
 * Highest historical stars for one level, ignoring the attempt being saved.
 *
 * Attempts from other levels and independent practice (levelId = null) are not
 * considered. Invalid historical scores are skipped instead of breaking the UI.
 */
export function bestStarsForLevel(
  attempts: readonly Attempt[],
  levelId: string | null,
  excludeIds: readonly string[] = [],
): Stars {
  if (levelId === null) return 0
  const excluded = new Set(excludeIds)
  let best: Stars = 0
  for (const attempt of attempts) {
    if (attempt.levelId !== levelId || excluded.has(attempt.id)) continue
    const stars = starsForStoredScore(attempt.score)
    if (stars !== null && stars > best) best = stars
  }
  return best
}

/**
 * Saves one completed attempt and re-reads progress for the current learner.
 *
 * A failed save rejects and leaves the caller holding the exact same input, so a
 * retry reuses the attempt id. A successful save stays successful even when the
 * follow-up `listAttempts` read fails; that is reported as `progressWarning` and
 * the best-star fields stay null, because the history is unknown.
 */
export async function saveChallengeAttempt(
  provider: DataProvider,
  input: AttemptInput,
): Promise<SaveResult> {
  assertValidAttemptInput(input)

  const attempt = await provider.saveAttempt(input)

  // The stored attempt is authoritative: it carries the provider's normalized
  // score and level. `input` is only the fallback id to exclude from history.
  const stars = starsForStoredScore(attempt.score)

  let prior: Attempt[] | null = null
  let progressWarning: string | null = null
  try {
    prior = await provider.listAttempts()
  } catch (error) {
    progressWarning = `成绩已保存，但重新读取进度失败：${formatError(error)}`
  }

  const levelId = attempt.levelId ?? null
  const previousBest = prior
    ? bestStarsForLevel(prior, levelId, [attempt.id, input.id])
    : null
  const appliesToChallenge = levelId !== null
  const bestStars =
    previousBest === null || stars === null
      ? null
      : ((previousBest > stars ? previousBest : stars) as Stars)

  return {
    attempt,
    stars,
    previousBest,
    bestStars,
    isNewBest:
      previousBest !== null &&
      stars !== null &&
      appliesToChallenge &&
      stars > previousBest,
    appliesToChallenge,
    progressWarning,
  }
}
