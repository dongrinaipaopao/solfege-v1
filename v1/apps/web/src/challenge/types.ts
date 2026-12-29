import type {
  Attempt,
  AttemptInput,
  DataProvider,
  Level,
  PracticeReport,
  Profile,
  Stars,
} from '@solfege/core/practice'

export type { Attempt, AttemptInput, DataProvider, Level, PracticeReport, Profile, Stars }

export type AttemptMode = AttemptInput['mode']

/**
 * The host session that the challenge pages are bound to.
 *
 * `key` must change whenever the provider source (cloud / local), the signed-in
 * learner, or the auth session generation changes. The pages use it to
 * invalidate late reads, in-flight saves and handed-in reports from an older
 * session; the host must also unmount or re-key the page on identity changes.
 */
export interface ChallengeSession {
  key: string
  /** Current learner id, or null when nobody is signed in. */
  learnerId: string | null
}

/** What the challenge page hands to the practice module when a level starts. */
export interface PracticeSelection {
  level: Level
  songId: string
  mode: AttemptMode
  /**
   * Fresh id for the attempt this run will produce. The practice module must
   * keep it for the report it hands back, and every save retry reuses it.
   */
  attemptId: string
}

/**
 * What the practice module returns when recording finishes.
 *
 * `id` is generated once when practice starts and must be reused when saving is
 * retried. The challenge layer adds `levelId` because practice does not own the
 * challenge map.
 */
export interface PracticeResult {
  id: string
  mode: AttemptMode
  songId: string
  report: PracticeReport
}

/**
 * Report handed from practice to the settlement route.
 *
 * The session fields are captured when practice finishes. A handoff from an
 * older session is rejected instead of being saved into the current learner.
 */
export interface SettlementHandoff {
  sessionKey: string
  learnerId: string | null
  input: AttemptInput
  level: Level | null
}

export type HandoffRejectionReason =
  | 'invalid-handoff'
  | 'session-mismatch'
  | 'learner-mismatch'

/** Why a handoff was discarded before any save was attempted. */
export interface HandoffRejection {
  reason: HandoffRejectionReason
  message: string
}

/** A level with the current learner's highest result and unlock state. */
export interface ChallengeLevelView {
  level: Level
  stars: Stars
  unlocked: boolean
  /** Highest-scoring attempt for this level, or null when never attempted. */
  bestAttempt: Attempt | null
  /** For locked levels, the level whose target still blocks the chain. */
  requiredLevel: Level | null
  requiredStars: Exclude<Stars, 0> | null
}

export interface ChallengeChapterView {
  chapter: number
  levels: ChallengeLevelView[]
  unlockedCount: number
  starsEarned: number
  starsTotal: number
}

export interface ChallengeProgressView {
  levels: ChallengeLevelView[]
  chapters: ChallengeChapterView[]
  totalLevels: number
  unlockedCount: number
  starsEarned: number
  starsTotal: number
  /** First level that still misses its target, or null when all are cleared. */
  frontier: Level | null
}

/** Result of checking one level id against the learner's progress. */
export type LevelAccess =
  | { kind: 'playable'; level: Level; stars: Stars; bestAttempt: Attempt | null }
  | {
      kind: 'locked'
      level: Level
      requiredLevel: Level | null
      requiredStars: Exclude<Stars, 0>
    }
  | { kind: 'missing'; levelId: string }

/** Result of planning a click on a level, including the real wiring gap. */
export type LevelStartPlan =
  | { kind: 'start'; selection: PracticeSelection }
  | {
      kind: 'locked'
      level: Level
      requiredLevel: Level | null
      requiredStars: Exclude<Stars, 0>
      message: string
    }
  | { kind: 'missing'; levelId: string; message: string }
  | {
      kind: 'practice-unavailable'
      level: Level
      selection: PracticeSelection
      message: string
    }
  | {
      kind: 'practice-error'
      level: Level | null
      message: string
    }

/** Notice rendered above the map after a refused entry or a start failure. */
export type MapNotice = {
  kind:
    | 'locked'
    | 'missing'
    | 'practice-unavailable'
    | 'practice-error'
    | 'handoff-rejected'
  message: string
}

export type ChallengeLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'login-required' }
  | { status: 'ready'; profile: Profile; levels: Level[]; attempts: Attempt[] }

/**
 * Progress read back after a save. `progressWarning` keeps a saved attempt
 * successful.
 *
 * `stars` comes from the provider-stored score, not from the raw handed-in
 * report, so a value rounded at persistence (74.999 → 75) shows the same stars
 * as the map. `previousBest` / `bestStars` stay null when the history read
 * failed: a saved attempt is then never reported as "this level's best".
 */
export interface SaveResult {
  attempt: Attempt
  stars: Stars | null
  previousBest: Stars | null
  bestStars: Stars | null
  isNewBest: boolean
  appliesToChallenge: boolean
  progressWarning: string | null
}

/**
 * One report's settlement state.
 *
 * `stale` means the report can no longer be saved in this session: it must not
 * reach the provider and must not be retried.
 */
export type SettlementState =
  | { kind: 'saving' }
  | { kind: 'invalid'; errors: string[] }
  | { kind: 'failed'; message: string }
  | { kind: 'stale'; message: string }
  | ({ kind: 'saved' } & SaveResult)

/** A save that outlived the settlement view, shown again above the map. */
export interface PendingSettlementNotice {
  status: 'saving' | 'failed'
  message: string
  onRetry?: () => void
  onDiscard?: () => void
}
