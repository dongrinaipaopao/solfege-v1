import type { Stars } from './types'

/**
 * 关卡结算规则（纯函数，便于单测）。
 *
 * 正确率 ≥100% 三星，≥80% 两星，≥60% 一星；低于 60% 不得星，
 * 但练习点仍按答对题数发放，保证“练了就有反馈”。
 */
export function starsForCorrect(correct: number, total: number): Stars {
  if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return 0
  if (correct < 0) return 0
  const ratio = correct / total
  if (ratio >= 1) return 3
  if (ratio >= 0.8) return 2
  if (ratio >= 0.6) return 1
  return 0
}

/** 练习点：答对一题 2 点，最高连击额外加点。 */
export function pointsFor(correct: number, maxCombo: number): number {
  const safeCorrect = Number.isFinite(correct) ? Math.max(0, Math.floor(correct)) : 0
  const safeCombo = Number.isFinite(maxCombo) ? Math.max(0, Math.floor(maxCombo)) : 0
  return safeCorrect * 2 + safeCombo
}

export function isNewBest(previous: number, next: number): boolean {
  return next > previous
}


/**
 * 连击推进：答错时如果还有音准担当的护盾，连击保留并消耗护盾。
 * 返回新的连击数与护盾是否被消耗。
 */
export function nextCombo(
  isRight: boolean,
  combo: number,
  shieldAvailable: boolean,
  shieldUsed: boolean,
): { combo: number; shielded: boolean } {
  if (isRight) return { combo: combo + 1, shielded: false }
  if (shieldAvailable && !shieldUsed && combo > 0) return { combo, shielded: true }
  return { combo: 0, shielded: false }
}

/** 提示：返回一个尚未排除的错误选项下标；没有可排除的返回 null。 */
export function hintOption(
  answer: number,
  optionCount: number,
  hidden: readonly number[],
): number | null {
  for (let index = 0; index < optionCount; index += 1) {
    if (index !== answer && !hidden.includes(index)) return index
  }
  return null
}
