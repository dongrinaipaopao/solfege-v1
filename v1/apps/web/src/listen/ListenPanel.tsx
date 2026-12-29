import { useRef, useState } from 'react'
import { Glyph } from '../theory/TheoryLayout'
import type { Pair } from './examples'
import { ScoreView } from './ScoreView'
import { singleStep } from './timeline'
import { useListening } from './useListening'

const letters = ['A', 'B']
type Challenge = { target: 0 | 1; onNext: (pick: number) => void; last: boolean }

function Ripple({ active }: { active: boolean }) {
  return (
    <span aria-hidden="true" className="listen-ripple" data-playing={active || undefined}>
      {[3, 6, 10, 4, 9, 16, 11, 6, 14, 21, 9, 15, 25, 13, 7, 18, 10, 15, 8, 4, 10, 5, 3].map((height, i) =>
        <i key={i} style={{ height: height * 2, animationDelay: -i * 0.17 + 's' }} />)}
    </span>
  )
}

export function ListenPanel({ pair, challenge }: { pair: Pair; challenge?: Challenge }) {
  const { play, stop, playing, error, clearError } = useListening()
  const [slow, setSlow] = useState(false)
  const [selected, setSelected] = useState(0)
  const [step, setStep] = useState(0)
  const [quiz, setQuiz] = useState(Boolean(challenge))
  const [target, setTarget] = useState<number>(challenge?.target ?? 0)
  const [heard, setHeard] = useState(false)
  const [pick, setPick] = useState<number>()
  const body = useRef<HTMLDivElement>(null)
  const answered = pick !== undefined
  const correct = pick === target
  const current = playing?.mode === 'both' ? (playing.frame?.clip ?? 0) : selected
  const clip = pair.clips[current]
  const index = playing?.mode === 'step' ? step : playing?.frame?.step ?? Math.min(step, clip.steps.length - 1)
  const inTest = quiz && !answered

  function focusPanel() {
    body.current?.focus({ preventScroll: true })
    body.current?.scrollIntoView({ block: 'nearest' })
  }

  function changeView(next: boolean, fresh = false) {
    stop()
    clearError()
    if (fresh) {
      setTarget(Math.random() < 0.5 ? 0 : 1)
      setHeard(false)
      setPick(undefined)
    }
    setQuiz(next)
    focusPanel()
  }

  function listen(i: number) {
    setSelected(i)
    setStep(0)
    void play(i === 0 ? 'a' : 'b', [pair.clips[i]], slow)
  }

  function both() {
    setSelected(0)
    setStep(0)
    void play('both', pair.clips, slow, () => setSelected(1))
  }

  function single(i: number) {
    setSelected(current)
    setStep(i)
    void play('step', [singleStep(clip, i)], slow)
  }

  function choose(answer: number) {
    if (!heard || answered) return
    stop()
    setPick(answer)
    setSelected(target)
    setStep(0)
    focusPanel()
  }

  return (
    <div ref={body} className="listen-panel" tabIndex={-1}>
      <p className="listen-cue">{pair.cue}</p>
      {answered && (
        <div role="status" className="listen-feedback" data-correct={correct}>
          <strong><Glyph name={correct ? 'check' : 'idea'} />{correct ? '听对了' : '再听听这里'} · {letters[target]}　{pair.clips[target].title}</strong>
          {!correct && <p>你选了 {letters[pick]}　{pair.clips[pick].title}</p>}
        </div>
      )}
      {inTest && (
        <button type="button" className="listen-hidden-clip"
          onClick={() => void play('test', [pair.clips[target]], slow, () => setHeard(true))}>
          <Ripple active={Boolean(playing)} />
          <span><Glyph name="play" size={16} />{playing || heard ? '再听一遍' : '播放题目'}</span>
        </button>
      )}
      <div className="listen-actions">
        {!inTest && <button type="button" onClick={both} className="listen-ab">
          <Glyph name="play" size={14} />连听 A / B</button>}
        <button type="button" aria-pressed={slow} onClick={() => { stop(); setSlow(s => !s) }}>
          慢放 0.75×
        </button>
        <button type="button" disabled={!playing} onClick={stop}><i aria-hidden="true" />停止</button>
      </div>
      <div className="sr-only" role="status">{playing
        ? playing.waiting ? '正在启动音频' : inTest ? '正在播放题目' : '正在播放示范'
        : inTest && heard ? '已听完，请选择' : ''}</div>
      {error && <p role="alert" className="listen-error">{error}</p>}
      {inTest && <p className="listen-help">{heard ? '刚才听到的是哪一段？' : '完整听一遍后选择答案'}</p>}
      <div className="listen-options" role="group" aria-label={inTest ? '选择听到的片段' : '试听示范'}>
        {pair.clips.map((item, i) => (
          <button type="button" key={i} aria-label={`${inTest ? '选择' : '试听'} ${letters[i]} ${item.title}`}
            aria-pressed={inTest ? undefined : current === i} disabled={inTest && !heard}
            onClick={() => inTest ? choose(i) : listen(i)}>
            <b>{letters[i]}</b> <span>{item.title}</span>
            {!inTest && <Glyph name="play" size={13} />}
          </button>
        ))}
      </div>
      {!inTest && (
        <>
          <ScoreView pair={pair} clip={clip} index={index} onStep={single} />
          <p className="listen-detail"><b>{letters[current]}</b>{clip.detail}</p>
        </>
      )}
      <div className="listen-foot">
        {challenge && answered ? (
          <button type="button" className="listen-cta" onClick={() => { stop(); challenge.onNext(pick) }}>
            {challenge.last ? '查看结果' : '下一轮'}<Glyph name="next" size={17} />
          </button>
        ) : inTest ? (
          <button type="button" className="listen-reference" onClick={() => changeView(false)}>
            <Glyph name="listen" size={17} />对照听 A / B
          </button>
        ) : (
          <button type="button" className="listen-cta" onClick={() => changeView(true, !challenge && (!heard || answered))}>
            <Glyph name="listen" size={17} />
            {answered ? '再试一题' : challenge || heard ? '回到盲听' : '盲听一题'}
          </button>
        )}
      </div>
    </div>
  )
}
