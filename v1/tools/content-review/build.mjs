#!/usr/bin/env node
/** 组内内容校对。只读入内置关卡、谱例和声音示范，正式应用不引用本入口。 */
import { readFileSync, readdirSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

const here = import.meta.dirname
const root = resolve(here, '../../apps/web')
const target = resolve(process.argv[2] ?? resolve(here, '../../../release/乐理闯关-内容复核.html'))
const source = createHash('sha256')
for (const file of ['theory/levels.ts', 'listen/examples.ts', 'listen/timeline.ts', 'listen/voice.ts',
  'playbackOutput.ts', 'listen/useListening.ts', 'listen/ScoreView.tsx', 'listen/ListenPanel.tsx']) {
  source.update(readFileSync(resolve(root, 'src', file)))
}
function image(path) {
  const data = readFileSync(resolve(root, 'public', path))
  if (path.startsWith('theory/')) source.update(data)
  return 'data:image/' + (path.endsWith('.svg') ? 'svg+xml' : 'webp') + ';base64,' + data.toString('base64')
}
const scores = Object.fromEntries(readdirSync(resolve(root, 'public/theory')).filter(f => f.endsWith('.svg'))
  .sort().map(f => [f, image('theory/' + f)]))
const revision = source.digest('hex').slice(0, 12)
const built = await build({
  root, configFile: false, logLevel: 'warn', plugins: [react()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    __SCORES__: JSON.stringify(scores), __REVISION__: JSON.stringify(revision),
    __BRAND__: JSON.stringify(image('icon.svg')),
  },
  build: {
    write: false, cssCodeSplit: false, target: 'es2022',
    lib: { entry: resolve(here, 'App.tsx'), name: 'SolfegeContents', formats: ['iife'] },
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const output = [built].flat().flatMap(item => item.output)
const js = output.filter(item => item.type === 'chunk')
const css = output.filter(item => item.fileName.endsWith('.css'))
if (js.length !== 1 || css.length !== 1) throw Error('校对稿应当只有一个脚本和一份样式')
if (/\b(?:localStorage|sessionStorage|indexedDB)\b/.test(js[0].code)) throw Error('校对稿不允许读写浏览器存档')
const style = ':root{--review-art:url("' + image('studio/xiaoxi-listen.webp') + '")}\n' + css[0].source
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>乐理闯关 · 内容复核</title><style>${style}</style>
<div id="root"></div><noscript>请在允许 JavaScript 的浏览器里打开复核稿。</noscript>
<script>${js[0].code.replace(/<\/script/gi, '<\\/script')}</script></html>`
await mkdir(dirname(target), { recursive: true })
await writeFile(target, html)
console.log('✓', target, '·', revision, '·', (Buffer.byteLength(html) / 1048576).toFixed(2), 'MiB')
