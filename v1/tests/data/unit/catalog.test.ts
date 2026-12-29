import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CATALOG_CHAPTERS,
  CATALOG_LEVELS,
  CATALOG_SONGS,
  EXCLUDED_LEGACY_SONGS,
  LEVEL_BY_ID,
  SONG_BY_ID,
} from '../../../apps/web/src/data/catalog'
import { UUID_PATTERN } from '../../../apps/web/src/data/validation'

test('题库与 20 关目录结构稳定', () => {
  assert.equal(CATALOG_SONGS.length, 29)
  assert.equal(CATALOG_LEVELS.length, 20)
  assert.equal(new Set(CATALOG_SONGS.map(song => song.id)).size, CATALOG_SONGS.length)
  assert.equal(new Set(CATALOG_LEVELS.map(level => level.id)).size, CATALOG_LEVELS.length)
})

test('歌曲与关卡 ID 都是合法 UUID，且可在目录内互相追溯', () => {
  for (const song of CATALOG_SONGS) {
    assert.match(song.id, UUID_PATTERN, `song ${song.legacyId}`)
    assert.equal(SONG_BY_ID.get(song.id), song)
  }
  for (const level of CATALOG_LEVELS) {
    assert.match(level.id, UUID_PATTERN, `level ${level.index}`)
    assert.equal(LEVEL_BY_ID.get(level.id), level)
    assert.ok(SONG_BY_ID.has(level.songId), `level ${level.index} 指向未知歌曲`)
  }
})

test('20 关 index 从 1 到 20 各一次，章节分组为 5×4', () => {
  const indexes = CATALOG_LEVELS.map(level => level.index).sort((a, b) => a - b)
  assert.deepEqual(indexes, Array.from({ length: 20 }, (_, i) => i + 1))
  assert.equal(new Set(indexes).size, 20)
  assert.deepEqual(
    CATALOG_CHAPTERS.map(chapter => chapter.chapter),
    [1, 2, 3, 4, 5],
  )
  for (const chapter of CATALOG_CHAPTERS) {
    assert.equal(
      CATALOG_LEVELS.filter(level => level.chapter === chapter.chapter).length,
      4,
      `chapter ${chapter.chapter}`,
    )
  }
  assert.ok(CATALOG_LEVELS.every(level => level.targetStars === 1))
})

test('关卡顺序与设计一致（首关音阶、第 17 关小星星、末关铃儿响叮当）', () => {
  const byIndex = new Map(CATALOG_LEVELS.map(level => [level.index, level]))
  assert.equal(byIndex.get(1)?.songId, SONG_BY_ID.get('5a9f0000-0000-4000-8000-000000000001')?.id)
  assert.equal(byIndex.get(17)?.title, '小星星（第一句）')
  assert.equal(byIndex.get(17)?.songId, '5a9f0000-0000-4000-8000-000000000025')
  assert.equal(byIndex.get(20)?.title, '铃儿响叮当（第一句）')
})

test('所有曲目都有合法来源与授权说明', () => {
  for (const song of CATALOG_SONGS) {
    assert.ok(song.license === 'public-domain' || song.license === 'self-authored')
    assert.ok(song.licenseNote.trim().length > 0, song.legacyId)
    assert.ok(song.sourceRef.trim().length > 0, song.legacyId)
    assert.ok(song.difficulty >= 1 && song.difficulty <= 5)
    assert.ok(song.rangeLowMidi <= song.rangeHighMidi)
    assert.ok(song.rangeLowMidi >= 0 && song.rangeHighMidi <= 127)
  }
  const publicDomain = CATALOG_SONGS.filter(song => song.license === 'public-domain')
  assert.deepEqual(
    publicDomain.map(song => song.legacyId).sort(),
    ['mel-birthday', 'mel-jingle', 'mel-ode', 'mel-tiger', 'mel-twinkle'],
  )
  assert.ok(publicDomain.every(song => /公版/.test(song.licenseNote)))
})

test('来源未核实的 v0.7 曲目被排除，不进入目录或关卡', () => {
  assert.deepEqual(EXCLUDED_LEGACY_SONGS.map(song => song.legacyId), ['mel-bee'])
  assert.equal(CATALOG_SONGS.some(song => song.legacyId === 'mel-bee'), false)
  assert.equal(CATALOG_LEVELS.some(level => level.songId === SONG_BY_ID.get('mel-bee')?.id), false)
})
