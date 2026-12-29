import type { TheoryQuestion } from './types'

// 每个数组保存「显示位置 → 原始选项下标」，判分与草稿作答一直使用后者。
export function shuffleOptions(questions: readonly TheoryQuestion[], random = Math.random): number[][] {
  return questions.map(q => {
    const order = q.options.map((_, i) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const previous = order[i]
      order[i] = order[j]
      order[j] = previous
    }
    return order
  })
}

export function readOrders(value: unknown, questions: readonly TheoryQuestion[]): number[][] | undefined {
  if (!Array.isArray(value) || value.length !== questions.length) return
  for (const [i, q] of questions.entries()) {
    const order = value[i]
    if (!Array.isArray(order) || order.length !== q.options.length ||
        !q.options.every((_, index) => order.includes(index))) return
  }
  return value
}
