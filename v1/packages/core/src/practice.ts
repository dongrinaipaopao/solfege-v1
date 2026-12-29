export type Role = 'student' | 'teacher'
export type Stars = 0 | 1 | 2 | 3

export interface Profile {
  id: string
  role: Role
  name: string
}

export interface Level {
  id: string
  songId: string
  chapter: number
  /** Global one-based position in the map. */
  index: number
  title: string
  targetStars: Exclude<Stars, 0>
}

/** Scores come from the practice engine. Percentages are in [0, 100]. */
export interface PracticeReport {
  score: number
  pitchPct: number
  completeness: number
  rhythmPct: number | null
  avgCents: number | null
}

export interface AttemptInput extends PracticeReport {
  /** UUID generated once when practice starts. Reuse it on a save retry. */
  id: string
  mode: 'follow' | 'continuous'
  songId: string
  levelId: string | null
}

export interface Attempt extends AttemptInput {
  userId: string
  createdAt: string
}

/** listAttempts and saveAttempt always use the current learner. */
export interface DataProvider {
  getProfile(): Promise<Profile | null>
  listLevels(): Promise<Level[]>
  listAttempts(): Promise<Attempt[]>
  saveAttempt(input: AttemptInput): Promise<Attempt>
}

export function starsForScore(score: number): Stars {
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new RangeError('score must be a finite percentage')
  }
  if (score >= 90) return 3
  if (score >= 75) return 2
  if (score >= 60) return 1
  return 0
}

/** An unlocked level stays open even if a later attempt scores lower. */
export function challengeProgress(levels: readonly Level[], attempts: readonly Attempt[]) {
  const best = new Map<string, Stars>()
  for (const attempt of attempts) {
    if (attempt.levelId === null) continue
    const stars = starsForScore(attempt.score)
    if (stars > (best.get(attempt.levelId) ?? 0)) best.set(attempt.levelId, stars)
  }
  let unlocked = true
  return [...levels].sort((a, b) => a.index - b.index).map(level => {
    const stars = best.get(level.id) ?? 0
    const entry = { level, stars, unlocked }
    unlocked = unlocked && stars >= level.targetStars
    return entry
  })
}
