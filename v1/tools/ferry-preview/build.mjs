#!/usr/bin/env node
/** 将真实练习和配乐组件打进一个可双击的 HTML，使用与软件包分开的内存存档。 */
import { mkdir, writeFile } from 'node:fs/promises'
import { readFileSync, readdirSync } from 'node:fs'
import { extname, dirname, resolve } from 'node:path'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const here = import.meta.dirname
const web = resolve(here, '../../apps/web')
const studio = process.argv.includes('--studio')
const entry = here + (studio ? '/studio.tsx' : '/preview.tsx')
const title = studio ? '海边琴房 · 乐理闯关' : '小汐来信 · 末班渡轮'
const input = process.argv.slice(2).find(arg => !arg.startsWith('--'))
const target = resolve(input || resolve(here, '../../../release/' + (studio ? '海边琴房' : '小汐来信') + '-离线试玩.html'))
const types = { '.svg': 'image/svg+xml', '.webp': 'image/webp' }

function data(path) {
  const mime = types[extname(path)]
  if (!mime || !/^\/[\w./-]+$/.test(path) || path.includes('..')) throw Error('无效的插图路径 ' + path)
  return 'data:' + mime + ';base64,' + readFileSync(web + '/public' + path).toString('base64')
}

const images = [
  ...readdirSync(web + '/public/theory').filter(name => name.endsWith('.svg')).map(name => '/theory/' + name),
  ...['ferry-letter', 'xiaoxi-focus', 'xiaoxi-smile', 'xiaoxi-happy', ...(studio ? [
    'xiaoxi-revisit', 'xiaoxi-listen', 'xiaoxi-ledger', 'xiaoxi-puzzled', 'room-0', 'room-1', 'room-2', 'room-3', 'room-4',
  ] : [])].map(name => '/studio/' + name + '.webp'),
]

const preview = {
  name: 'single-file-ferry-preview',
  enforce: 'pre',
  transform(code, id) {
    if (!id.startsWith(web + '/src/') && id !== entry) return
    if (id.endsWith('/theory/paperSource.ts')) {
      return "import { figureText } from 'virtual:sample-image'; export async function readFigure(name) { return figureText(name) }"
    }
    // 练习单的谱例经过图形校验，已是独立的 data URL。
    if (id.endsWith('/theory/WorksheetPaper.tsx')) return
    // 内存示例不提供个人备份的导入、导出或重置操作。
    if (id.endsWith('/theory/TheoryBackup.tsx')) return 'export function TheoryBackup() { return null }'
    if (id.endsWith('/theory/backup.ts')) {
      return "import { localStorage, sessionStorage } from '" + here + "/memory.ts'\n" +
        code.replace(/\bglobalThis\.(localStorage|sessionStorage)\b/g, '$1')
    }
    if (/\/theory\/(storage|mock|levelDraft|customLevels)\.ts$/.test(id)) {
      const browserStorage = /\bglobalThis(?=\.((local|session)Storage)\b|\s+as\s+\{\s*(local|session)Storage\b)/g
      return "import * as demoStore from '" + here + "/memory.ts'\n" + code.replace(browserStorage, 'demoStore')
    }
    if (id.endsWith('.tsx') && code.includes('<img')) {
      return "import { SampleImage } from 'virtual:sample-image'\n" + code.replace(/<img\b/g, '<SampleImage')
    }
  },
  resolveId(id) {
    if (id === 'virtual:sample-image') return '\0' + id
  },
  load(id) {
    if (id !== '\0virtual:sample-image') return
    return `import { createElement } from 'react'
      const table = document.getElementById('preview-art')
      const { art, backgrounds } = JSON.parse(table.textContent)
      table.remove()
      backgrounds.forEach((name, index) => {
        document.documentElement.style.setProperty('--preview-art-' + index, 'url(' + art[name] + ')')
      })
      export function figureText(name) {
        return atob(art['/theory/' + name].split(',')[1])
      }
      export function SampleImage(props) {
        if (props.src.startsWith('blob:')) return createElement('img', props)
        if (!art[props.src]) throw Error('缺少内置图片 ' + props.src)
        return createElement('img', { ...props, src: art[props.src] })
      }
    `
  },
}

const result = await build({
  root: web, configFile: false, logLevel: 'warn',
  plugins: [preview, react(), tailwindcss()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false, cssCodeSplit: false, target: 'es2022',
    license: { fileName: 'THIRD-PARTY.md' },
    lib: { entry, name: 'FerryPreview', formats: ['iife'] },
    rolldownOptions: { output: { codeSplitting: false } },
  },
})

const output = [result].flat().flatMap(item => item.output)
const js = output.filter(item => item.type === 'chunk')
const css = output.filter(item => item.fileName.endsWith('.css'))
if (js.length !== 1 || css.length !== 1) throw Error('预期单脚本、单样式')
// 故事版只带来信和选关资源，琴房版另带可交互场景、模拟卷和报告。
// 先收集样式中的本机资源。与 JSX 共用同一张表，每张图片只编码一次。
const backgrounds = new Map()
const style = css[0].source.replace(/url\((['"]?)(\/[\w./-]+)\1\)/g, (_, q, path) => {
  if (path.startsWith('/ocean/')) return 'none'
  if (!studio && /^\/studio\/|^\/atlas\/(exam|report|voyage)\./.test(path)) return 'none'
  if (!backgrounds.has(path)) backgrounds.set(path, backgrounds.size)
  return 'var(--preview-art-' + backgrounds.get(path) + ')'
})
const paths = new Set([...images, ...backgrounds.keys()])
const art = Object.fromEntries([...paths].map(path => [path, data(path)]))
const table = JSON.stringify({ art, backgrounds: [...backgrounds.keys()] }).replaceAll('<', '\\u003c')
const script = js[0].code.replace(/<\/script/gi, '<\\/script')
if (/\b(?:local|session)Storage\b/.test(script)) throw Error('禁止读写真实进度')
// 双击打开的 HTML 可以独立转发，软件许可与本次真正打包的依赖清单随文件保留。
const thirdParty = output.find(item => item.fileName === 'THIRD-PARTY.md')
if (!thirdParty?.source) throw Error('缺少依赖许可清单')
const license = readFileSync(resolve(here, '../../../LICENSE'), 'utf8') + '\n' + thirdParty.source
const credits = license.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' blob:; img-src data: blob:; worker-src blob: data:; media-src blob: data:">
<title>${title} · 离线试玩</title>
<style>${style}</style><script type="application/json" id="preview-art">${table}</script>
<template id="software-notices"><pre>${credits}</pre></template>
<div id="root"></div><noscript>请在支持 JavaScript 的浏览器中打开本文件。</noscript><script>${script}</script></html>`
await mkdir(dirname(target), { recursive: true })
await writeFile(target, html)
console.log('✓ ' + target + ' · ' + (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MiB')
