import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AttemptInputError,
  buildAttemptInput,
  createAttemptId,
  isAttemptId,
  parseAttemptInput,
  validateAttemptInput,
  validateHandoffConsistency,
  validatePracticeReport,
} from './.build/apps/web/src/challenge/index.js'
import { LEVELS, makeInput, uuid } from './support/fixtures.mjs'

function expectErrors(input) {
  return validateAttemptInput(input).join('；')
}

test('accepts a complete practice report', () => {
  assert.deepEqual(validateAttemptInput(makeInput()), [])
})

test('rejects percentages outside 0-100 and non-numeric values', () => {
  assert.match(expectErrors(makeInput({ score: -1 })), /总分/)
  assert.match(expectErrors(makeInput({ score: 101 })), /总分/)
  assert.match(expectErrors(makeInput({ score: Number.NaN })), /总分/)
  assert.match(expectErrors(makeInput({ score: '92' })), /总分/)
  assert.match(expectErrors(makeInput({ pitchPct: Number.NaN })), /音准/)
  assert.match(expectErrors(makeInput({ completeness: 120 })), /完整度/)
  assert.match(expectErrors(makeInput({ rhythmPct: 101 })), /时值/)
  assert.match(expectErrors(makeInput({ rhythmPct: '80' })), /时值/)
  assert.match(expectErrors(makeInput({ avgCents: Number.POSITIVE_INFINITY })), /音分/)
  assert.match(expectErrors(makeInput({ avgCents: '12' })), /音分/)
})

test('rejects missing report fields instead of rendering undefined', () => {
  const missingPitch = makeInput()
  delete missingPitch.pitchPct
  assert.match(expectErrors(missingPitch), /音准/)

  const missingRhythm = makeInput()
  delete missingRhythm.rhythmPct
  assert.match(expectErrors(missingRhythm), /时值/)

  const missingCents = makeInput()
  delete missingCents.avgCents
  assert.match(expectErrors(missingCents), /音分/)

  assert.match(expectErrors({ score: 80, pitchPct: 80, completeness: 80 }), /时值/)
})

test('allows null rhythm and cents when the engine has no result', () => {
  const input = makeInput({ rhythmPct: null, avgCents: null })
  assert.deepEqual(validateAttemptInput(input), [])
  assert.deepEqual(
    validatePracticeReport({
      score: 70,
      pitchPct: 70,
      completeness: 70,
      rhythmPct: null,
      avgCents: null,
    }),
    [],
  )
})

test('rejects empty or malformed attempt identity fields', () => {
  assert.match(expectErrors(makeInput({ id: '  ' })), /成绩 id/)
  assert.match(expectErrors(makeInput({ songId: '' })), /曲目 id/)
  assert.match(expectErrors(makeInput({ levelId: '  ' })), /关卡 id/)
  assert.match(expectErrors(makeInput({ mode: 'karaoke' })), /练习模式/)

  const missingId = makeInput()
  delete missingId.id
  assert.match(expectErrors(missingId), /成绩 id/)
})

test('only accepts a UUID as the attempt id', () => {
  // The provider rejects a non-UUID id, so retrying it can never recover: the
  // settlement must not enter "saving" at all.
  assert.match(expectErrors(makeInput({ id: 'attempt-input-1' })), /UUID/)
  assert.match(expectErrors(makeInput({ id: uuid().replace(/-/g, '') })), /UUID/)
  assert.equal(isAttemptId(uuid()), true)
  assert.equal(isAttemptId('attempt-1'), false)
  assert.equal(isAttemptId(42), false)
})

test('parses runtime input and copies the fields it accepts', () => {
  const raw = makeInput()
  const parsed = parseAttemptInput(raw)
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.input, raw)

  raw.score = 10
  assert.equal(parsed.input.score, 92, 'snapshot must not follow later mutation')

  const invalid = parseAttemptInput({ ...makeInput(), pitchPct: undefined })
  assert.equal(invalid.ok, false)
  assert.match(invalid.errors.join('；'), /音准/)

  assert.equal(parseAttemptInput(null).ok, false)
  assert.equal(parseAttemptInput([]).ok, false)
  assert.equal(parseAttemptInput('score=90').ok, false)
})

test('checks that a report belongs to the level used for display', () => {
  const input = makeInput({ levelId: LEVELS[0].id, songId: LEVELS[0].songId })
  assert.deepEqual(validateHandoffConsistency(input, LEVELS[0]), [])

  assert.match(
    validateHandoffConsistency(input, LEVELS[1]).join('；'),
    /与当前关卡/,
  )
  assert.match(
    validateHandoffConsistency(
      makeInput({ levelId: LEVELS[0].id, songId: 'song-9' }),
      LEVELS[0],
    ).join('；'),
    /曲目与关卡曲目不一致/,
  )
  assert.match(
    validateHandoffConsistency(makeInput({ levelId: 'level-2' }), null).join('；'),
    /缺少关卡信息/,
  )
  assert.deepEqual(validateHandoffConsistency(makeInput({ levelId: null }), null), [])
})

test('builds a level attempt from the practice result without changing the id', () => {
  const id = uuid()
  const result = {
    id,
    mode: 'follow',
    songId: 'song-2',
    report: {
      score: 88,
      pitchPct: 90,
      completeness: 86,
      rhythmPct: null,
      avgCents: -4,
    },
  }

  const input = buildAttemptInput(LEVELS[1], result)
  assert.deepEqual(input, {
    id,
    mode: 'follow',
    songId: 'song-2',
    levelId: 'level-2',
    score: 88,
    pitchPct: 90,
    completeness: 86,
    rhythmPct: null,
    avgCents: -4,
  })
})

test('independent practice builds levelId null and cannot claim a level', () => {
  const input = buildAttemptInput(null, {
    id: uuid(),
    mode: 'continuous',
    songId: 'song-9',
    report: { score: 61, pitchPct: 61, completeness: 80, rhythmPct: 50, avgCents: 20 },
  })

  assert.equal(input.levelId, null)
  assert.equal(input.songId, 'song-9')
})

test('refuses a practice result whose song does not match the level', () => {
  assert.throws(
    () =>
      buildAttemptInput(LEVELS[0], {
        id: uuid(),
        mode: 'follow',
        songId: 'song-2',
        report: { score: 80, pitchPct: 80, completeness: 80, rhythmPct: 80, avgCents: 0 },
      }),
    error => error instanceof AttemptInputError && /曲目与关卡曲目不一致/.test(error.message),
  )
})

test('refuses a practice result with a non-UUID id or a missing metric', () => {
  assert.throws(
    () =>
      buildAttemptInput(LEVELS[0], {
        id: 'practice-1',
        mode: 'follow',
        songId: 'song-1',
        report: { score: 80, pitchPct: 80, completeness: 80, rhythmPct: 80, avgCents: 0 },
      }),
    error => error instanceof AttemptInputError && /UUID/.test(error.message),
  )

  assert.throws(
    () =>
      buildAttemptInput(LEVELS[0], {
        id: uuid(),
        mode: 'follow',
        songId: 'song-1',
        report: { score: 80, pitchPct: 80, completeness: 80, avgCents: 0 },
      }),
    error => error instanceof AttemptInputError && /时值/.test(error.message),
  )
})

test('creates unique attempt ids for separate practice runs', () => {
  const first = createAttemptId()
  const second = createAttemptId()
  assert.match(first, /^[0-9a-f-]{36}$/i)
  assert.equal(isAttemptId(first), true)
  assert.notEqual(first, second)
})
