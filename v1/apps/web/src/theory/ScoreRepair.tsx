import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { commitImport, prepareRepair, type ImportPlan } from './importPlan'
import { ReadOnlyNotation } from './Notation'
import { missingScores } from './scoreCatalog'
import { ScoreList } from './ScoreShelf'
import { Glyph } from './TheoryLayout'
import type { TheoryProgress } from './room'
import type { TheoryLevel } from './types'

type Props = {
  levels: TheoryLevel[]
  getProgress: () => TheoryProgress
  onSaved: (levels: TheoryLevel[]) => void
}

/** 旧题只读。选图和预览都留在当前页，另存前再核对题库和成绩。 */
export function ScoreRepair({ levels, getProgress, onSaved }: Props) {
  const [source, setSource] = useState<TheoryLevel>()
  const [choices, setChoices] = useState(new Map<number, string>())
  const [selecting, setSelecting] = useState<number>()
  const [preview, setPreview] = useState<ImportPlan>()
  const [saved, setSaved] = useState<TheoryLevel>()
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const entries = useRef(new Map<string, HTMLButtonElement>())
  const focus = useRef<'heading' | { entry: string } | null>(null)
  useLayoutEffect(() => {
    if (focus.current === 'heading') heading.current?.focus()
    if (focus.current && focus.current !== 'heading') {
      const button = entries.current.get(focus.current.entry)
      const target = button ?? heading.current ?? document.getElementById('csv-text')
      target?.focus()
    }
    focus.current = null
  }, [source, preview, saved])

  const pending = levels.filter(level => missingScores(level).length)
  if (!pending.length && !source && !saved) return null
  const missing = source ? missingScores(source) : []
  const plan = preview?.items[0]
  const unchanged = plan?.action === 'same'
  const visibleCopy = saved && levels.find(item => item.id === saved.id && JSON.stringify(item) === JSON.stringify(saved))

  function start(level: TheoryLevel | undefined) {
    focus.current = level || !source ? 'heading' : { entry: source.id }
    setSource(level)
    setPreview(undefined)
    setChoices(new Map())
    setError('')
    setSaved(undefined)
  }

  function view() {
    if (!source) return
    try {
      const next = prepareRepair(source, choices, getProgress())
      focus.current = 'heading'
      setError('')
      setPreview(next)
    } catch (reason) { setError(reason instanceof Error ? reason.message : '暂时无法预览，请重试。') }
  }

  function save() {
    if (!preview || !plan) return
    try {
      const updated = commitImport(preview, getProgress())
      onSaved(updated)
      start(undefined)
      focus.current = 'heading'
      setSaved(plan.level)
    } catch (reason) { setError(reason instanceof Error ? reason.message : '没有保存，请重试。') }
  }

  return (
    <section className="score-repair" aria-labelledby="score-repair-title">
      <h2 tabIndex={-1} ref={heading} id="score-repair-title">
        <Glyph name="book" size={19} />
        {plan ? '核对修订版' : source ? '修订谱例' : visibleCopy ? '修订版已就绪' : '自编题需要补图'}
      </h2>
      {!source ? (
        <>
          {visibleCopy && <div className="repaired" role="status">
            <span>{visibleCopy.title}</span>
            <Link to={'/theory/' + encodeURIComponent(visibleCopy.id)}>练习修订版 <Glyph name="next" size={15} /></Link>
          </div>}
          {pending.length > 0 && <p>{visibleCopy
            ? '原关卡和成绩已保留。需要另一种配图时，可以继续修订。'
            : '旧题的谱例不在本机图集中。可另存一份配好图的关卡，原题和历史成绩都会保留。'}</p>}
          {pending.map(level => (
            <button className="repair-origin" key={level.id} type="button"
              aria-label={'修订' + level.title + ' · ' + level.id.slice(7)}
              ref={node => {
                if (node) entries.current.set(level.id, node)
                else entries.current.delete(level.id)
              }}
              onClick={() => start(level)}>
              <span>{level.title}<small>{level.id.slice(7)} · 缺 {missingScores(level).length} 张图</small></span>
              <strong>修订 <Glyph name="next" size={15} /></strong>
            </button>
          ))}
        </>
      ) : (
        <>
          <h3>{plan?.level.title ?? source.title}</h3>
          {plan ? <p>{unchanged
            ? '已有相同的修订版，可直接打开。原题和成绩不变。'
            : '将另存为 ' + plan.level.id.slice(7) + '，共 ' + source.questions.length + ' 题。原题和旧成绩保留，新关单独记录。'}</p>
            : <p>已选 {choices.size} / {missing.length} 张。请对照题干和答案选图，找不到合适的图时可取消。</p>}
          {missing.map(index => {
            const question = source.questions[index]
            const choice = choices.get(index)
            return (
              <article key={index}>
                <small>{index < 0 ? '概念卡' : '第 ' + (index + 1) + ' 题'} · 原图 {question?.image ?? source.concept.image}</small>
                <h4>{question?.prompt ?? source.concept.definition}</h4>
                <p>{question ? '答案　' + question.options[question.answer] : source.concept.example}</p>
                {question?.explanation && <p>{question.explanation}</p>}
                {choice && <div className="import-figure"><ReadOnlyNotation image={choice} /></div>}
                <div className="repair-choice">
                  <code>{choice}</code>
                  {!plan && <button type="button" aria-haspopup="dialog"
                    onClick={e => { e.currentTarget.focus({ preventScroll: true }); setSelecting(index) }}>
                    {choice ? '更换谱例' : '选择谱例'}
                  </button>}
                </div>
              </article>
            )
          })}
          {error && <p role="alert">{error}</p>}
          <div className="repair-actions">
            <button type="button" onClick={() => start(undefined)}>取消</button>
            {plan && <button type="button" onClick={() => {
              focus.current = 'heading'
              setPreview(undefined)
              setError('')
            }}>返回修改</button>}
            {plan ? <button type="button" onClick={save}>{unchanged ? '使用已有副本' : '另存修订版'}</button>
              : <button type="button" onClick={view} disabled={choices.size !== missing.length}>预览修订版</button>}
          </div>
          {selecting !== undefined && <ScoreList dismiss={() => setSelecting(undefined)} choose={name => {
            setChoices(new Map(choices).set(selecting, name))
            setSelecting(undefined)
            setError('')
          }} />}
        </>
      )}
    </section>
  )
}
