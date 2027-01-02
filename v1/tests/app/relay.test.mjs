import test from 'node:test'
import assert from 'node:assert/strict'
import {
  METERS, editor, barLabel, hintFor, relayCode, readRelay, relayFeedback, relayClip, revision, surprise,
} from './.build/apps/web/src/rehearsal/relay.js'
import {
  beats, checkBar, choose, place, startBar, tiles, width,
} from './.build/apps/web/src/rehearsal/score.js'
import { clipsToPlan } from './.build/apps/web/src/listen/timeline.js'

function rows(cards, length) {
  if (!length) return [[]]
  return rows(cards, length - 1).flatMap(head => cards.map(card => [...head, card]))
}

test('听鼓接力 · 所有 891 道两小节题目可独立复原，抄错任意一位都能拦下', () => {
  const codes = new Set()
  for (const meter of METERS) {
    const task = editor(meter)
    const n = meter === '3/4' ? 6 : 4
    assert.deepEqual(startBar(task).line, Array(n).fill(null))
    for (const row of rows(tiles(task), n)) {
      const code = relayCode(meter, row)
      assert.match(code, /^[236]-\d{3}-\d$/)
      const decoded = readRelay(code)
      assert.equal(decoded.meter, meter)
      assert.deepEqual(decoded.score, row)
      assert.equal(codes.has(code), false)
      codes.add(code)
      const number = code.replaceAll('-', '')
      for (let i = 0; i < 5; i++) {
        for (const digit of '0123456789') {
          if (digit !== number[i]) {
            assert.equal(readRelay(number.slice(0, i) + digit + number.slice(i + 1)), undefined)
          }
        }
      }
    }
  }
  assert.equal(codes.size, 891)
})

test('听鼓接力 · 题码固定卡序、保留前导零，容许全角和抄录分隔符，拒绝校验正确但越界的编号', () => {
  const expected = ['late', 'one', 'pair', 'pair']
  assert.equal(relayCode('2/4', expected), '2-058-1')
  for (const code of ['2-058-1', '２０５８１', ' ２－０５８－１ ', '2 058 1', '20581']) {
    assert.deepEqual(readRelay(code).score, expected)
  }
  assert.deepEqual(readRelay('6-005-7').score, ['long', 'long', 'short', 'three'])
  for (const bad of ['', '2', '2581', '2-058-10', 'a20581', '2/058/1', '²0581', '-20581', '20581-', '2--058-1', '2 0 5 8 a',
    '20581'.padEnd(50, ' '), '2-081-9', '3-729-9', '6-081-7', '1-000-7']) {
    assert.equal(readRelay(bad), undefined, bad)
  }
  assert.throws(() => relayCode('3/4', expected))
  assert.throws(() => relayCode('6/8', expected))
})

test('听鼓接力 · 休止、首拍重音和跨小节间隔正确，播放游标各格等长，不靠时长泄题', () => {
  for (const meter of METERS) {
    const base = editor(meter)
    const count = base.score.length
    for (const line of rows(tiles(base), count)) {
      const task = readRelay(relayCode(meter, line))
      const music = relayClip(task, task.score, true)
      const plan = clipsToPlan([music])
      const expected = line.flatMap(beats)
      assert.equal(plan.frames.length, expected.length)
      const hits = plan.sounds.filter(s => s.kind === 'beat')
      const ticks = plan.sounds.filter(s => s.kind === 'tick')
      assert.deepEqual(hits.map(s => Math.round(s.at * 3)), expected.flatMap((value, j) => value ? j : []))
      assert.equal(ticks.length, count)
      assert.equal(Math.round(plan.length * 3), expected.length)
      assert.ok(plan.frames.every(f => Math.abs(f.end - f.at - 1 / 3) < 1e-6))
      assert.equal(music.steps[expected.length / 2].accent, expected[expected.length / 2] ? 3 : undefined)
      assert.deepEqual(relayClip(task, task.score, false, 1).steps, music.steps.slice(expected.length / 2))
    }
  }
})

test('听鼓接力 · 对照两版时留一次空隙，听这一小节只播放所选小节，慢放不变调', () => {
  const task = readRelay('2-058-1')
  const track = relayClip(task, task.score, false, 0)
  const second = relayClip(task, task.score, false, 1)
  const normal = clipsToPlan([track, second])
  const slow = clipsToPlan([track, second], true)
  assert.equal(normal.frames.length, 8)
  assert.ok(Math.abs(normal.frames[4].at - normal.frames[3].end - .46) < 1e-6)
  assert.deepEqual(normal.sounds.map(s => s.hz), slow.sounds.map(s => s.hz))
  assert.equal(normal.sounds.filter(s => s.kind === 'tick').length, 0)
  assert.equal(normal.sounds[0].at, .333333)
  assert.equal(slow.sounds[0].at, .444444)
  assert.equal(normal.sounds[2].hz, 270)
})

test('听鼓接力 · 定位到第二小节的第一处漏敲或多敲，改一处保留其余卡', () => {
  for (const meter of METERS) {
    const task = editor(meter)
    const segment = task.score.length / 2
    const other = tiles(task).find(card => card !== task.score[0])
    const input = task.score.map((id, i) => i < segment ? id : other)
    const draft = input.reduce((s, card) => place(task, s, card), startBar(task))
    const wrong = checkBar(task, draft)
    assert.equal(wrong.index, segment)
    assert.equal(checkBar(task, wrong), wrong)
    assert.match(relayFeedback(task, wrong), new RegExp('第 2 小节第 1 ' + (width(task) === 3 ? '组的第 2 格' : '拍的后半拍') + '多敲'))
    assert.ok(hintFor(task, wrong.index).startsWith(barLabel(task, wrong.index)))
    const changed = place(task, wrong, task.score[segment])
    assert.deepEqual(changed.line.slice(0, segment + 1), task.score.slice(0, segment + 1))
    assert.equal(changed.line.at(-1), other)
    assert.equal(checkBar(task, changed).index, segment + 1)
    const fixed = task.score.reduce((s, card, i) => place(task, choose(task, s, i), card), changed)
    assert.equal(checkBar(task, fixed).done, true)
  }
  const task = readRelay('2-058-1')
  const draft = ['late', 'one', 'one', 'pair'].reduce((s, id) => place(task, s, id), startBar(task))
  assert.match(relayFeedback(task, checkBar(task, draft)), /第 2 小节第 1 拍的后半拍漏敲/)
  assert.equal(revision(task, draft.line), '第 2 小节第 1 拍从「敲一下」改成了「均分两下」。')
  assert.equal(revision(task, task.score), task.takeaway)
})

test('听鼓接力 · 小满按指定拍号出题，连续换题不会原样抽回', () => {
  for (const meter of METERS) {
    const first = surprise(meter, undefined, () => 0)
    const last = surprise(meter, first, () => .99999)
    const next = surprise(meter, last, () => .99999)
    assert.equal(last.meter, meter)
    assert.notDeepEqual(first.score, surprise(meter, first, () => 0).score)
    assert.notDeepEqual(last.score, next.score)
    assert.equal(relayCode(meter, last.score).split('-')[1], meter === '3/4' ? '728' : '080')
    assert.ok(next.score.every(card => tiles(first).includes(card)))
  }
})
