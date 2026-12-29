import assert from 'node:assert/strict'
import test from 'node:test'
import { KEYS, MUSIC, noteAt, PARTS, HALF_BEAT, BARS } from './.build/apps/web/src/theory/studioScore.js'

test('窗边合奏是完整的十六小节三拍子，八个白键能弹完主旋律', () => {
  assert.equal(BARS, 16)
  assert.deepEqual(KEYS.map(k => k.midi), [60, 62, 64, 65, 67, 69, 71, 72])
  assert.equal(new Set(KEYS.map(k => k.key)).size, 8)
  assert.equal(HALF_BEAT, 60 / 96 / 2)
  const notes = MUSIC.filter(n => n.part === 'lead')
  let next = 0
  for (const note of notes) {
    assert.equal(note.step, next)
    assert.ok(KEYS.some(key => key.midi === note.midi))
    assert.equal(noteAt(note.step), note.midi)
    next += note.length
    assert.equal(noteAt(next - 0.001), note.midi)
  }
  assert.equal(next, BARS * 6)
  assert.equal(noteAt(next), null)
  assert.equal(noteAt(-1), null)
})

test('钢琴伴奏与团员声部的音符、力度和时值有效，结尾不超出曲长', () => {
  assert.deepEqual(PARTS, ['lead', 'piano', 'pitch', 'rhythm', 'theory'])
  for (const part of PARTS) assert.ok(MUSIC.some(n => n.part === part))
  for (const n of MUSIC) {
    assert.ok(PARTS.includes(n.part))
    assert.ok(n.velocity > 0 && n.velocity <= 1)
    assert.ok(n.midi > 0 && n.midi < 128)
    assert.ok(n.step >= 0 && n.length > 0 && n.step + n.length <= 6 * BARS)
  }
})
