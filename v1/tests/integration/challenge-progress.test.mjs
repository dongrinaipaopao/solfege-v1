// C2/C3 闯关契约回归测试：直接加载 packages/core/src/practice.ts
// 运行：node --test v1/tests/integration/challenge-progress.test.mjs
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { challengeProgress, starsForScore } from '../../packages/core/src/practice.ts'

// ---- 测试专用 fixture ----

/** 造一关；目录读取顺序与 index 顺序无关，由 challengeProgress 排序。 */
function makeLevel(index, overrides = {}) {
  return {
    id: `level-${index}`,
    songId: `song-${index}`,
    chapter: 1,
    index,
    title: `第 ${index} 关`,
    targetStars: 1,
    ...overrides,
  }
}

let attemptSeq = 0
/** 造一次练习报告；闯关只看 levelId 与 score，其余字段保持真实形状。 */
function makeAttempt({ levelId, score = 80, mode = 'follow' } = {}) {
  attemptSeq += 1
  return {
    id: `attempt-${attemptSeq}`,
    mode,
    songId: levelId === null ? 'song-standalone' : `song-${levelId.replace('level-', '')}`,
    levelId,
    userId: 'student-1',
    createdAt: new Date(Date.UTC(2025, 0, 1) + attemptSeq * 1000).toISOString(),
    score,
    pitchPct: score,
    completeness: score,
    rhythmPct: score,
    avgCents: 0,
  }
}

/** 用 [关卡序号, 分数, mode?] 表造尝试；序号 null 表示独立练习。 */
const attemptsFor = rows => rows.map(([level, score, mode = 'follow']) =>
  makeAttempt({ levelId: level === null ? null : `level-${level}`, score, mode }))

/** 把进度压成可读结构，避免测试依赖条目里的其他实现细节。 */
const summarize = progress => progress.map(({ level, stars, unlocked }) => ({
  index: level.index,
  stars,
  unlocked,
}))

/** 表驱动断言：期望写成 [index, stars, unlocked] 行，复用重复的完整对象矩阵。 */
function expectProgress(levels, attempts, expected) {
  assert.deepEqual(
    summarize(challengeProgress(levels, attempts)),
    expected.map(([index, stars, unlocked]) => ({ index, stars, unlocked })),
  )
}

// ---- 星级边界 ----

describe('starsForScore 星级边界', () => {
  test('按 60/75/90 分界映射一、二、三星', () => {
    const cases = [
      [0, 0], [0.5, 0], [59, 0], [59.999, 0],
      [60, 1], [60.001, 1], [74, 1], [74.999, 1],
      [75, 2], [75.001, 2], [89, 2], [89.999, 2],
      [90, 3], [90.001, 3], [99, 3], [100, 3],
    ]

    for (const [score, expected] of cases) {
      assert.equal(starsForScore(score), expected, `${score} 分应为 ${expected} 星`)
    }
  })

  test('返回 0–3 的整数星级', () => {
    for (const score of [0, 10, 60, 70, 75, 80, 90, 100]) {
      const stars = starsForScore(score)
      assert.ok(Number.isInteger(stars) && stars >= 0 && stars <= 3, `${score} 分星级越界`)
    }
  })

  test('非法分数抛出 RangeError（只断言契约类型，不锁文案）', () => {
    const invalidScores = [
      Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY,
      -0.001, -1, -100, 100.001, 101,
    ]

    for (const score of invalidScores) {
      assert.throws(() => starsForScore(score), RangeError, `${String(score)} 应被拒绝`)
    }
  })
})

// ---- 目录读取 ----

describe('challengeProgress 目录读取', () => {
  test('空目录返回空进度', () => {
    assert.deepEqual(summarize(challengeProgress([], [])), [])
  })

  test('乱序目录按 index 升序输出', () => {
    const levels = [makeLevel(3), makeLevel(1), makeLevel(4), makeLevel(2)]

    // 第 1、2 关各拿一星，因此第 3 关解锁；第 3 关没有成绩，第 4 关仍锁定。
    expectProgress(levels, attemptsFor([[1, 60], [2, 60]]), [
      [1, 1, true], [2, 1, true], [3, 0, true], [4, 0, false],
    ])
  })

  test('不修改调用方传入的目录数组', () => {
    const levels = [makeLevel(3), makeLevel(1), makeLevel(2)]
    const before = levels.map(level => level.index)

    challengeProgress(levels, [])

    assert.deepEqual(levels.map(level => level.index), before, '目录顺序应保持原样')
    assert.deepEqual(levels, [makeLevel(3), makeLevel(1), makeLevel(2)])
  })

  test('目录外的关卡 id 被忽略', () => {
    const levels = [makeLevel(1), makeLevel(2)]
    const attempts = [
      makeAttempt({ levelId: 'level-99', score: 100 }),
      makeAttempt({ levelId: null, score: 100 }),
    ]

    expectProgress(levels, attempts, [[1, 0, true], [2, 0, false]])
  })
})

// ---- 跨章节前置链 ----

describe('challengeProgress 跨章节前置链', () => {
  const chapters = [
    makeLevel(1), makeLevel(2), makeLevel(3, { chapter: 2 }),
    makeLevel(4, { chapter: 2 }), makeLevel(5, { chapter: 3 }),
  ]

  test('首关默认解锁，其余关卡初始锁定', () => {
    expectProgress(chapters, [], [
      [1, 0, true], [2, 0, false], [3, 0, false], [4, 0, false], [5, 0, false],
    ])
  })

  test('逐关达标后解锁链跨章节向前推进', () => {
    const attempts = []
    for (const level of [1, 2, 3, 4]) {
      attempts.push(...attemptsFor([[level, 60]]))
      const unlocked = summarize(challengeProgress(chapters, attempts)).map(entry => entry.unlocked)

      assert.deepEqual(
        unlocked,
        [1, 2, 3, 4, 5].map(index => index <= level + 1),
        `第 ${level} 关达标后应解锁到第 ${level + 1} 关`,
      )
    }
  })

  test('章节边界不重置解锁链', () => {
    // 第 2 关是第 1 章最后一关，第 3 关是第 2 章第一关。
    expectProgress(chapters, attemptsFor([[1, 75], [2, 90]]), [
      [1, 2, true], [2, 3, true], [3, 0, true], [4, 0, false], [5, 0, false],
    ])
  })

  test('缺少中间关卡成绩会阻断后续章节', () => {
    // 第 2 关没有成绩，第 3 关即使有 3 星也仍然锁定。
    expectProgress(chapters, attemptsFor([[1, 60], [3, 100]]), [
      [1, 1, true], [2, 0, true], [3, 3, false], [4, 0, false], [5, 0, false],
    ])
  })

  test('尝试未解锁的关卡不会解锁它自己', () => {
    expectProgress(chapters, attemptsFor([[2, 100], [5, 100]]), [
      [1, 0, true], [2, 3, false], [3, 0, false], [4, 0, false], [5, 3, false],
    ])
  })
})

// ---- targetStars 为 2 / 3 ----

describe('challengeProgress targetStars 为 2/3', () => {
  const levels = [
    makeLevel(1, { targetStars: 2 }), makeLevel(2, { targetStars: 3 }),
    makeLevel(3), makeLevel(4, { targetStars: 2 }),
  ]

  test('前一关 targetStars=2 时一星不足以解锁下一关', () => {
    expectProgress(levels, attemptsFor([[1, 60]]), [
      [1, 1, true], [2, 0, false], [3, 0, false], [4, 0, false],
    ])
  })

  test('前一关 targetStars=2 时二星即可解锁下一关', () => {
    expectProgress(levels, attemptsFor([[1, 75]]), [
      [1, 2, true], [2, 0, true], [3, 0, false], [4, 0, false],
    ])
  })

  test('前一关 targetStars=3 时二星不足以解锁下一关', () => {
    expectProgress(levels, attemptsFor([[1, 90], [2, 89]]), [
      [1, 3, true], [2, 2, true], [3, 0, false], [4, 0, false],
    ])
  })

  test('前一关 targetStars=3 时三星解锁下一关', () => {
    expectProgress(levels, attemptsFor([[1, 90], [2, 90]]), [
      [1, 3, true], [2, 3, true], [3, 0, true], [4, 0, false],
    ])
  })

  test('高星成绩同时满足低 targetStars 的后续关卡', () => {
    expectProgress(levels, attemptsFor([[1, 90], [2, 90], [3, 90]]), [
      [1, 3, true], [2, 3, true], [3, 3, true], [4, 0, true],
    ])
  })
})

// ---- 独立练习 ----

describe('challengeProgress 独立练习', () => {
  const levels = [makeLevel(1), makeLevel(2)]

  test('levelId=null 的成绩不计星级也不解锁', () => {
    expectProgress(levels, attemptsFor([[null, 100, 'continuous'], [null, 30]]), [
      [1, 0, true], [2, 0, false],
    ])
  })

  test('独立练习与关卡尝试混合时互不影响', () => {
    expectProgress(levels, attemptsFor([[null, 100], [1, 60], [null, 100]]), [
      [1, 1, true], [2, 0, true],
    ])
  })
})

// ---- 重复尝试 / 保留最高星 ----

describe('challengeProgress 重复尝试', () => {
  test('同一关多次尝试保留最高星', () => {
    // 第 1 关 targetStars=1：历史最高三星会让第 2 关解锁；
    // 第 2 关的 targetStars=2 只影响第 3 关。
    const levels = [makeLevel(1), makeLevel(2, { targetStars: 2 }), makeLevel(3)]

    expectProgress(levels, attemptsFor([[1, 60], [1, 90], [1, 30]]), [
      [1, 3, true], [2, 0, true], [3, 0, false],
    ])
  })

  test('最高星出现在中间时仍然保留', () => {
    expectProgress([makeLevel(1)], attemptsFor([[1, 75], [1, 90], [1, 80]]), [[1, 3, true]])
  })

  test('已解锁关卡在后续低分后保持解锁', () => {
    const levels = [makeLevel(1, { targetStars: 2 }), makeLevel(2), makeLevel(3)]

    expectProgress(levels, attemptsFor([[1, 90], [2, 60], [1, 0], [2, 0]]), [
      [1, 3, true], [2, 1, true], [3, 0, true],
    ])
  })

  test('尝试顺序不影响结果', () => {
    const levels = [makeLevel(1, { targetStars: 2 }), makeLevel(2, { targetStars: 2 }), makeLevel(3)]
    const attempts = attemptsFor([[1, 60], [2, 90], [1, 75], [2, 60], [null, 100]])
    const forward = summarize(challengeProgress(levels, attempts))

    assert.deepEqual(summarize(challengeProgress(levels, [...attempts].reverse())), forward)
    assert.deepEqual(forward, [
      { index: 1, stars: 2, unlocked: true },
      { index: 2, stars: 3, unlocked: true },
      { index: 3, stars: 0, unlocked: true },
    ])
  })
})
