import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ROOTS, keyboard, exercise, chordNotes, keyClip, pitchY, selectPitch, submitThird,
  INITIAL, guidance, outcome,
} from './.build/apps/web/src/keys/chords.js'
import { midi, frequency, clipsToPlan } from './.build/apps/web/src/listen/timeline.js'

const spellings = {
  C: ['C4', 'E4', 'E♭4', 'G4'],
  D: ['D4', 'F♯4', 'F4', 'A4'],
  E: ['E4', 'G♯4', 'G4', 'B4'],
  F: ['F4', 'A4', 'A♭4', 'C5'],
  G: ['G4', 'B4', 'B♭4', 'D5'],
  A: ['A4', 'C♯5', 'C5', 'E5'],
  B: ['B4', 'D♯5', 'D5', 'F♯5'],
}

test('琴键小课只用七个自然根音，同根先比较大、小三和弦，第三轮换根音', () => {
  assert.deepEqual(ROOTS, Object.keys(spellings))
  assert.deepEqual(exercise('C').map(t => [t.root, t.quality]), [['C','major'], ['C','minor'], ['D','major']])
  const seen = new Set()
  for (const root of ROOTS) {
    const rounds = exercise(root)
    assert.equal(rounds.length, 3)
    assert.equal(rounds[0].root, root)
    assert.equal(rounds[1].root, root)
    assert.notEqual(rounds[0].quality, rounds[1].quality)
    assert.notEqual(rounds[2].root, root)
    for (const round of rounds) {
      const notes = chordNotes(round)
      const [tonic, major, minor, fifth] = spellings[round.root]
      const full = round.quality === 'major'
      assert.deepEqual(notes, [tonic, full ? major : minor, fifth])
      assert.deepEqual(notes.map(n => midi(n) - midi(tonic)), [0, full ? 4 : 3, 7])
      seen.add(notes.join('-'))
    }
  }
  assert.equal(seen.size, 14)
})

test('键盘按半音依次上升，六个候选音的实际黑白键、唱名和位置与目标一致', () => {
  for (const root of ROOTS) {
    const notes = spellings[root]
    const keys = keyboard(root)
    const whites = keys.filter(k => !k.black)
    assert.equal(whites.length, root === 'B' ? 6 : 5)
    assert.equal(keys[0].role, 'root')
    assert.equal(keys[7].role, 'fifth')
    assert.equal(keys.filter(k => k.role === 'pick').length, 6)
    assert.equal(keys[0].black || keys.at(-1).black, false)
    keys.forEach((key, i) => {
      assert.equal(midi(key.pitch), midi(notes[0]) + i)
      assert.equal(key.black, [1, 3, 6, 8, 10].includes(midi(key.pitch) % 12))
      assert.equal(key.edge, keys.slice(0, i).filter(k => !k.black).length)
      if (key.black) assert.equal(keys[i - 1].black || keys[i + 1].black, false)
    })
    assert.equal(keys[4].pitch, notes[1])
    assert.equal(keys[3].pitch, notes[2])
    assert.equal(keys[7].pitch, notes[3])
  }
})

test('五线谱看音名的字母定位，变化音记号不改变线间位置，高音谱表的下加一线是中央 C', () => {
  assert.equal(pitchY('C4'), 72)
  assert.equal(pitchY('E4'), 62)
  assert.equal(pitchY('G4'), 52)
  assert.equal(pitchY('F5'), 22)
  for (const root of ROOTS) {
    const [first, high, low, fifth] = spellings[root]
    assert.equal(pitchY(high), pitchY(low))
    assert.equal(pitchY(first) - pitchY(high), 10)
    assert.equal(pitchY(high) - pitchY(fifth), 10)
  }
})

test('试听、切换琴键和重复确认不累加失误，七个根音的每个候选键仅接受目标三音', () => {
  for (const root of ROOTS) {
    for (const round of exercise(root)) {
      const [first, third, fifth] = chordNotes(round)
      assert.equal(submitThird(round, INITIAL), INITIAL)
      for (const key of keyboard(round.root)) {
        const picked = selectPitch(round, INITIAL, key.pitch)
        if (key.role !== 'pick') {
          assert.equal(picked, INITIAL)
          continue
        }
        const result = submitThird(round, picked)
        const correct = third === key.pitch
        assert.equal(result.misses, correct ? 0 : 1)
        assert.equal(result.checked, correct ? 'done' : 'miss')
        assert.equal(submitThird(round, result), result)
        assert.equal(selectPitch(round, result, key.pitch), result)
        assert.equal(selectPitch(round, result, fifth), result)
        assert.equal(selectPitch(round, result, first), result)
        if (correct) {
          assert.equal(outcome(result), '一次选对')
          assert.equal(selectPitch(round, result, keyboard(round.root)[2].pitch), result)
        } else {
          const guide = guidance(round, result)
          assert.match(guide, /半音/)
          assert.match(guide, midi(key.pitch) < midi(third) ? /向右/ : /向左/)
          const revised = submitThird(round, selectPitch(round, result, third))
          assert.equal(outcome(revised), '调整后完成')
          assert.equal(revised.misses, 1)
        }
      }
    }
  }
})

test('提示、第二次调整和独立作答在本组区分，根音变化后提示里的距离和音名正确', () => {
  const round = exercise('C')[2]
  assert.deepEqual(round, { root: 'D', quality: 'major' })
  const help = { ...INITIAL, hinted: true }
  assert.match(guidance(round, help), /4 个半音/)
  assert.equal(outcome(submitThird(round, selectPitch(round, help, 'F♯4'))), '提示后完成')
  const first = submitThird(round, selectPitch(round, INITIAL, 'G4'))
  const second = submitThird(round, selectPitch(round, first, 'F4'))
  assert.match(guidance(round, second), /F♯/)
  const final = submitThird(round, selectPitch(round, second, 'F♯4'))
  assert.equal(outcome(final), '提示后完成')
  assert.equal(selectPitch(round, INITIAL, 'G♭4'), INITIAL, '键面外的异名同音不冒充本轮答案')
})

test('单键、同时发声和分解试听共用实际音频时间线，三音相差半音，不引入额外音符', () => {
  for (const root of ROOTS) for (const round of exercise(root)) {
    const notes = chordNotes(round)
    for (const split of [true, false]) {
      const plan = clipsToPlan([keyClip(notes, split)])
      assert.equal(plan.frames.length, split ? 3 : 1)
      assert.deepEqual(plan.sounds.map(s => s.hz), notes.map(n => frequency(midi(n))))
      assert.equal(new Set(plan.sounds.map(s => s.at)).size, split ? 3 : 1)
      assert.ok(plan.sounds.every(s => s.duration > .2 && s.at + s.duration <= plan.length + .0001))
    }
  }
})
