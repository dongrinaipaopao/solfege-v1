import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Keep the original demo and Verovio's relative URLs intact. Dev and production serve
// the same self-contained iframe, including the instrument when offline.
const entry = 'legacy/index.html'
function earPage(root) {
  const read = file => readFileSync(resolve(root, file), 'utf8')
  let html = read('public/' + entry)
  function replaceSection(start, end, body) {
    const from = html.indexOf(start)
    const to = html.indexOf(end, from + start.length)
    if (from < 0 || to < 0) throw new Error('无法定位视唱练耳模板区段 ' + start)
    html = html.slice(0, from) + body + html.slice(to)
  }
  replaceSection('  /* ---------- 节奏游戏', '  .gradeRow', '')
  replaceSection('  <!-- 节奏游戏 -->', '  <!-- 自由检测 -->', read('ear/panel.html'))
  replaceSection('window.CharAssets =', '</script>', '')
  replaceSection('/* 节奏游戏（音游式）', '</script>',
    ['drums', 'lane', 'timing', 'output', 'rhythm', 'practice'].map(name => read('ear/' + name + '.js')).join('\n;\n'))
  // Route only the v1 singing cursor to the notehead-aware renderer.
  replaceSection('    var br = el.getBoundingClientRect();', '    var cr = score.getBoundingClientRect();',
    "    if (which === 'practice') return markPracticeNote(el);\n    var br = el.getBoundingClientRect();\n")
  // 只替换 v1 的设备生命周期。音准判定与报告仍使用打包副本里的实现。
  replaceSection('  function ensureToneCtx() {', '  function playTone(',
    '  function ensureToneCtx() { return S.toneCtx }\n')
  replaceSection('  function startMetronome() {', '  function stopMetronome() {', '')
  replaceSection('  function startAudio() {', '  /* ---------------- 主循环',
    read('ear/capture.js') + '\n' + read('ear/reference.js') + '\n')
  replaceSection('    S.audio.analyser.getFloatTimeDomainData(S.audio.buf);', '    var r = DSP.detectPitch(',
    '    if (!readInputFrame()) return\n')
  replaceSection('  function beginContinuous() {', '  function stopContinuous() {', '')
  replaceSection("    $('btnStart').onclick = function () {", "    $('btnRefAll').onclick", '    bindPracticeAudio()\n')
  replaceSection("    $('btnStdTone').onclick = function () {", "    $('btnCopyReport').onclick", '')
  // 判定函数返回后，原循环还会预约下一帧。微任务中一并取消，并保留刚生成的报告。
  replaceSection('      finishSingSession();', '      return;',
    '      try { finishSingSession() } finally { queueMicrotask(stopAudio) }\n')
  return html.replace('</style>', () => read('ear/practice.css') + '\n</style>')
}

// Keep Pelagia standalone for offline play and file:// distribution.
function pelagiaPage(root) {
  const read = file => readFileSync(resolve(root, 'pelagia', file), 'utf8')
  let html = read('index.html')
  for (const name of ['sea', 'sound', 'midi', 'main']) {
    html = html.replace('//__' + name.toUpperCase() + '__', () => read(name + '.js'))
  }
  return html.replace('</style>', () => read('mobile.css') + '</style>')
}

/** @returns {import('vite').Plugin} */
function standalonePages() {
  let root
  const pages = new Map([[entry, earPage], ['pelagia.html', pelagiaPage]])
  return {
    name: 'solfege-standalone-pages',
    configResolved(config) { root = config.root },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const render = pages.get(req.url?.split('?')[0].slice(1))
        if (!render) return next()
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(render(root))
      })
    },
    generateBundle() {
      for (const [fileName, render] of pages) {
        this.emitFile({ type: 'asset', fileName, source: render(root) })
      }
    },
  }
}

export default defineConfig({
  build: { license: { fileName: 'THIRD-PARTY.md' } },
  plugins: [react(), tailwindcss(), standalonePages(), {
    name: 'solfege-offline-chunks',
    apply: 'build',
    // 独立页、插画和谱例沿用同一网址。只替换这些文件时也必须触发 SW 更新。
    writeBundle({ dir }) {
      if (!dir) return
      const files = {}
      for (const file of readdirSync(dir, { recursive: true }).sort()) {
        if (file === 'sw.js') continue
        if (!/\.(html|js|css|png|webp|svg|webmanifest)$/.test(file)) continue
        const path = file === 'index.html' ? '/' : '/' + file.replaceAll('\\', '/')
        files[path] = createHash('sha256').update(readFileSync(resolve(dir, file))).digest('base64')
      }
      const source = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
      const placeholder = '/* build-files */ {}'
      if (!source.includes(placeholder)) throw new Error('无法写入离线资源清单')
      writeFileSync(resolve(dir, 'sw.js'), source.replace(placeholder, () => JSON.stringify(files)))
    },
    transformIndexHtml(_html, { bundle }) {
      const files = Object.keys(bundle ?? {}).filter(file => /\.(js|css)$/.test(file))
      return [{ tag: 'meta', attrs: { name: 'offline-chunks', content: files.map(file => '/' + file).join(' ') } }]
    },
  }],
})
