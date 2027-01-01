import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Glyph } from './TheoryLayout'
import { canTeach } from './afterClass'
import { DeskDialog } from './StudioDesk'
import { THEORY_LEVELS } from './levels'
import { hasLessonScores } from './scoreCatalog'
import { Mark, StudentPortrait } from './StudioArt'
import {
  ORDER_PASS_PERCENT, STUDENTS, orderBest, orderPayout, specialFor, specialLocked, studioOf,
  SPECIAL_LESSONS, swapOffer, type OrderKind, type StudioOrder, type SwapOffer,
} from './studio'
import type { TheoryProgress } from './room'
import type { TheoryLevel } from './types'
import type { StudioPanel } from './StudioStage'

const REQUEST: Record<OrderKind, string> = {
  wrong: '订正错题', weak: '薄弱巩固', new: '新课', review: '考前复习',
}

export function SwapPanel({ offer, onDismiss, onConfirm }: {
  offer: SwapOffer
  onDismiss: () => void
  onConfirm: () => void
}) {
  const { replacement, best, mode, base } = offer
  const target = THEORY_LEVELS.find(level => level.id === replacement.levelId)!
  const lesson = mode ? SPECIAL_LESSONS[mode] : null
  const ready = (best ?? 0) >= ORDER_PASS_PERCENT
  return (
    <DeskDialog title={'给' + replacement.student + '换课'} onDismiss={onDismiss} variant="desk-paper desk-swap">
      <div className="desk-student">
        <StudentPortrait name={replacement.student} badge />
        <p>原来的课暂时上不了。今天可以换一堂内置课，之前的练习记录都会保留。</p>
      </div>
      <article className="swap-ticket">
        <small>{REQUEST[replacement.kind]} · {target.knowledgePoint}</small>
        <h3>{target.title}</h3>
        <p>{ready ? '出单后已练到 ' + best + '%，换课后可直接交付。'
          : '整关答对 80% 就能交付。'}</p>
        <div><b>交付得 {base} 练习点</b><span>口碑 +1</span></div>
      </article>
      {lesson && <p className="desk-note">{ready
        ? '这关已经达标，按普通课交付。' + lesson.name + '的名额可以留给其他学员。'
        : '保留' + lesson.name + '，' + (lesson.target === 100 ? '整关全对' : '达标') + '再加 ' + lesson.bonus + ' 点。'}</p>}
      <p className="desk-note">换课后，即使恢复原关卡，今天也继续上这堂课。</p>
      <div className="student-actions">
        <button className="room-quiet" type="button" onClick={onDismiss}>暂不换课</button>
        <button className="room-action" type="button" onClick={onConfirm}>确认换课</button>
      </div>
    </DeskDialog>
  )
}

function StudentOrder({ order, progress, levels, focus, canPlan, onOpen, onDeliver }: {
  order: StudioOrder
  progress: TheoryProgress
  levels: readonly TheoryLevel[]
  focus: boolean
  canPlan: boolean
  onOpen: (panel: StudioPanel) => void
  onDeliver: (order: StudioOrder) => void
}) {
  const studio = studioOf(progress)
  const lesson = specialFor(studio, order)
  const student = STUDENTS.find(item => item.name === order.student)
  const wish = student?.wish ?? '能陪我再过一遍这段谱子吗？'
  const best = orderBest(progress, order)
  const ready = best !== null && best >= ORDER_PASS_PERCENT
  const level = levels.find(item => item.id === order.levelId)
  const title = level && hasLessonScores(level) ? level.title : undefined
  const replacement = !title && !ready && !order.delivered ? swapOffer(progress, order.id, levels) : null
  const pursue = title && lesson && (best ?? 0) < lesson.target
  const actions = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (focus) actions.current?.querySelector<HTMLElement>('.room-action')?.focus()
  }, [focus])
  const lessonUrl = '/theory/' + encodeURIComponent(order.levelId) + '?from=room'
  const letters = student && studio.album?.[student.name]
  return (
    <li className="studio-order" data-special={!!lesson} data-ready={ready} data-done={!!order.delivered}>
      <div className="student-info">
        <StudentPortrait name={order.student} badge />
        <div className="student-details">
          <h3>{order.student}<span>{lesson?.name ?? REQUEST[order.kind]}</span></h3>
          <p>{title ?? (level ? '谱例不可用' : '关卡已移除')}{best !== null && !order.delivered && ' · 最佳 ' + best + '%'}</p>
        </div>
        {order.delivered ? (
          <b className="studio-paid"><Glyph name="check" size={16} />已交付{order.paid !== undefined && ' +' + order.paid}</b>
        ) : (
          <div className="studio-payout">
            <strong><Mark name="music" size={15} />+{orderPayout(progress, order)}<span className="sr-only"> 练习点</span></strong>
            <span>口碑 +1</span>
          </div>
        )}
      </div>
      {order.delivered ? (
        <div className="after-actions">
          {canTeach(order) && (
            <button type="button" className="teach-student" aria-haspopup="dialog" aria-label={'课后答疑 · ' + order.student}
              onClick={event => {
                event.currentTarget.focus({ preventScroll: true })
                onOpen({ teach: order.id })
              }}>
              <Glyph name="book" size={17} />课后答疑
            </button>
          )}
          {letters && <button type="button" className="read-letter" onClick={() => onOpen({ letter: order.student })}
            aria-haspopup="dialog">读{order.student}的来信 <Glyph name="next" size={15} /></button>}
        </div>
      ) : (
        <>
          {replacement && <p className="student-wish">“我还想上课。可以换个练习吗？”</p>}
          {(title || ready) && (
            <p className="student-wish">
              {ready ? '“我准备好了，咱们开始吧！”' : '“' + wish + '”'}
            </p>
          )}
          {pursue && <p className="extra-pay"><Mark name="sparkle" size={14} />
            {lesson.target === 100 ? '全对' : '达标'}再加 {lesson.bonus} 点{ready && '，现在交付只领普通报酬'}</p>}
          <div className="student-actions" ref={actions}>
            {canPlan && !ready && title && (
              <button type="button" className="room-quiet" onClick={() => onOpen({ lesson: order.id })} aria-haspopup="dialog">
                <Glyph name="calendar" size={16} />{lesson ? '调整特别课' : '排特别课'}
              </button>
            )}
            {ready ? (
              <>
                {pursue && title && <Link className="room-quiet" to={lessonUrl}>再冲全对</Link>}
                <button type="button" className="room-action" onClick={() => onDeliver(order)}>交付给{order.student}</button>
              </>
            ) : title ? (
              <Link to={lessonUrl} className="room-action">去备课 <Glyph name="next" size={15} /></Link>
            ) : replacement ? (
              <button type="button" className="room-action" aria-haspopup="dialog" onClick={e => {
                e.currentTarget.focus({ preventScroll: true })
                onOpen({ swap: replacement })
              }}>换一堂课</button>
            ) : <span>明天会有新学员</span>}
          </div>
        </>
      )}
    </li>
  )
}

export function StudioOrders({ progress, levels, focusOrder, onOpen, onDeliver }: {
  focusOrder?: string
  progress: TheoryProgress
  levels: readonly TheoryLevel[]
  onOpen: (panel: StudioPanel) => void
  onDeliver: (order: StudioOrder) => void
}) {
  const studio = studioOf(progress)
  const canPlan = !specialLocked(progress)
  const done = studio.orders.filter(o => o.delivered).length
  const [, month, day] = studio.day.split('-')
  const complete = done === studio.orders.length
  const list = useRef<HTMLUListElement>(null)
  const [second, setSecond] = useState(false)
  function turn(toEnd: boolean) {
    const node = list.current
    if (node) node.scrollTop = toEnd ? node.scrollHeight : 0
  }
  // 从第 3、4 位学员的关卡回来时，优先露出已经达标的订单。
  useLayoutEffect(() => {
    const ready = list.current?.querySelector<HTMLElement>('[data-ready="true"][data-done="false"]')
    if (list.current && ready) list.current.scrollTop = ready.offsetTop - list.current.offsetTop
    else turn(false)
  }, [studio.day])
  return (
    <section className="studio-agenda" aria-label="今日课表">
      <header>
        <div className="agenda-heading">
          <time dateTime={studio.day}><span>{Number(month)} 月</span><b>{Number(day)}</b></time>
          <h2>今日学员</h2>
          {studio.orders.length > 2 && (
            <div className="agenda-pages">
              <button type="button" aria-label="上一组学员" disabled={!second} onClick={() => turn(false)}><Glyph name="next" size={16} /></button>
              <button type="button" aria-label="下一组学员" disabled={second} onClick={() => turn(true)}><Glyph name="next" size={16} /></button>
            </div>
          )}
          <span>已交付 <b>{done}</b> / {studio.orders.length}</span>
        </div>
        <p>{complete ? '今天的课已上完。明天零点再见！' : '整关答对 80% 即可交付，零点更新课表。'}</p>
      </header>
      <ul aria-label="今日学员订单" className="studio-orders" ref={list} tabIndex={studio.orders.length > 2 ? 0 : undefined}
        onScroll={e => { const el = e.currentTarget; setSecond(el.scrollTop > (el.scrollHeight - el.clientHeight) / 2) }}>
        {studio.orders.map(order => (
          <StudentOrder key={order.id} order={order} progress={progress} canPlan={canPlan}
            levels={levels} focus={focusOrder === order.id}
            onOpen={onOpen} onDeliver={onDeliver} />
        ))}
      </ul>
      <footer>
        {complete ? (
          <button type="button" onClick={() => onOpen('concert')} aria-haspopup="dialog">
            <Mark name="music" size={17} />开一场窗边合奏 <Glyph name="next" size={14} />
          </button>
        ) : (
          <span><Mark name="ticket" size={16} />{studio.special ? '今日特别课已安排' : canPlan && studio.orders.some(order =>
            !order.delivered && (orderBest(progress, order) ?? 0) < ORDER_PASS_PERCENT) ? '可排 1 堂特别课' : '今日排课已结束'}</span>
        )}
        {done > 0 ? (
          <button className="agenda-ledger" type="button" onClick={() => onOpen('ledger')} aria-haspopup="dialog">
            <Mark name="ticket" size={16} />课后小票 <Glyph name="next" size={14} />
          </button>
        ) : <Link to="/theory">去练一关 <Glyph name="next" size={14} /></Link>}
      </footer>
    </section>
  )
}
