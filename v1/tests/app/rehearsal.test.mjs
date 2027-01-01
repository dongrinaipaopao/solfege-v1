import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SETS, tiles, beats, description, startBar, choose, place, clearBeat, checkBar,
  showClue, feedback, result, clip, slotFor, duet,
} from './.build/apps/web/src/rehearsal/score.js'
import { clipsToPlan } from './.build/apps/web/src/listen/timeline.js'

const main = SETS[0]
const [duple, triple, compound] = main
function lineUp(task, pieces) {
  return pieces.reduce((state, piece) => place(task, state, piece), startBar(task))
}

test('节奏排练 · 三种拍号的时值与重音分组正确，选项等长且敲击位置彼此不同', () => {
  assert.equal(SETS.length, 2)
  for (const set of SETS) {
    assert.deepEqual(set.map(t => t.meter), ['2/4', '3/4', '6/8'])
    for (const task of set) {
      const count = task.meter === '3/4' ? 3 : 2
      const width = task.meter === '6/8' ? 3 : 2
      const cards = tiles(task)
      assert.equal(cards.length, 3)
      const signatures = cards.map(id => beats(id).join(''))
      assert.equal(new Set(signatures).size, 3)
      assert.equal(task.score.length, count)
      assert.ok(task.blanks.length)
      for (const id of cards) {
        assert.equal(beats(id).length, width)
        assert.ok(description(id).length)
      }
      assert(task.score.every(id => cards.includes(id)))
      const state = lineUp(task, task.blanks.map(i => task.score[i]))
      assert.deepEqual(state.line, task.score)
      assert.equal(checkBar(task, state).done, true)
    }
  }
  main.forEach((task, i) => assert.notDeepEqual(task.score, SETS[1][i].score))
  assert.deepEqual(beats('late'), [0, 1])
  assert.deepEqual(beats('long'), [1, 0, 1])
  assert.deepEqual(beats('short'), [1, 1, 0])
})

test('节奏排练 · 空位自动前移，不能覆盖已印好的谱或提前检查，可选回、撤去和再排', () => {
  const first = startBar(triple)
  assert.deepEqual(first.line, [null, null, 'one'])
  assert.equal(choose(triple, first, 2), first)
  assert.equal(choose(triple, first, -1), first)
  assert.equal(place(triple, first, 'long'), first)
  assert.equal(checkBar(triple, first), first)
  const next = place(triple, first, 'pair')
  assert.equal(next.index, 1)
  assert.equal(checkBar(triple, next), next)
  const whole = place(triple, next, 'one')
  const back = choose(triple, whole, 0)
  assert.deepEqual(clearBeat(triple, back).line, [null, 'one', 'one'])
  assert.deepEqual(first.line, [null, null, 'one'])
  const edited = place(triple, choose(triple, whole, 1), 'late')
  const done = checkBar(triple, edited)
  assert.equal(result(done), '一次排对')
  assert.equal(place(triple, done, 'one'), done)
  assert.equal(clearBeat(triple, done), done)
  assert.equal(checkBar(triple, done), done)
})

test('节奏排练 · 只指出首个差异及多敲、漏敲的位置，重复按检查不追加失误', () => {
  const wrong = checkBar(duple, lineUp(duple, ['one']))
  assert.equal(wrong.done, false)
  assert.match(feedback(duple, wrong), /第 2 拍.*后半拍.*漏/)
  assert.equal(checkBar(duple, wrong), wrong)
  assert.equal(result(checkBar(duple, place(duple, wrong, 'pair'))), '调整后完成')
  const two = checkBar(compound, lineUp(compound, ['three', 'long']))
  assert.equal(two.index, 0)
  assert.match(feedback(compound, two), /第 1 组.*第 2 格.*多/)
  const second = checkBar(compound, place(compound, two, 'long'))
  assert.equal(second.index, 1)
  assert.match(feedback(compound, second), /第 2 组.*第 2 格.*漏/)
  assert.equal(result(checkBar(compound, place(compound, showClue(second), 'short'))), '提示后完成')
})

test('节奏排练 · 正常与慢速的起音、休止、拍点和高亮都来自同一份谱，连听间隔不算拍', () => {
  for (const slow of [false, true]) {
    const span = slow ? 4 / 9 : 1 / 3
    const music = clip(triple, triple.score, true)
    const single = clipsToPlan([music], slow)
    const slots = type => single.sounds.filter(s => s.kind === type).map(s => Math.round(s.at / span))
    assert.deepEqual(slots('beat'), [0, 1, 3, 4])
    assert.deepEqual(slots('tick'), [0, 2, 4])
    assert.deepEqual(single.frames.map(f => slotFor(music, f.step)), [0, 1, 2, 3, 4])
    const six = clip(compound, compound.score, false)
    const both = clipsToPlan([six, six], slow)
    assert.deepEqual(both.frames.map(f => slotFor(six, f.step)), [0, 2, 3, 4, 0, 2, 3, 4])
    assert.ok(Math.abs(both.length - (12 * span + 0.46)) < 0.000002)
    assert.equal(both.sounds.filter(s => s.kind === 'tick').length, 0)
  }
  const six = clipsToPlan([clip(compound, compound.score, true)])
  assert.deepEqual(six.sounds.filter(s => s.kind === 'tick').map(s => s.at), [0, 1])
  assert.ok(six.sounds.find(s => s.at === 0).level > six.sounds.find(s => s.at === 1).level)
})

test('节奏排练 · 优先请本日节奏课学员，过期、空课表和无课表可由小满独立带练', () => {
  const day = '2026-12-31'
  const orders = [{ student: '小鱼', levelId: 'theory-chord-01' }, { student: '阿澄', levelId: 'theory-rhythm-03' }]
  assert.equal(duet({ day, orders }, day), '阿澄')
  assert.equal(duet({ day, orders: orders.slice(0, 1) }, day), '小鱼')
  assert.equal(duet({ day, orders }, '2027-01-01'), undefined)
  assert.equal(duet({ day, orders: [] }, day), undefined)
  assert.equal(duet(undefined, day), undefined)
})
