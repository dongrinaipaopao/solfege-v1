import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Glyph } from './TheoryLayout'
import { allLevels } from './levels'
import { onDayChange } from './calendar'
import { totalStars, type TheoryProgress } from './room'
import { Mark } from './StudioArt'
import { StudioStage, type StudioLine, type StudioPanel } from './StudioStage'
import { LessonPlanner, RoomGuide, StudentAlbum, StudioJournal } from './StudioDesk'
import { Panorama, StudioDecorator } from './StudioDecor'
import { StudioOrders, SwapPanel } from './StudioOrders'
import { StudioStore } from './StudioStore'
import { ProgressNotice } from './ProgressNotice'
import { StudioLedger } from './StudioLedger'
import { CUSTOM_LEVELS_KEY } from './customLevels'
import { StudioConcert } from './StudioConcert'
import { AfterClass } from './AfterClassPanel'
import {
  buyStudioFacility, deliverStudioOrder, visitStudio, purchaseUpgrade, saveStudioDecor,
  scheduleStudioLesson, swapStudioLesson, THEORY_STORAGE_KEY,
} from './storage'
import {
  FACILITIES, JOURNAL, journalCount, SPECIAL_LESSONS, reputation, studioOf, tierIndex,
  type LessonMode, type StudioDecor, type StudioOrder,
} from './studio'

const REASON_TEXT: Record<string, string> = {
  storage: '没有保存成功，请检查浏览器可用空间和存储权限。',
  'max-level': '已经满级。',
  'not-enough-points': '练习点不够，再去练一关。',
  'unknown-order': '今天的订单已更新，请重新选择学员。',
  'swap-changed': '题库或课表有变化，请重新查看换课建议。',
  'lesson-locked': '学员已达标，不能再调整特别课了。',
  delivered: '这单已经交付过了。',
  'not-ready': '还没达标，整关正确率达到 80% 再来交付吧。',
  owned: '已经摆好了。',
  locked: '暂时还没有解锁。',
}

interface Feedback {
  text: string
  success: boolean
  celebrate?: boolean
  line?: StudioLine
  focusOrder?: string
}

export function TheoryRoom({ sample = false }: { sample?: boolean }) {
  const levels = allLevels()
  const [{ progress, issue }, setVisit] = useState(() => visitStudio(levels))
  const [notice, setNotice] = useState<Feedback | null>(null)
  const [panel, setPanel] = useState<StudioPanel | null>(null)
  const closed = !progress.studio
  const heading = useRef<HTMLHeadingElement>(null)
  const studio = studioOf(progress)
  const priorView = useRef({ closed, panel })
  const planning = panel && typeof panel === 'object' && 'lesson' in panel
    ? studio.orders.find(order => order.id === panel.lesson) : null
  const score = reputation(progress, levels)
  const tier = tierIndex(score)
  const dismiss = () => setPanel(null)

  useEffect(() => {
    const prev = priorView.current
    const lost = prev.panel && !panel && document.activeElement === document.body
    if (prev.closed !== closed || lost) heading.current?.focus()
    priorView.current = { closed, panel }
  }, [closed, panel])

  useEffect(() => {
    function refresh(now: Date) {
      const next = visitStudio(allLevels(), now, issue ? 'enter' : 'sync')
      setVisit(next)
      setPanel(null)
      setNotice(next.progress.studio ? { text: '新的一天开始了，课表已经更新。', success: true } : null)
    }
    function sync(event: StorageEvent | PageTransitionEvent) {
      if ('persisted' in event) {
        if (!event.persisted) return
      } else if (event.key !== THEORY_STORAGE_KEY && event.key !== CUSTOM_LEVELS_KEY && event.key !== null) return
      setVisit(visitStudio(allLevels(), new Date(), 'sync'))
      setNotice(null)
      setPanel(null)
    }
    const cancelDayChange = closed ? undefined : onDayChange(studio.day, refresh)
    window.addEventListener('pageshow', sync)
    window.addEventListener('storage', sync)
    return () => {
      cancelDayChange?.()
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('storage', sync)
    }
  }, [studio.day, closed, issue])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 4600)
    return () => window.clearTimeout(timeout)
  }, [notice])

  function settle(result: { ok: boolean; reason?: string; progress: TheoryProgress }, text: string, line?: StudioLine,
    celebrate = false, focusOrder?: string) {
    dismiss()
    if (result.reason === 'unknown-order') setVisit(visitStudio(levels))
    else if (result.progress.studio || result.ok) setVisit({ progress: result.progress, issue: result.ok ? null : issue })
    setNotice(result.ok ? { success: true, text, line, celebrate, focusOrder } :
      { success: false, text: REASON_TEXT[result.reason ?? ''] ?? '操作失败，请重试。' })
  }

  function plan(order: StudioOrder, mode: LessonMode | null) {
    const text = mode
      ? order.student + '的' + SPECIAL_LESSONS[mode].name + '已排好，达标前可调整。'
      : '今天的特别课名额已空出。'
    settle(scheduleStudioLesson(order.id, mode), text, mode ? {
      expression: 'focus', text: '我在' + order.student + '的名字旁画了颗星。一起去备课吧！',
    } : undefined)
  }

  function deliver(order: StudioOrder) {
    const result = deliverStudioOrder(order.id)
    const updated = studioOf(result.progress)
    const paid = updated.orders.find(item => item.id === order.id)?.paid
    const earned = journalCount(updated.delivered)
    const gift = earned > journalCount(studio.delivered) && JOURNAL[earned - 1]?.gift
    const letter = (updated.album?.[order.student] ?? 0) > (studio.album?.[order.student] ?? 0)
    const line: StudioLine = gift ? { expression: 'happy', text: '琴房多了' + gift + '！我把它的故事写进手记啦。' }
      : letter ? { expression: 'surprise', text: order.student + '留了封信给你。我放进信箱啦！' }
        : { expression: 'happy', text: '这堂课辛苦啦！我把谱子收好了。' }
    settle(result, order.student + '下课啦 · 练习点 +' + paid + ' · 口碑 +1' + (letter ? ' · 收到来信' : ''), line, true)
  }

  function arrange(decor: StudioDecor, text: string) {
    settle(saveStudioDecor(decor, levels), text, { expression: 'smile', text })
  }

  function toggle(id: string) {
    const hidden = studio.decor?.hidden ?? []
    const show = hidden.includes(id)
    const name = FACILITIES.find(item => item.id === id)?.name
    arrange({ ...studio.decor, hidden: show ? hidden.filter(item => item !== id) : [...hidden, id] },
      name + (show ? '已摆好。' : '已收纳，订单加成保留。'))
  }

  function buy(id: string) {
    const name = FACILITIES.find(item => item.id === id)?.name
    settle(buyStudioFacility(id, levels), name + '已摆好，每单多得 1 点。',
      { expression: 'happy', text: '有了' + name + '，下次上课就能用上了！' }, true)
  }

  if (closed) return (
    <main className="room-page room-closed">
      <div className="room-reopen">
        <div aria-hidden="true"><img src="/studio/xiaoxi-smile.webp" alt="" width="600" height="600" /></div>
        <h1 tabIndex={-1} ref={heading}>琴房已重置</h1>
        <p>旧课表已收起。重新开门后，<br />小汐会按你的进度排好今天的课。</p>
        <footer>
          <Link className="room-quiet" to="/">回首页</Link>
          <button className="room-action" type="button" onClick={() => setVisit(visitStudio(allLevels()))}>
            <Mark name="music" size={18} />重新开门
          </button>
        </footer>
      </div>
    </main>
  )

  const objectPanel = typeof panel === 'object' ? panel : null
  const swap = objectPanel && 'swap' in objectPanel ? objectPanel.swap : null
  const teaching = objectPanel && 'teach' in objectPanel
    ? studio.orders.find(o => o.id === objectPanel.teach && o.delivered) : null
  return (
    <main className="room-page">
      <header className="room-heading">
        <Link className="room-circle" to="/" aria-label="返回学习首页" title="返回学习首页"><Mark name="back" /></Link>
        <h1 tabIndex={-1} ref={heading}>我的琴房</h1>
        <div className="room-wallet">
          <button type="button" onClick={() => setPanel('ledger')} title="查看课后小票" aria-haspopup="dialog">
            <Mark name="music" size={18} /><span>练习点</span> <b aria-live="polite">{progress.points}</b>
            <span className="sr-only">查看课后小票</span>
          </button>
          <span><Glyph name="star" size={16} /><span>累计星星</span> <b>{totalStars(progress)}</b></span>
        </div>
        <button className="room-circle" type="button" onClick={() => setPanel('guide')}
          aria-label="店长指南" title="店长指南" aria-haspopup="dialog"><Mark name="help" size={22} /></button>
      </header>
      <ProgressNotice issue={issue} />
      <div className="room-workspace">
        <StudioStage key={[studio.day, studio.delivered, progress.points, studio.special?.orderId, studio.special?.mode].join(':')}
          progress={progress} score={score} message={notice?.line} celebrate={notice?.celebrate ? 1 : 0} onOpen={setPanel} />
        <StudioOrders progress={progress} levels={levels} focusOrder={notice?.focusOrder} onOpen={setPanel} onDeliver={deliver} />
      </div>
      <StudioStore progress={progress} tier={tier} onOpen={setPanel} onBuy={buy} onToggle={toggle}
        onUpgrade={(id, name) => settle(purchaseUpgrade(id), name + '已升级！',
          { expression: 'happy', text: '又升了一级，快去练一关试试吧。' }, true)} />
      <div role="status" className="room-toast">
        {notice && !panel && <span data-success={notice.success}>
          <Glyph name={notice.success ? 'check' : 'alert'} size={18} />{notice.text}
        </span>}
      </div>
      {panel === 'guide' && <RoomGuide onDismiss={dismiss} />}
      {panel === 'ledger' && <StudioLedger progress={progress} sample={sample} onDismiss={dismiss} />}
      {panel === 'panorama' && <Panorama progress={progress} tier={tier} onDismiss={dismiss} />}
      {panel === 'concert' && <StudioConcert progress={progress} tier={tier} onDismiss={dismiss} />}
      {teaching && <AfterClass order={teaching} progress={progress} onDismiss={dismiss} />}
      {panel === 'journal' && <StudioJournal delivered={studio.delivered} onDismiss={dismiss} />}
      {(panel === 'letters' || (objectPanel && 'letter' in objectPanel)) && (
        <StudentAlbum album={studio.album} initial={objectPanel && 'letter' in objectPanel ? objectPanel.letter : undefined}
          onDismiss={dismiss} />
      )}
      {(panel === 'decor' || (objectPanel && 'preview' in objectPanel)) && (
        <StudioDecorator progress={progress} score={score} onDismiss={dismiss} onArrange={arrange} onBuy={buy}
          preview={objectPanel && 'preview' in objectPanel ? objectPanel.preview : undefined} />
      )}
      {swap && <SwapPanel offer={swap} onDismiss={dismiss} onConfirm={() => {
        settle(swapStudioLesson(swap), '已为' + swap.replacement.student + '换好课。', {
          expression: 'smile', text: '新课已写在原来的位置。今天的学员，一个也没落下。'
        }, false, swap.replacement.id)
      }} />}
      {planning && <LessonPlanner studio={studio} order={planning} onDismiss={dismiss} onChoose={mode => plan(planning, mode)} />}
    </main>
  )
}
