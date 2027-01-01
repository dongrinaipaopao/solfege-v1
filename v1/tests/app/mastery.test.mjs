import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { indexLessons, lookup } from './.build/apps/web/src/theory/levelIndex.js'
import { masteredCount, pickOrderLevels, reputation } from './.build/apps/web/src/theory/studio.js'
import * as report from './.build/apps/web/src/theory/report.js'
import * as review from './.build/apps/web/src/theory/review.js'

const [a,b,c] = THEORY_LEVELS
const attempt = (level, correct, total) => ({
  levelId: level.id, correct, total, answers: [], maxCombo: 0, points: 0, stars: 0,
  finishedAt: '2026-12-30T00:00:00.000Z',
})
const derived = (...attempts) => ({ ...emptyProgress(), attempts })

test('26/29 未过线，查找、建议、课表和口碑都按累计题数判断，27/30 恰好过线', () => {
  const levels = [a, b, c]
  const progress = derived(attempt(a,26,29), attempt(b,9,10))
  const before = report.buildReport(progress, levels)
  assert.equal(before.levels[0].mastery.percent, 89.7)
  assert.equal(before.suggestion?.level, a)
  assert.equal(masteredCount(progress, levels), 1)
  assert.equal(reputation(progress, levels), 3)
  assert.deepEqual(pickOrderLevels(progress, levels, 1), [{ level:a, kind:'weak' }])
  const indexed = indexLessons(before.levels, [], [])
  assert.equal(lookup(indexed, '', 'weak')[0].item.level, a)
  assert.equal(lookup(indexed, '', 'mastered')[0].item.level, b)
  progress.attempts.push({ ...attempt(a,1,1), kind:'review', answers:[{ questionId:'q1', correct:true }] })
  assert.equal(report.buildReport(progress, levels).suggestion?.level, c)
  assert.equal(masteredCount(progress, levels), 2)
  assert.equal(reputation(progress, levels), 6)
  assert.deepEqual(pickOrderLevels(progress, levels, 1), [{ level:c, kind:'new' }])
})

test('整数显示相同时，报告与薄弱课按实际正确比例排序，只在有作答时判已掌握', () => {
  const progress = derived(attempt(a,4,5), attempt(b,79,99))
  const result = report.buildReport(progress,[a,b,c])
  assert.equal(result.weakest?.level, b)
  assert.equal(result.suggestion?.level, b)
  assert.equal(pickOrderLevels(progress,[a,b,c],1)[0].level,b)
  assert.equal(review.hasMastered({answered:0,correct:0}),false)
  assert.equal(review.hasMastered({answered:200,correct:179}),false)
  assert.equal(review.hasMastered({answered:200,correct:180}),true)
  assert.equal(review.summarizeAttempts([attempt(a,199,200)]).percent, 99.5)
})

test('单题到大样本，百分数展示不会把未达标或未全对误标为达标或全对', () => {
  for (let n=1; n<=2500; n++) {
    for (const correct of [0, Math.ceil(n*.9)-1, Math.ceil(n*.9), n-1, n]) {
      const m=review.summarizeAttempts([attempt(a,correct,n)])
      assert.equal(review.hasMastered(m),correct*10>=n*9)
      assert.equal(m.percent>=90,review.hasMastered(m))
      assert.equal(m.percent===100,n===correct)
    }
  }
})

test('试算展示完整下一轮的累计值，遍历每种答对数与真实统计一致且不改动历史', () => {
  for (const [correct,total] of [[0,5],[4,5],[26,29],[90,100],[50,50],[97,99]]) {
    const original=attempt(a,correct,total)
    const m=Object.freeze(review.summarizeAttempts([original]))
    for(const size of [1,3,5,12,50]) {
      for(let hits=0;hits<=size;hits++) {
        const forecast=report.forecastMastery(m,size,hits)
        assert.deepEqual(forecast.after,review.summarizeAttempts([original,attempt(a,hits,size)]))
        assert.equal(review.hasMastered(forecast.after),hits>=forecast.required)
        assert.ok(forecast.required>=0)
      }
    }
  }
  const base=review.summarizeAttempts([attempt(a,4,5)])
  assert.deepEqual(report.forecastMastery(base,5,5), {after:{answered:10,correct:9,percent:90},required:5})
})
