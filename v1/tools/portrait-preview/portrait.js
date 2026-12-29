'use strict'
const el = (id) => document.getElementById(id)
const root = document.documentElement
const names = ['街角琴房', '社区琴行', '海湾音乐教室', '港口艺术中心', '海港音乐厅']
let size = window.innerWidth < 365 ? 320 : window.innerWidth < 861 ? 390 : 1366
let tier = 0
let active = 0
let localArt = null
let token = 0
const positions = [0, 1, 2].map(() => ({ scale: 100, x: 0, y: 0 }))
const controls = ['scale', 'x', 'y']
const samplePortrait = (index) => 'data:image/webp;base64,' + samples[index]
const scene = el('scene'),
  home = el('home')
const actor = scene.querySelector('.actor')
// The entrance uses a cropped CSS background. The room instead anchors an image at its bottom edge.
const layer = el('homeLayer')
const gallery = el('frames')
const selectFile = el('upload')
const statusText = el('status')
const pct = (value) => 100 * value + '%'
// All positions scale with the captured container, including the slightly negative portrait inset.
function put(frame, id) {
  const [key, dims, data] = frames[id]
  const [width, height, left, top, w, h, background] = dims
  const base = frame.querySelector('.bg')
  frame.style.setProperty('--native', width + 'px')
  frame.style.setProperty('--x', pct(left / width))
  frame.style.setProperty('--top', pct(top / height))
  frame.style.setProperty('--w', pct(w / width))
  frame.style.setProperty('--h', pct(h / height))
  frame.style.aspectRatio = width + ' / ' + height
  if (frame.dataset.current !== key) {
    frame.dataset.current = key
    base.src = 'data:image/webp;base64,' + data
    base.alt = frame === scene ? names[tier] + '场景，' + size + ' 像素宽的游戏画面' : '首页琴房入口'
  }
  if (frame === home) {
    const img = layer.querySelector('img')
    img.style.width = background.startsWith('118%') ? '118%' : 'auto'
    img.style.height = background.startsWith('118%') ? 'auto' : '136%'
  }
}
function layout() {
  put(scene, size + '-' + tier)
  put(home, size + '-home')
  document
    .querySelectorAll('[data-width]')
    .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.width) === size)))
  Array.from(gallery.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === tier)))
}
function position() {
  const pos = positions[active]
  root.style.setProperty('--dx', pos.x + '%')
  root.style.setProperty('--dy', pos.y + '%')
  root.style.setProperty('--z', String(pos.scale / 100))
  for (const key of controls) {
    const input = el(key)
    input.value = pos[key]
    input.nextElementSibling.textContent = (key !== 'scale' && pos[key] > 0 ? '+' : '') + pos[key] + '%'
  }
}
function choose(index) {
  if (index === 2 && !localArt) return
  active = index
  const src = index === 2 ? localArt.url : samplePortrait(index)
  for (const image of document.querySelectorAll('.actor,#portrait img')) image.src = src
  el('filename').textContent = index === 2 ? localArt.name : '小汐 · ' + (index === 1 ? '开心' : '微笑')
  statusText.textContent = index === 2 ? localArt.hint : 'AI 试玩示例，供参考大小和构图。请按自己的风格画。'
  el('remove').hidden = !localArt
  for (const button of document.querySelectorAll('[data-source]')) {
    const i = Number(button.dataset.source)
    button.disabled = i === 2 && !localArt
    button.setAttribute('aria-pressed', String(index === i))
  }
  position()
}
names.forEach((name, index) => {
  const button = document.createElement('button')
  const tile = document.createElement('i')
  tile.style.backgroundImage = 'url(data:image/webp;base64,' + frames['390-' + index][2] + ')'
  const label = document.createElement('span')
  const part = document.createElement('b')
  part.textContent = name.slice(0, 2)
  label.append(part, name.slice(2))
  button.append(tile, label)
  button.onclick = () => {
    tier = index
    layout()
  }
  gallery.append(button)
})
document.querySelectorAll('[data-width]').forEach(
  (b) =>
    (b.onclick = () => {
      size = Number(b.dataset.width)
      layout()
    })
)
document
  .querySelectorAll('[data-source]')
  .forEach((b) => (b.onclick = () => choose(Number(b.dataset.source))))
el('guide').onchange = (e) => scene.classList.toggle('show', e.target.checked)
for (const key of controls)
  el(key).oninput = (event) => {
    positions[active][key] = Number(event.target.value)
    position()
  }
el('reset').onclick = () => {
  positions[active] = { scale: 100, x: 0, y: 0 }
  position()
}
let drag
actor.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return
  e.preventDefault()
  actor.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: { ...positions[active] } }
  actor.style.cursor = 'grabbing'
}
actor.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return
  for (const k of ['x', 'y']) {
    const input = el(k)
    const amount =
      k === 'x' ? (e.clientX - drag.x) / actor.offsetWidth : (e.clientY - drag.y) / actor.offsetHeight
    positions[active][k] = Math.max(
      +input.min,
      Math.min(+input.max, drag.start[k] + Math.round(100 * amount))
    )
  }
  position()
}
actor.onlostpointercapture = () => {
  drag = null
  actor.style.cursor = ''
}
function release() {
  if (localArt) URL.revokeObjectURL(localArt.url)
  localArt = null
}
function warn(msg) {
  statusText.textContent = msg
  statusText.scrollIntoView({ block: 'nearest' })
}
async function loadFile(file) {
  if (!file) return
  // If two files are selected quickly, only the latest decode may replace the preview.
  const id = ++token
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    return warn('请选择 PNG、WebP 或 JPG 图。透明背景建议用 PNG。')
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
    if (id !== token) {
      URL.revokeObjectURL(url)
      return
    }
    const w = image.naturalWidth,
      h = image.naturalHeight
    if (!w || !h) throw Error()
    release()
    const hint =
      w +
      ' × ' +
      h +
      ' 像素。' +
      (w !== h
        ? '试稿可以用，定稿建议换正方形画布。'
        : file.type === 'image/jpeg'
          ? 'JPG 不含透明背景，定稿请用透明 PNG。'
          : '已在本机预览。')
    localArt = { name: file.name, url, hint }
    positions[2] = { scale: 100, x: 0, y: 0 }
    choose(2)
    if (innerWidth <= 860) scene.scrollIntoView({ block: 'center' })
  } catch {
    URL.revokeObjectURL(url)
    if (id === token) warn('未能读取这张图，请换一张可打开的 PNG、WebP 或 JPG。')
  }
}
el('remove').onclick = () => {
  token++
  release()
  choose(0)
  el('pick').focus({ preventScroll: true })
}
selectFile.onchange = () => {
  loadFile(selectFile.files[0])
  selectFile.value = ''
}
el('pick').onclick = el('quick').onclick = () => selectFile.click()
document.addEventListener('dragover', (e) => {
  e.preventDefault()
  if (e.dataTransfer.types.includes('Files')) el('drop').hidden = false
})
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) el('drop').hidden = true
})
document.addEventListener('drop', (e) => {
  e.preventDefault()
  el('drop').hidden = true
  loadFile(e.dataTransfer.files[0])
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') el('drop').hidden = true
})
layout()
choose(0)
