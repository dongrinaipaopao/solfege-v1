// Called by the v1 iframe's score renderer, including during reference playback.
// A whole note group can include a stem, dots or accidentals. Follow its head only.
function markPracticeNote(note) {
  const wrap = document.getElementById('vrvPractice')
  const score = document.getElementById('vrvPracticeScore')
  const ring = document.getElementById('vrvPracticeRing')
  if (!note) return
  const active = score.querySelector('.note.current')
  if (active !== note) {
    active?.classList.remove('current')
    note.classList.add('current')
  }
  if (!wrap.clientWidth) return
  const svg = score.querySelector('svg.definition-scale')
  if (svg && !svg.hasAttribute('data-fitted')) {
    const single = svg.querySelectorAll('g.system').length === 1
    score.classList.toggle('single', single)
    if (single) {
      // Verovio reserves the right half of the page even on very short exercises.
      const box = svg.getBBox()
      // Preserve the tempo marking above the staff and leave room below ledger lines.
      const height = box.y + box.height + 280
      if (box.width) svg.setAttribute('viewBox', [box.x - 300, 0, box.width + 600, height].join(' '))
    }
    svg.setAttribute('data-fitted', '')
  }
  // The pitch engine rebuilds the strip synchronously just after drawing the staff.
  queueMicrotask(() => {
    if (!note.isConnected || !note.classList.contains('current')) return
    const strip = document.getElementById('noteStrip')
    const index = Array.from(score.querySelectorAll('g.note')).indexOf(note)
    const chip = strip.children[index]
    strip.querySelector('.listening')?.classList.remove('listening')
    if (!chip || !strip.clientHeight) return
    if (!chip.classList.contains('active')) chip.classList.add('listening')
    const row = chip.getBoundingClientRect()
    const list = strip.getBoundingClientRect()
    if (row.top < list.top + 2 || row.bottom > list.bottom - 2) {
      strip.scrollTop += row.top - list.top - (list.height - row.height) / 2
    }
  })
  const head = (note.querySelector('.notehead') || note).getBoundingClientRect()
  const bounds = score.getBoundingClientRect()
  const y = head.top + head.height / 2 - bounds.top
  ring.hidden = false
  ring.style.left = head.left + head.width / 2 - bounds.left + 'px'
  ring.style.top = y + 'px'
  if (y < wrap.scrollTop + 15 || y > wrap.scrollTop + wrap.clientHeight - 15) {
    wrap.scrollTop = Math.max(0, y - wrap.clientHeight / 2)
  }
}

// Preserve the existing pitch engine and controls, grouping them by task.
document.addEventListener('DOMContentLoaded', () => {
  const find = id => document.getElementById(id)
  const tabs = document.querySelector('.tabs')
  const panel = find('practicePanel')
  const score = find('vrvPracticeScore')
  // A rotation or a return from another tab can resize a score without changing its index.
  new ResizeObserver(() => markPracticeNote(score.querySelector('.note.current'))).observe(score)
  const freeTitle = document.createElement('h2')
  freeTitle.textContent = '自由测音'
  find('freePanel').prepend(freeTitle)
  const settings = document.createElement('div')
  settings.className = 'card songSettings'
  const exercise = panel.firstElementChild
  // Attach the new container before moving controls still looked up by ID.
  panel.prepend(settings)
  settings.append(exercise.querySelector('.sectionTitle'), find('catFilter'), find('melodySel'), exercise.querySelector('.settings'))
  // The two lists are rebuilt by the legacy renderer after every selection.
  // Keep a persistent button for small screens so keyboard focus survives that redraw.
  const picker = document.createElement('button')
  const current = document.createElement('span')
  picker.type = 'button'
  picker.className = 'sectionTitle melodyPicker'
  picker.setAttribute('aria-controls', 'catFilter melodySel')
  picker.setAttribute('aria-expanded', 'false')
  picker.append('选择练习曲目', current)
  settings.prepend(picker)
  function updateTitle() {
    const selected = find('melodySel').querySelector('.melChip.on')
    if (selected) current.textContent = selected.textContent
  }
  picker.addEventListener('click', () => {
    picker.setAttribute('aria-expanded', String(picker.getAttribute('aria-expanded') !== 'true'))
  })
  // The renderer replaces every chip. Wait for labelControls to restore tabindex.
  function focusSelection(list) {
    queueMicrotask(() => find(list).querySelector('.melChip.on')?.focus({ preventScroll: true }))
  }
  find('catFilter').addEventListener('click', event => {
    if (!event.target.matches('.melChip.cat')) return
    focusSelection('catFilter')
    find('melodySel').scrollTop = 0
  })
  find('melodySel').addEventListener('click', event => {
    if (!event.target.matches('.melChip[data-id]')) return
    // The host can also select a song on initial load without taking focus.
    if (!event.isTrusted && !document.hasFocus()) return
    if (picker.getClientRects().length) {
      picker.setAttribute('aria-expanded', 'false')
      picker.focus({ preventScroll: true })
      picker.scrollIntoView({ block: 'nearest' })
    } else {
      focusSelection('melodySel')
    }
  })
  const preferences = document.createElement('details')
  const summary = document.createElement('summary')
  summary.textContent = '练习设置 · 唱名、速度、音色、节拍器'
  preferences.append(summary, settings.querySelector('.settings'))
  settings.append(preferences)
  const monitor = document.createElement('div')
  monitor.className = 'monitor'
  find('liveCard').before(monitor)
  monitor.append(find('liveCard'), find('mainBtns'), find('result'))
  find('btnStart').title = '开始或停止麦克风练习'
  find('tabPractice').textContent = '视唱练习'
  find('tabFree').textContent = '自由测音'
  find('tabHistory').textContent = '练习记录'
  find('btnStdTone').textContent = '标准音 A4'
  tabs.append(find('btnStdTone'))
  // Existing handlers are assigned during boot, so keep those nodes and their IDs.
  function labelControls() {
    document.querySelectorAll('.tab, .subTab, .melChip').forEach(el => {
      el.tabIndex = 0
      el.setAttribute('role', 'button')
      el.setAttribute('aria-pressed', String(el.classList.contains('on')))
    })
  }
  queueMicrotask(() => {
    labelControls()
    updateTitle()
    tabs.classList.add('ready')
  })
  new MutationObserver(() => {
    labelControls()
    updateTitle()
  }).observe(find('melodySel'), { childList: true })
  document.addEventListener('click', event => {
    if (!event.target.closest('#rhythmPanel')) labelControls()
  })
  document.addEventListener('keydown', event => {
    if (!event.target.matches('.tab, .subTab, .melChip')) return
    if (event.key !== 'Enter' && event.code !== 'Space') return
    event.preventDefault()
    if (!event.repeat) event.target.click()
  })
})
