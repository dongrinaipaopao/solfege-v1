import type { StudioState } from './studio'
import type { Stars, TheoryAttempt } from './types'

export interface TheoryProgress {
  points: number
  upgrades: Record<string, number>
  bestStars: Record<string, Stars>
  attempts: TheoryAttempt[]
  /** ADR-017：已移出近期列表的记录，旧存档没有此字段。 */
  archive?: TheoryAttempt[]
  /** 已领取的团员（按累计星数解锁）。 */
  members: string[]
  importedBalances?: string[]
  /** ADR-025：琴行经营，旧存档没有此字段。 */
  studio?: StudioState
}

export const RECENT_LIMIT = 50

export function allAttempts(progress: TheoryProgress) {
  return progress.archive?.length ? progress.archive.concat(progress.attempts) : progress.attempts
}

/** ADR-040。只拦已经写入的那一轮，不以选项相同或用时接近推测重复。 */
export function alreadySettled(progress: TheoryProgress, levelId: string, roundId?: string) {
  if (!roundId) return false
  const same = (a: TheoryAttempt) => a.levelId === levelId && a.roundId === roundId
  return progress.attempts.some(same) || Boolean(progress.archive?.some(same))
}

export interface UpgradeDef {
  id: string
  name: string
  description: string
  /** 每一级的价格；长度即最高等级。 */
  costs: number[]
}

export interface MemberDef {
  id: string
  name: string
  specialty: string
  /** 累计星数达到后自动解锁。 */
  unlockStars: number
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'room',
    name: '琴房',
    description: '每关结算额外 +1 练习点，等级叠加',
    costs: [10, 25],
  },
  {
    id: 'instrument',
    name: '乐器架',
    description: '每局可排除一个错误选项，等级即次数',
    costs: [15, 30],
  },
]

export const MEMBERS: readonly MemberDef[] = [
  { id: 'pitch', name: '音准担当', specialty: '每局第一次答错不断连击', unlockStars: 3 },
  { id: 'rhythm', name: '节奏担当', specialty: '每答对一题额外 +1 练习点', unlockStars: 6 },
  { id: 'theory', name: '理论担当', specialty: '结算时提醒本关最容易错的点', unlockStars: 9 },
]

export function emptyProgress(): TheoryProgress {
  return { points: 0, upgrades: {}, bestStars: {}, attempts: [], members: [] }
}

export function totalStars(progress: TheoryProgress): number {
  return Object.values(progress.bestStars).reduce<number>((sum, value) => sum + value, 0)
}

export function upgradeLevel(progress: TheoryProgress, id: string): number {
  return progress.upgrades[id] ?? 0
}

export function nextUpgradeCost(progress: TheoryProgress, id: string): number | null {
  const definition = UPGRADES.find(item => item.id === id)
  if (!definition) return null
  const level = upgradeLevel(progress, id)
  return definition.costs[level] ?? null
}

/** 本局实际入账：基础分 + 琴房加成 + 节奏担当加成。 */
export function creditedPoints(
  progress: TheoryProgress,
  basePoints: number,
  correct: number,
): number {
  const room = upgradeLevel(progress, 'room')
  const rhythm = progress.members.includes('rhythm') ? correct : 0
  return basePoints + room + rhythm
}

/** 结算入账：入账点数已在尝试里算好，这里只刷新最佳星与团员解锁。 */
export function applyAttempt(progress: TheoryProgress, attempt: TheoryAttempt): TheoryProgress {
  const next: TheoryProgress = {
    ...progress,
    attempts: [...progress.attempts, attempt].slice(-RECENT_LIMIT),
  }
  if (progress.attempts.length >= RECENT_LIMIT) {
    next.archive = [...(progress.archive ?? []), ...progress.attempts.slice(0, 1 - RECENT_LIMIT)]
  }
  if (attempt.kind === 'review') return next
  const previous = progress.bestStars[attempt.levelId] ?? 0
  next.bestStars = { ...progress.bestStars, [attempt.levelId]: attempt.stars > previous ? attempt.stars : previous }
  next.points += attempt.points
  next.members = MEMBERS.filter(member => totalStars(next) >= member.unlockStars).map(
    member => member.id,
  )
  return next
}

export interface PurchaseResult {
  ok: boolean
  reason?: 'storage' | 'unknown-upgrade' | 'max-level' | 'not-enough-points'
  progress: TheoryProgress
}

/** 升级扣点；失败时返回原因，不改动进度。 */
export function applyPurchase(progress: TheoryProgress, id: string): PurchaseResult {
  const definition = UPGRADES.find(item => item.id === id)
  if (!definition) return { ok: false, reason: 'unknown-upgrade', progress }
  const level = upgradeLevel(progress, id)
  const cost = definition.costs[level]
  if (cost === undefined) return { ok: false, reason: 'max-level', progress }
  if (progress.points < cost) return { ok: false, reason: 'not-enough-points', progress }
  return {
    ok: true,
    progress: {
      ...progress,
      points: progress.points - cost,
      upgrades: { ...progress.upgrades, [id]: level + 1 },
    },
  }
}
