import assert from 'node:assert/strict'
import test from 'node:test'
import { THEORY_LEVELS, CHORD_LEVEL } from './.build/apps/web/src/theory/levels.js'
import { CHAPTERS } from './.build/apps/web/src/theory/chapters.js'
import { emptyProgress } from './.build/apps/web/src/theory/room.js'
import { dayKey } from './.build/apps/web/src/theory/calendar.js'
import { lessonPair, PAIRS } from './.build/apps/web/src/listen/examples.js'
import { midi, frequency, clipsToPlan, singleStep } from './.build/apps/web/src/listen/timeline.js'
import { drawRounds } from './.build/apps/web/src/listen/rounds.js'

const day = new Date(2026, 11, 28, 9)
const play = (code, side = 0, slow = false) => clipsToPlan([PAIRS[code].clips[side]], slow)
const notes = plan => plan.sounds.filter(s => s.kind === 'key')

test('全部内置关卡对应两段不同的示范，有对照说明，导入题不能冒用内置编号', () => {
  assert.deepEqual(Object.keys(PAIRS), THEORY_LEVELS.map(l => l.knowledgePoint.slice(0, 4)))
  assert.equal(lessonPair('custom-theory-chord-01'), undefined)
  for (const level of THEORY_LEVELS) {
    const pair = lessonPair(level.id)
    assert.equal(pair, PAIRS[level.knowledgePoint.slice(0, 4)])
    assert.ok(pair.cue && pair.clips.length === 2, level.title)
    const [a, b] = pair.clips
    assert.notEqual(a.title, b.title)
    assert.notDeepEqual(clipsToPlan([a]).sounds, clipsToPlan([b]).sounds, level.title)
    for (const clip of pair.clips) {
      assert.ok(clip.detail && clip.title)
      const { sounds, frames, length } = clipsToPlan([clip])
      assert.ok(sounds.length && length > 0.5 && length <= 7, level.id)
      assert.equal(frames.length, clip.steps.length)
      for (const s of sounds) {
        assert.ok(s.at >= 0 && s.duration > 0 && s.at + s.duration <= length + 1e-6)
        assert.ok(s.hz > 45 && s.hz < 4200 && s.level > 0)
      }
    }
  }
})

test('琴键按十二平均律，升降记号保持原拼法，D-01 和配乐换题只移动三音', () => {
  assert.equal(midi('C4'), 60)
  assert.equal(midi('E♭4'), midi('D♯4'))
  assert.equal(frequency(69), 440)
  assert.equal(frequency(57), 220)
  assert.throws(() => midi('X4'))
  for (const [code, root] of [['D-01', 60], ['D-08', 62]]) {
    for (const side of [0, 1]) {
      assert.deepEqual(notes(play(code, side)).map(s => s.hz),
        [root, root + 4 - side, root + 7].map(frequency))
    }
  }
  assert.deepEqual(PAIRS['D-01'].clips[1].steps[0].notes, ['C4', 'E♭4', 'G4'])
})

test('切分、三连音、强弱和速度按真实时间排布；延音线不二次起音', () => {
  function hits(plan) { return plan.sounds.filter(s => s.kind === 'beat') }
  const sync = hits(play('B-02'))
  assert.equal(sync.length, 3)
  assert.ok(Math.abs(sync[1].at * 3 - sync[2].at) < 1e-6)
  // 切分的第二声跨过正拍，第三声完全在后半拍。
  const clip = PAIRS['B-02'].clips[0]
  const stepTicks = slow => clip.steps.map((_, i) => clipsToPlan([singleStep(clip, i)], slow)
    .sounds.filter(s => s.kind === 'tick').map(s => s.at))
  assert.deepEqual(stepTicks(false), [[0], [0.39], []])
  assert.deepEqual(stepTicks(true), [[0], [0.52], []])
  assert.deepEqual(hits(play('B-03')).filter(s => s.level > 0.1).map(s => s.at), [0, 0.6, 1.2])
  assert.equal(hits(play('B-06')).length, 3)
  assert.equal(play('B-06').length, play('B-06', 1).length)
  assert.equal(hits(play('B-07'))[1].at, 1)
  assert.equal(hits(play('B-07', 1))[1].at, 0.5)
  assert.equal(notes(play('A-03')).length, 1)
  assert.equal(notes(play('A-03', 1)).length, 2)
  assert.equal(play('A-03').length, play('A-03', 1).length)
})

test('慢放只改时长；双段对比留出间隔，键盘和节奏图与音频共用起点', () => {
  for (const { clips } of Object.values(PAIRS)) {
    const fast = clipsToPlan(clips)
    const slow = clipsToPlan(clips, true)
    assert.deepEqual(fast.sounds.map(s => s.hz), slow.sounds.map(s => s.hz))
    assert.ok(slow.length > fast.length)
    const a = clipsToPlan([clips[0]])
    const second = fast.frames.find(f => f.clip === 1)
    assert.ok(second.at > a.length)
    for (const frame of fast.frames) assert.ok(fast.sounds.some(s => Math.abs(s.at - frame.at) < 1e-6))
  }
})

test('听辨小课优先今日未交付的内置课题，同关不重复，过期和导入订单不冒充学生', () => {
  const order = { levelId: CHORD_LEVEL.id, student: '贝贝', issuedAt: day.toISOString() }
  const studio = { day: dayKey(day), orders: [order, order, { ...order, levelId: 'custom-a' }], delivered: 0 }
  const progress = { ...emptyProgress(), studio, points: 28 }
  const copy = structuredClone(progress)
  const group = drawRounds(progress, '', day, () => 0.35)
  assert.equal(group.length, 3)
  assert.equal(group[0].level.id, CHORD_LEVEL.id)
  assert.equal(group[0].student, '贝贝')
  assert.equal(new Set(group.map(r => r.level.id)).size, 3)
  assert.ok(group.slice(1).every(r => !r.student))
  assert.deepEqual(progress, copy)
  assert.ok(drawRounds(progress, '', new Date(2026, 11, 29)).every(r => !r.student))
  for (const chapter of CHAPTERS) {
    const list = drawRounds(progress, chapter.id, day, () => 0.99)
    assert.ok(list.length === 3 && list.every(r => r.level.knowledgePoint.startsWith(chapter.prefix)))
  }
})
