import assert from 'node:assert/strict'
import test from 'node:test'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { STUDENTS } from './.build/apps/web/src/theory/studio.js'
import { classQuestions, farewell, canTeach } from './.build/apps/web/src/theory/afterClass.js'

const order = {
  id: '2026-12-30-0', student: '小鱼', issuedAt: '2026-12-30T01:00:00Z',
  delivered: true, paid: 3, levelId: 'theory-notation-01', kind: 'new', reward: 3,
}
const attempt = (index, extra = {}) => ({
  levelId: order.levelId, correct: 4, total: 5, maxCombo: 3, stars: 2, points: 6,
  finishedAt: '2026-12-30T02:00:00Z', answers: THEORY_LEVELS[0].questions.map((q, i) => ({ questionId: q.id, correct: index !== i })),
  ...extra,
})

test('答疑限已交付的内置课，所有学员都有自己的收尾话，未知姓名有后备', () => {
  assert.equal(canTeach(order), true)
  for (const input of [{ ...order, delivered: false }, { ...order, levelId: 'custom-01' }, { ...order, levelId: 'unknown' }]) {
    assert.equal(canTeach(input), false)
    assert.deepEqual(classQuestions(emptyProgress(), input), [])
  }
  const lines = STUDENTS.map(s => farewell(s.name))
  assert.equal(new Set(lines).size, STUDENTS.length)
  for (const name of ['新同学', 'constructor', '__proto__']) {
    assert.equal(typeof farewell(name), 'string')
    assert.ok(!lines.includes(farewell(name)))
  }
})

test('答疑优先本单备课时出错的题，排除订正、别关与开单前的同题号，包含归档', () => {
  const progress = {
    ...emptyProgress(),
    archive: [attempt(4), attempt(0, { finishedAt: '2026-12-30T00:55:00Z' })],
    attempts: [attempt(1, { kind: 'review' }), attempt(2, { levelId: 'theory-interval-01' }), attempt(3), attempt(3)],
  }
  const before = structuredClone({ progress, order })
  const cards = classQuestions(progress, order, () => 0)
  assert.deepEqual(cards.slice(0, 2).map(c => c.question.id).sort(), ['q4', 'q5'])
  assert.equal(cards.length, 3)
  assert.equal(new Set(cards.map(c => c.question.id)).size, 3)
  assert.deepEqual({ progress, order }, before)
})

test('40 关每一题都能讲，学员有对有错，重排选项后核对仍用原答案，讲解与谱例不变', () => {
  const snapshot = structuredClone(THEORY_LEVELS)
  const covered = new Set()
  for (const level of THEORY_LEVELS) {
    for (const [index, question] of level.questions.entries()) {
      const current = { ...order, levelId: level.id }
      const progress = { ...emptyProgress(), attempts: [attempt(index, { levelId: level.id,
        answers: level.questions.map(q => ({ questionId: q.id, correct: q !== question })),
      })] }
      for (const n of [0, 0.37, 0.99]) {
        const cards = classQuestions(progress, current, () => n)
        assert.equal(cards.length, 3)
        assert.equal(cards[0].question, question)
        assert.equal(new Set(cards.map(c => c.question.id)).size, 3)
        assert.deepEqual(new Set(cards.map(c => c.student === c.solution)), new Set([true, false]))
        for (const { question: q, choices, student, solution } of cards) {
          assert.ok(choices[student])
          assert.equal(choices[solution], q.options[q.answer])
          assert.deepEqual(choices.slice().sort(), q.options.slice().sort())
          assert.equal(q, level.questions.find(x => x.id === q.id))
          assert.ok(q.explanation)
          covered.add(level.id + '/' + q.id)
        }
      }
    }
  }
  assert.equal(covered.size, 200)
  assert.deepEqual(THEORY_LEVELS, snapshot)
})
