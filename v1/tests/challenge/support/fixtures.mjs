// Test-only fixtures. These never ship in the app or seed; the challenge module
// has no demo attempts and always reads real DataProvider data.
//
// The provider double below follows the C2 contract that the module relies on:
// every read and write is scoped to the current learner, a repeated submission
// of the same content returns the stored record, different content under the
// same id is a conflict, and the stored score is normalized (74.999 → 75) like
// the local IndexedDB provider does.

const TITLES = [
  '小星星',
  '两只老虎',
  '欢乐颂',
  '生日歌',
  '送别',
  '茉莉花',
  '浏阳河',
  '采蘑菇的小姑娘',
  '让我们荡起双桨',
  '歌唱祖国',
  '音阶练习',
  '三度模进',
  '五声音阶',
  '切分节奏',
  '附点节奏',
  'C 大调视唱',
  'G 大调视唱',
  'F 大调视唱',
  '二声部入门',
  '综合模拟',
]

export const STUDENT = { id: 'student-1', role: 'student', name: '测试学生' }
export const OTHER_STUDENT = { id: 'student-2', role: 'student', name: '另一位学生' }

let uuidSequence = 0

/** Deterministic but well-formed UUID for attempt ids. */
export function uuid(sequence = ++uuidSequence) {
  return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`
}

/** 20 levels in 4 chapters of 5, index 1..20, all with a one-star target. */
export const LEVELS = TITLES.map((title, zeroBased) => ({
  id: `level-${zeroBased + 1}`,
  songId: `song-${zeroBased + 1}`,
  chapter: Math.floor(zeroBased / 5) + 1,
  index: zeroBased + 1,
  title,
  targetStars: 1,
}))

let attemptSequence = 0

export function makeAttempt(overrides = {}) {
  attemptSequence += 1
  const createdAt = new Date(Date.UTC(2024, 8, 1, 0, 0, attemptSequence)).toISOString()
  return {
    id: uuid(),
    userId: STUDENT.id,
    createdAt,
    mode: 'follow',
    songId: 'song-1',
    levelId: 'level-1',
    score: 80,
    pitchPct: 80,
    completeness: 90,
    rhythmPct: 70,
    avgCents: 12,
    ...overrides,
  }
}

export function makeInput(overrides = {}) {
  return {
    id: uuid(),
    mode: 'follow',
    songId: 'song-1',
    levelId: 'level-1',
    score: 92,
    pitchPct: 93,
    completeness: 96,
    rhythmPct: 88,
    avgCents: 9,
    ...overrides,
  }
}

/** A promise plus its setters, used to control provider timing in tests. */
export function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const CONTENT_FIELDS = [
  'id',
  'mode',
  'songId',
  'levelId',
  'score',
  'pitchPct',
  'completeness',
  'rhythmPct',
  'avgCents',
]

export function sameAttemptContent(left, right) {
  return CONTENT_FIELDS.every(field => left[field] === right[field])
}

function clone(attempt) {
  return { ...attempt }
}

export class MemoryProvider {
  constructor({
    profile = STUDENT,
    levels = LEVELS,
    attempts = [],
    normalizeScore = score => Math.round(score * 100) / 100,
  } = {}) {
    this.profile = profile
    this.levels = levels
    this.attempts = attempts.map(clone)
    this.normalizeScore = normalizeScore
    this.saveCalls = []
    this.saveLog = []
    this.listAttemptsCalls = 0
    this.listLevelsCalls = 0
    this.saveError = null
    this.listAttemptsError = null
    this.listLevelsError = null
    this.getProfileError = null
    this.gates = new Map()
    this.attemptSequence = 0
  }

  /** Simulates an account switch on a provider instance that stays alive. */
  setProfile(profile) {
    this.profile = profile
  }

  /** A save with this attempt id waits for the returned deferred. */
  gateFor(id) {
    const existing = this.gates.get(id)
    if (existing) return existing
    const gate = deferred()
    this.gates.set(id, gate)
    return gate
  }

  async getProfile() {
    if (this.getProfileError) throw this.getProfileError
    return this.profile
  }

  async listLevels() {
    this.listLevelsCalls += 1
    if (this.listLevelsError) throw this.listLevelsError
    return this.levels.map(level => ({ ...level }))
  }

  async listAttempts() {
    this.listAttemptsCalls += 1
    if (this.listAttemptsError) throw this.listAttemptsError
    if (!this.profile) throw new Error('未登录，无法读取成绩')
    return this.attempts
      .filter(attempt => attempt.userId === this.profile.id)
      .map(clone)
  }

  async saveAttempt(input) {
    this.saveCalls.push({ ...input })
    this.saveLog.push({ input: { ...input }, userId: this.profile?.id ?? null })

    const gate = this.gates.get(input.id)
    if (gate) {
      this.gates.delete(input.id)
      await gate.promise
    }

    if (this.saveError) throw this.saveError
    if (!this.profile) throw new Error('未登录，无法保存成绩')

    const existing = this.attempts.find(attempt => attempt.id === input.id)
    if (existing) {
      if (existing.userId === this.profile.id && sameAttemptContent(existing, input)) {
        return clone(existing)
      }
      throw new Error('成绩 id 冲突：同一 id 已存在不同内容')
    }

    this.attemptSequence += 1
    const saved = {
      ...input,
      score: this.normalizeScore(input.score),
      userId: this.profile.id,
      createdAt: new Date(Date.UTC(2024, 9, 1, 0, 0, this.attemptSequence)).toISOString(),
    }
    this.attempts.push(saved)
    return clone(saved)
  }
}

/** Levels whose target stars are configurable, for unlock-chain tests. */
export function makeLevels(targetStars = () => 1) {
  return LEVELS.map((level, index) => ({
    ...level,
    targetStars: targetStars(index),
  }))
}
