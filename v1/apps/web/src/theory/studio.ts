import { dayKey } from './calendar'
export { dayKey } from './calendar'
import { compareMastery, hasMastered, masteryFor, wrongEntries } from './review'
import { allAttempts, totalStars, type TheoryProgress } from './room'
import type { TheoryLevel } from './types'
import { integer, record } from './validate'
import { THEORY_LEVELS } from './levels'
import { hasLessonScores } from './scoreCatalog'

/**
 * 琴行经营（ADR-025–027）。经营资源只来自学习：口碑按星数、已掌握知识点和交付订单推导，
 * 订单从薄弱知识点里抽，练到要求才能交付。经营效果不改变星级、掌握度与判分。
 */

export interface StudioOrder {
  id: string
  levelId: string
  student: string
  kind: OrderKind
  reward: number
  /** 下单时刻；只认这之后完成的整关结算。 */
  issuedAt: string
  delivered?: boolean
  /** 交付后的回执，避免后买的设施改变历史报酬。 */
  paid?: number
}

export type OrderKind = 'wrong' | 'weak' | 'new' | 'review'

export const JOURNAL = [
  {
    count: 1, gift: '贝壳风铃', title: '第一串风铃',
    body: '开店前，我把贝壳风铃挂在了门背后。第一位学员推门时，它一声也没响。下课那会儿，门一开，海风刚好进来，把最后一个音接上了。',
  },
  {
    count: 3, gift: '手绘地图', title: '谱子背面的地图',
    body: '收拾桌子时，我在谱子背面发现了一张小地图。从车站到琴房，三个拐弯都画上了休止符。旁边还写着一句话，“走累了，就在这里歇一拍。”',
  },
  {
    count: 7, gift: '靠窗的椅子', title: '留给海的一把椅子',
    body: '傍晚我们办了一场小小的演奏会。靠窗的椅子一直空着，我想收起来，大家却说那是留给海的。谢幕时，一阵浪花拍在岸上。我听见掌声了。',
  },
]

export function journalCount(delivered: number) {
  return JOURNAL.filter(page => delivered >= page.count).length
}

/** 交付要求：下单后整关正确率不低于 80%（即 2 星线）。 */
export const ORDER_PASS_PERCENT = 80

export const SPECIAL_LESSONS = {
  coach: { name: '陪练课', bonus: 2, target: ORDER_PASS_PERCENT },
  stage: { name: '挑战课', bonus: 5, target: 100 },
} as const
export type LessonMode = keyof typeof SPECIAL_LESSONS
interface SpecialLesson {
  orderId: string
  mode: LessonMode
}

export interface StudioDecor {
  /** 不设置时跟随当前口碑。 */
  room?: number
  /** 收纳的设施仍保有订单加成。 */
  hidden?: string[]
}

export interface StudioState {
  /** 本地日期 YYYY-MM-DD；换日刷新订单，未交付的作废。 */
  day: string
  orders: StudioOrder[]
  special?: SpecialLesson
  album?: Record<string, number>
  decor?: StudioDecor
  /** 累计交付订单数，计入口碑。 */
  delivered: number
}

const ORDER_REWARD: Record<OrderKind, number> = { wrong: 5, weak: 4, new: 3, review: 2 }

export function isStudioOrder(value: unknown): value is StudioOrder {
  if (!value || typeof value !== 'object') return false
  const order = value as StudioOrder
  return typeof order.id === 'string' && typeof order.levelId === 'string' && typeof order.student === 'string' &&
    typeof order.kind === 'string' && Object.hasOwn(ORDER_REWARD, order.kind) &&
    order.reward === ORDER_REWARD[order.kind] &&
    typeof order.issuedAt === 'string' && Number.isFinite(Date.parse(order.issuedAt)) &&
    (order.delivered === undefined || typeof order.delivered === 'boolean') &&
    (order.paid === undefined || (order.delivered === true && Number.isSafeInteger(order.paid) && order.paid >= 0))
}

export function isSpecialLesson(value: unknown, orders: readonly StudioOrder[]): value is SpecialLesson {
  if (!value || typeof value !== 'object') return false
  const lesson = value as SpecialLesson
  return (lesson.mode === 'coach' || lesson.mode === 'stage') && orders.some(order => order.id === lesson.orderId)
}

export interface ReputationTier {
  name: string
  /** 达到该等级所需口碑。 */
  min: number
}

export const REPUTATION_TIERS: readonly ReputationTier[] = [
  { name: '街角琴房', min: 0 },
  { name: '社区琴行', min: 15 },
  { name: '海湾音乐教室', min: 40 },
  { name: '港口艺术中心', min: 80 },
  { name: '海港音乐厅', min: 140 },
]

export interface FacilityDef {
  id: string
  name: string
  description: string
  cost: number
  /** 需要的口碑等级下标。 */
  tier: number
}

/** 设施只买一次，每件让每笔订单 +1 练习点；存在 progress.upgrades 里。 */
export const FACILITIES: readonly FacilityDef[] = [
  { id: 'piano', name: '立式钢琴', description: '每笔订单 +1 练习点', cost: 12, tier: 0 },
  { id: 'metronome', name: '节拍器', description: '每笔订单 +1 练习点', cost: 18, tier: 1 },
  { id: 'soundproof', name: '隔音墙', description: '每笔订单 +1 练习点', cost: 30, tier: 2 },
  { id: 'lamp', name: '海景吊灯', description: '每笔订单 +1 练习点', cost: 45, tier: 3 },
  { id: 'lounge', name: '候课休息区', description: '每笔订单 +1 练习点', cost: 60, tier: 4 },
]

export type BadgeKind = 'fish' | 'whale' | 'jelly' | 'star'

// 保持旧版名字顺序，同一天同一位置仍是同一个学员。
export const STUDENTS = [
  { name: '小鱼', badge: 'fish', wish: '我想学会自己看谱，少依赖录音。' },
  { name: '阿澄', badge: 'whale', wish: '进乐团之前，我想打好基础。' },
  { name: '珊珊', badge: 'jelly', wish: '能陪我把练习册上的难点过一遍吗？' },
  { name: '海川', badge: 'star', wish: '我和搭档约好，周末一起排练！' },
  { name: '小鸥', badge: 'fish', wish: '我想把第一小节弹给妈妈听。' },
  { name: '星禾', badge: 'jelly', wish: '下次合奏，我想跟上大家！' },
  { name: '浪浪', badge: 'whale', wish: '我想把海浪的声音写进谱子里。' },
  { name: '贝贝', badge: 'star', wish: '下周轮到我给合唱团伴奏了！' },
  { name: '潮生', badge: 'fish', wish: '我想在汇演前练得更稳一点。' },
  { name: '若汐', badge: 'jelly', wish: '老师，今天我想试试独立读谱。' },
] as const

export const LETTERS_PER_STUDENT = 3

function knownStudent(name: string) {
  return STUDENTS.some(student => student.name === name)
}

function validLetterCount([name, n]: [string, unknown]) {
  return knownStudent(name) && typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= LETTERS_PER_STUDENT
}

export function readAlbum(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  return Object.fromEntries(Object.entries(value).filter(validLetterCount))
}

export function isAlbum(value: unknown): value is Record<string, number> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(validLetterCount)
}

export function isDecor(value: unknown, upgrades: Record<string, unknown>): value is StudioDecor {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const { room, hidden } = value as StudioDecor
  return (room === undefined || (Number.isInteger(room) && room >= 0 && room < REPUTATION_TIERS.length)) &&
    (hidden === undefined || (Array.isArray(hidden) && new Set(hidden).size === hidden.length &&
      hidden.every(id => FACILITIES.some(item => item.id === id) && upgrades[id] === 1)))
}

export function isStoredStudio(value: unknown, upgrades: Record<string, unknown>): value is StudioState {
  return record(value) && typeof value.day === 'string' && integer(value.delivered) &&
    Array.isArray(value.orders) && value.orders.every(isStudioOrder) &&
    new Set(value.orders.map(order => order.id)).size === value.orders.length &&
    (value.album === undefined || isAlbum(value.album)) &&
    (value.decor === undefined || isDecor(value.decor, upgrades)) &&
    (value.special === undefined || isSpecialLesson(value.special, value.orders))
}

export function roomIndex(studio: StudioState, tier: number) {
  return Math.min(studio.decor?.room ?? tier, tier)
}

export function displayedFacilities(progress: TheoryProgress) {
  const hidden = progress.studio?.decor?.hidden
  return ownedFacilities(progress).filter(id => !hidden?.includes(id))
}

export function arrangeStudio(progress: TheoryProgress, decor: StudioDecor, levels: readonly TheoryLevel[]): StudioResult {
  const changeRoom = decor.room !== progress.studio?.decor?.room
  if (!isDecor(decor, progress.upgrades) ||
      (changeRoom && decor.room !== undefined && decor.room > tierIndex(reputation(progress, levels)))) {
    return { ok: false, reason: 'locked', progress }
  }
  const studio = { ...studioOf(progress) }
  if (decor.room === undefined && !decor.hidden?.length) delete studio.decor
  else studio.decor = decor
  return { ok: true, progress: { ...progress, studio } }
}

export function emptyStudio(day = ''): StudioState {
  return { day, orders: [], delivered: 0 }
}

export function studioOf(progress: TheoryProgress): StudioState {
  return progress.studio ?? emptyStudio()
}

export function masteredCount(progress: TheoryProgress, levels: readonly TheoryLevel[]): number {
  return levels.filter(level => hasMastered(masteryFor(progress, level.id))).length
}

/** 口碑 = 累计星数 + 已掌握知识点 × 3 + 交付订单数。 */
export function reputation(progress: TheoryProgress, levels: readonly TheoryLevel[]): number {
  return totalStars(progress) + masteredCount(progress, levels) * 3 + studioOf(progress).delivered
}

export function tierIndex(score: number): number {
  let index = 0
  REPUTATION_TIERS.forEach((tier, i) => {
    if (score >= tier.min) index = i
  })
  return index
}

/** 每天的订单数随口碑等级增加：2、3、4、4、4。 */
export function orderSlots(tier: number): number {
  return Math.min(4, 2 + tier)
}

export function ownedFacilities(progress: TheoryProgress): string[] {
  return FACILITIES.filter(item => (progress.upgrades[item.id] ?? 0) > 0).map(item => item.id)
}

export function orderBonus(progress: TheoryProgress): number {
  return ownedFacilities(progress).length
}

function hash(text: string): number {
  let value = 0
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0
  return value
}

/** 选题顺序：有未订正错题 → 练过但未掌握（最弱优先）→ 没练过（按考纲）→ 已掌握的复习。 */
export function pickOrderLevels(
  progress: TheoryProgress,
  levels: readonly TheoryLevel[],
  count: number,
): { level: TheoryLevel; kind: OrderKind }[] {
  levels = levels.filter(hasLessonScores)
  const picked: { level: TheoryLevel; kind: OrderKind }[] = []
  const used = new Set<string>()
  const push = (level: TheoryLevel, kind: OrderKind) => {
    if (picked.length >= count || used.has(level.id)) return
    used.add(level.id)
    picked.push({ level, kind })
  }
  const known = new Set(levels.map(level => level.id))
  const wrongCount = new Map<string, number>()
  for (const entry of wrongEntries(progress)) {
    if (known.has(entry.levelId)) wrongCount.set(entry.levelId, (wrongCount.get(entry.levelId) ?? 0) + 1)
  }
  const byWrong = [...wrongCount.entries()].sort((a, b) => b[1] - a[1])
  for (const [id] of byWrong) push(levels.find(level => level.id === id)!, 'wrong')

  const mastery = levels.map(level => ({ level, mastery: masteryFor(progress, level.id) }))
  mastery
    .filter(item => item.mastery.answered > 0 && !hasMastered(item.mastery))
    .sort((a, b) => compareMastery(a.mastery, b.mastery))
    .forEach(item => push(item.level, 'weak'))
  mastery.filter(item => item.mastery.answered === 0).forEach(item => push(item.level, 'new'))

  const lastPlayed = new Map<string, string>()
  for (const attempt of allAttempts(progress)) lastPlayed.set(attempt.levelId, attempt.finishedAt)
  mastery
    .filter(item => item.mastery.answered > 0)
    .sort((a, b) => (lastPlayed.get(a.level.id) ?? '').localeCompare(lastPlayed.get(b.level.id) ?? ''))
    .forEach(item => push(item.level, 'review'))
  return picked
}

/** 同一天内保持原订单；换日（或首次进店）按当前学习情况重新生成。 */
export function refreshOrders(
  progress: TheoryProgress,
  levels: readonly TheoryLevel[],
  now: Date,
): TheoryProgress {
  const today = dayKey(now)
  const studio = studioOf(progress)
  if (studio.day === today) return progress
  const slots = orderSlots(tierIndex(reputation(progress, levels)))
  const issuedAt = now.toISOString()
  const orders = pickOrderLevels(progress, levels, slots).map(({ level, kind }, index) => ({
    id: `${today}-${index}`,
    levelId: level.id,
    student: STUDENTS[hash(`${today}:${index}`) % STUDENTS.length].name,
    kind,
    reward: ORDER_REWARD[kind],
    issuedAt,
  }))
  const next = { ...studio, day: today, orders }
  delete next.special
  return { ...progress, studio: next }
}

/** 只认出单后的整关成绩，不四舍五入到达标线。 */
export function orderBest(progress: TheoryProgress, order: StudioOrder): number | null {
  let best: number | null = null
  const since = Date.parse(order.issuedAt)
  for (const attempt of allAttempts(progress)) {
    if (attempt.kind === 'review' || attempt.levelId !== order.levelId || !(Date.parse(attempt.finishedAt) >= since)) continue
    if (attempt.total > 0 && attempt.correct >= 0 && attempt.correct <= attempt.total) {
      best = Math.max(best ?? 0, Math.floor(attempt.correct * 100 / attempt.total))
    }
  }
  return best
}

export function orderReady(progress: TheoryProgress, order: StudioOrder): boolean {
  return (orderBest(progress, order) ?? 0) >= ORDER_PASS_PERCENT
}

export function specialFor(studio: StudioState, order: StudioOrder) {
  return studio.special?.orderId === order.id ? SPECIAL_LESSONS[studio.special.mode] : null
}

export function specialLocked(progress: TheoryProgress): boolean {
  const studio = studioOf(progress)
  const chosen = studio.orders.find(order => order.id === studio.special?.orderId)
  return Boolean(chosen && (chosen.delivered || orderReady(progress, chosen)))
}

export function orderPayout(progress: TheoryProgress, order: StudioOrder): number {
  if (order.delivered && order.paid !== undefined) return order.paid
  const lesson = specialFor(studioOf(progress), order)
  const earned = lesson && (orderBest(progress, order) ?? 0) >= lesson.target
  return order.reward + orderBonus(progress) + (earned ? lesson.bonus : 0)
}

export interface StudioResult {
  ok: boolean
  reason?: 'storage' | 'unknown-order' | 'delivered' | 'not-ready' | 'unknown-facility' | 'owned' | 'locked' | 'not-enough-points' | 'lesson-locked' | 'swap-changed'
  progress: TheoryProgress
}

export interface SwapOffer {
  originalId: string
  originalLevel: string
  replacement: StudioOrder
  mode: LessonMode | null
  best: number | null
  base: number
}

/** 只给无法继续的订单推荐一堂未排的内置课。换课沿用原出单时间。 */
export function swapOffer(progress: TheoryProgress, orderId: string, levels: readonly TheoryLevel[]): SwapOffer | null {
  const studio = studioOf(progress)
  const old = studio.orders.find(o => o.id === orderId)
  if (!old || old.delivered || orderReady(progress, old)) return null
  const original = levels.find(level => level.id === old.levelId)
  if (original && hasLessonScores(original)) return null
  const free = THEORY_LEVELS.filter(level => !studio.orders.some(o => o.levelId === level.id))
  const [choice] = pickOrderLevels(progress, free, 1)
  if (!choice) return null
  let id = old.id + '-r'
  while (studio.orders.some(o => o.id === id)) id += 'r'
  const replacement: StudioOrder = {
    id, levelId: choice.level.id, student: old.student, issuedAt: old.issuedAt,
    kind: choice.kind, reward: ORDER_REWARD[choice.kind],
  }
  return {
    originalId: old.id, originalLevel: old.levelId, replacement,
    mode: studio.special?.orderId === old.id ? studio.special.mode : null,
    best: orderBest(progress, replacement), base: replacement.reward + orderBonus(progress),
  }
}

export function swapLesson(progress: TheoryProgress, offer: SwapOffer, levels: readonly TheoryLevel[]): StudioResult {
  const current = swapOffer(progress, offer.originalId, levels)
  // 两份快照均由 swapOffer 创建。即使另一页只变更了加成或达标状态，也要重新预览。
  if (!current || JSON.stringify(current) !== JSON.stringify(offer)) {
    return { ok: false, reason: 'swap-changed', progress }
  }
  const studio = studioOf(progress)
  const { originalId, replacement, mode, best } = current
  const next = { ...studio, orders: studio.orders.map(o => o.id === originalId ? replacement : o) }
  if (mode) {
    if ((best ?? 0) >= ORDER_PASS_PERCENT) delete next.special
    else next.special = { orderId: replacement.id, mode }
  }
  return { ok: true, progress: { ...progress, studio: next } }
}

/** 一个排课名额，直到所选学员达标前可调整，不可事后追发奖励。 */
export function scheduleSpecial(progress: TheoryProgress, orderId: string, mode: LessonMode | null): StudioResult {
  const studio = studioOf(progress)
  const order = studio.orders.find(item => item.id === orderId)
  if (!order) return { ok: false, reason: 'unknown-order', progress }
  if (order.delivered || orderReady(progress, order) || specialLocked(progress) ||
    (mode === null && studio.special?.orderId !== orderId)) {
    return { ok: false, reason: 'lesson-locked', progress }
  }
  const next = { ...studio }
  if (mode === null) delete next.special
  else next.special = { orderId, mode }
  return { ok: true, progress: { ...progress, studio: next } }
}

/** 交付订单：入账一次，标记已交付，口碑 +1。 */
export function deliverOrder(progress: TheoryProgress, orderId: string): StudioResult {
  const studio = studioOf(progress)
  const order = studio.orders.find(item => item.id === orderId)
  if (!order) return { ok: false, reason: 'unknown-order', progress }
  if (order.delivered) return { ok: false, reason: 'delivered', progress }
  if (!orderReady(progress, order)) return { ok: false, reason: 'not-ready', progress }
  const paid = orderPayout(progress, order)
  const album = { ...studio.album }
  if (knownStudent(order.student)) {
    album[order.student] = Math.min(LETTERS_PER_STUDENT, (album[order.student] ?? 0) + 1)
  }
  return {
    ok: true,
    progress: {
      ...progress,
      points: progress.points + paid,
      studio: {
        ...studio,
        album,
        delivered: studio.delivered + 1,
        orders: studio.orders.map(item => (item.id === orderId ? { ...item, delivered: true, paid } : item)),
      },
    },
  }
}

export function buyFacility(
  progress: TheoryProgress,
  id: string,
  levels: readonly TheoryLevel[],
): StudioResult {
  const facility = FACILITIES.find(item => item.id === id)
  if (!facility) return { ok: false, reason: 'unknown-facility', progress }
  if ((progress.upgrades[id] ?? 0) > 0) return { ok: false, reason: 'owned', progress }
  if (tierIndex(reputation(progress, levels)) < facility.tier) return { ok: false, reason: 'locked', progress }
  if (progress.points < facility.cost) return { ok: false, reason: 'not-enough-points', progress }
  return {
    ok: true,
    progress: { ...progress, points: progress.points - facility.cost, upgrades: { ...progress.upgrades, [id]: 1 } },
  }
}
