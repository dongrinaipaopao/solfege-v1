import '../challenge/support/dom.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync } from 'node:fs'
import { previewImport } from './.build/apps/web/src/theory/import.js'
import { THEORY_LEVELS } from './.build/apps/web/src/theory/levels.js'
import { readEditableLevels, CUSTOM_LEVELS_KEY } from './.build/apps/web/src/theory/customLevels.js'
import { parseBackup, exportBackup } from './.build/apps/web/src/theory/backup.js'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
const header = 'level_id,level_title,prompt,option_a,option_b,answer,explanation,image'
const row = 'figure,谱例试填,谱例中两音构成什么音程？,大三度,小三度,A,两个音相隔四个半音。,'
const make = name => previewImport(header + '\n\n' + row + name)
test.beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

test('自编题 image 列可省略或留空，内置题库的每张谱例都可引用', () => {
  const names = [...new Set(THEORY_LEVELS.flatMap(l => l.questions.map(q => q.image).filter(Boolean)))].sort()
  assert.deepEqual(names, readdirSync(new URL('../../apps/web/public/theory/', import.meta.url)).filter(s => s.endsWith('.svg')).sort())
  assert.equal(names.length, 12)
  for (const name of names) {
    const p = make('  ' + name + ' ')
    assert.deepEqual(p.errors, [])
    assert.equal(p.levels[0].questions[0].image, name)
  }
  for (const p of [make(' '), previewImport(header.slice(0, -6) + '\n' + row.slice(0, -1))]) {
    assert.deepEqual(p.errors, [])
    assert.equal(p.levels[0].questions[0].image, undefined)
  }
})

test('错误文件名指出 CSV 原始行，不能把其他图标或路径当成题图', () => {
  for (const name of ['missing.svg', '../icon.svg', 'interval-third.svg?q=1', '/theory/interval-third.svg',
    'Interval-third.svg', 'https://example.invalid/image.svg', 'constructor']) {
    const errors = make(name).errors
    assert.equal(errors.length, 1, name)
    assert.equal(errors[0].row, 3)
    assert.match(errors[0].message, /image.*谱例/)
  }
})

test('旧题库的未知谱例保留原值，仍可读取、导出和解析', () => {
  const levels = make('interval-third.svg').levels
  levels[0].questions[0].image = 'retired-score.svg'
  levels[0].concept.image = 'old-concept.svg'
  const original = JSON.stringify(levels)
  localStorage.setItem(CUSTOM_LEVELS_KEY, original)
  assert.deepEqual(readEditableLevels(), levels)
  assert.deepEqual(parseBackup(exportBackup()).customLevels, levels)
  assert.equal(localStorage.getItem(CUSTOM_LEVELS_KEY), original)
})
