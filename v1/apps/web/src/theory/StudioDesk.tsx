import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Glyph } from './TheoryLayout'
import { Mark, Prop, StudentPortrait } from './StudioArt'
import {
  JOURNAL, journalCount, LETTERS_PER_STUDENT, SPECIAL_LESSONS, STUDENTS,
  type LessonMode, type StudioOrder, type StudioState,
} from './studio'
import { STUDENT_LETTERS } from './studentLetters'

export function DeskDialog({ title, onDismiss, children, variant = '' }: {
  title: string
  onDismiss: () => void
  children: ReactNode
  variant?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={titleId} className={'desk-dialog ' + variant}
      onCancel={event => { if (event.target === event.currentTarget) onDismiss() }}
      onClick={event => { if (event.target === event.currentTarget) onDismiss() }}>
      <div className="desk-surface">
        <header>
          <h2 id={titleId}>{title}</h2>
          <button className="room-circle" type="button" aria-label="关闭" onClick={onDismiss}><Glyph name="cross" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function StudioJournal({ delivered, onDismiss }: { delivered: number; onDismiss: () => void }) {
  return (
    <DeskDialog title="小汐的琴房手记" onDismiss={onDismiss} variant="desk-paper">
      <p className="desk-note">累计交付 {delivered} 单 · 已解锁 {journalCount(delivered)}/{JOURNAL.length} 篇</p>
      {JOURNAL.map((page, i) => {
        const unlocked = delivered >= page.count
        return (
          <article key={page.count} className="desk-entry" data-unlocked={unlocked}>
            <Prop name={['bell', 'map', 'chair'][i]} />
            <h3>第 {i + 1} 页 · {unlocked ? page.title : '未解锁'}</h3>
            <p>{unlocked ? page.body : '再交付 ' + (page.count - delivered) + ' 单，听小汐讲下一个故事。'}</p>
            {unlocked && <small>琴房纪念物 · {page.gift}</small>}
          </article>
        )
      })}
    </DeskDialog>
  )
}

export function StudentAlbum({ album = {}, initial, onDismiss }: {
  album?: StudioState['album']
  initial?: string
  onDismiss: () => void
}) {
  const [name, setName] = useState(initial ?? STUDENTS.find(s => album[s.name])?.name ?? STUDENTS[0].name)
  const student = STUDENTS.find(item => item.name === name) ?? STUDENTS[0]
  const count = album[student.name] ?? 0
  const [index, setIndex] = useState(Math.max(0, count - 1))
  const total = Object.values(album).reduce((sum, n) => sum + n, 0)
  return (
    <DeskDialog title="学员来信" onDismiss={onDismiss} variant="desk-paper desk-album">
      <p className="desk-note">已收 {total}/{STUDENTS.length * LETTERS_PER_STUDENT} 封 · 每位学员的前三堂课各有一封信。</p>
      <div className="album-list" role="group" aria-label="选择学员">
        {STUDENTS.map(s => (
          <button type="button" key={s.name} aria-pressed={name === s.name} data-has-letter={!!album[s.name]}
            aria-label={s.name + '，' + (album[s.name] ?? 0) + ' 封信'} onClick={() => {
              setName(s.name)
              setIndex(Math.max(0, (album[s.name] ?? 0) - 1))
            }}>
            <StudentPortrait name={s.name} />
            <span>{s.name}</span>
            <span aria-hidden="true" className="letter-seals">{[1, 2, 3].map(i => (
              <i key={i} data-lit={i <= (album[s.name] ?? 0)} />
            ))}</span>
          </button>
        ))}
      </div>
      <article className="album-paper" key={name} aria-live="polite">
        <Prop name="mail" />
        <h3>{name}的{count ? '来信' : '心愿'}</h3>
        {count ? (
          <>
            <blockquote>{STUDENT_LETTERS[student.name][index]}</blockquote>
            <p className="letter-sign">{name}</p>
            <div role="group" aria-label="翻阅来信" className="desk-toggle">
              {STUDENT_LETTERS[student.name].map((_, i) => (
                <button type="button" key={i} disabled={i >= count} aria-pressed={index === i}
                  onClick={() => setIndex(i)}>{i >= count && <Mark name="lock" size={13} />}第 {i + 1} 封</button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p>“{student.wish}”</p>
            <p className="desk-note">交付{name}的第一堂课后，再来拆信吧。</p>
          </>
        )}
      </article>
    </DeskDialog>
  )
}

export function LessonPlanner({ studio, order, onChoose, onDismiss }: {
  studio: StudioState
  order: StudioOrder
  onChoose: (mode: LessonMode | null) => void
  onDismiss: () => void
}) {
  const current = studio.orders.find(item => item.id === studio.special?.orderId)
  return (
    <DeskDialog title={'给' + order.student + '排特别课'} onDismiss={onDismiss} variant="desk-paper">
      <div className="desk-student">
        <StudentPortrait name={order.student} badge />
        <p>每天可排一堂。整关正确率达到 80% 前，随时可以换人、换课。</p>
      </div>
      {current && current.id !== order.id && (
        <p className="desk-replace">选好后，{current.student}将改上普通课。</p>
      )}
      {(['coach', 'stage'] as const).map(mode => {
        const lesson = SPECIAL_LESSONS[mode]
        return (
          <button key={mode} className="desk-choice" type="button" onClick={() => onChoose(mode)}
            aria-pressed={current?.id === order.id && studio.special?.mode === mode}>
            <Glyph name={mode === 'coach' ? 'book' : 'star'} size={24} />
            <span><b>{lesson.name}</b><small>{mode === 'coach' ? '至少答对 80%' : '整关全对'}</small></span>
            <strong>+{lesson.bonus} 练习点</strong>
          </button>
        )
      })}
      <p className="desk-note">挑战课达到 80% 就能按普通报酬交付。想拿加成，可以先重练到全对。</p>
      {current?.id === order.id && (
        <button type="button" className="desk-cancel" onClick={() => onChoose(null)}>取消特别课</button>
      )}
    </DeskDialog>
  )
}

export function RoomGuide({ onDismiss }: { onDismiss: () => void }) {
  return (
    <DeskDialog title="店长指南" onDismiss={onDismiss} variant="desk-paper">
      <article className="desk-entry">
        <Prop name="journal" />
        <h3>接一堂课</h3>
        <p>学员每天零点换一批。选「去备课」，把对应关卡练到 80%，回店交付，赚练习点和 1 口碑。每天可为一位学员排特别课。</p>
        <p>自编课被删除、谱例不支持时，未达标的学员可以换一堂内置课。已经达标的课照常交付。</p>
      </article>
      <article className="desk-entry">
        <Prop name="bell" />
        <h3>给学员讲题</h3>
        <p>交付内置课后，点「课后答疑」。先判断学员选得对不对，再对着解析讲给他听。随时可以收起，不录音、不计分。</p>
      </article>
      <article className="desk-entry">
        <Prop name="piano" />
        <h3>装点琴房</h3>
        <p>每颗最佳星贡献 1 口碑，每掌握一个知识点再加 3。口碑越高，能使用的房型和设施越多。每买一件设施，每单多赚 1 点，收起来也有效。</p>
      </article>
      <article className="desk-entry">
        <Prop name="mail" />
        <h3>听听大家的故事</h3>
        <p>交付后可以收信，也能解锁小汐的手记。攒够 3、6、9 颗星，邀请三位团员加入窗边合奏。试试点窗台上的小猫。</p>
      </article>
      <Link to="/theory" className="room-action">去学习首页 <Glyph name="next" size={16} /></Link>
    </DeskDialog>
  )
}
