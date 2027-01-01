import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LevelArt, Starlight, Treasure } from '../theory/AtlasArt'
import { CHAPTERS } from '../theory/chapters'
import { loadProgress } from '../theory/storage'
import { Glyph } from '../theory/TheoryLayout'
import { DemoButton } from './DemoButton'
import { ListenPanel } from './ListenPanel'
import { drawRounds, ROUND_COUNT, type Round } from './rounds'
import './listen.css'

function Track({ round, pick }: { round: Round; pick?: number }) {
  const { level, student, target } = round
  const done = pick !== undefined
  return (
    <li>
      <LevelArt level={level} />
      <div>
        <small>{level.knowledgePoint.slice(0, 4)}{student && '　' + student + '的课'}</small>
        <h3>{level.title}</h3>
        {done && <p data-correct={target === pick}>
          <Glyph name={target === pick ? 'check' : 'idea'} size={15} />
          {target === pick ? '听对了' : '再听听'} · {round.pair.clips[target].title}
        </p>}
      </div>
      <DemoButton levelId={level.id} title={level.title} className="listen-repeat">
        <span className="sr-only">{level.title} · </span>{done ? '重听' : '示范'}<Glyph name="play" size={12} />
      </DemoButton>
      {done && (
        <details>
          <summary><span className="sr-only">{level.title} · </span>看概念卡</summary>
          <div>
            <b>{level.concept.definition}</b>
            {level.concept.points.map((point, i) => <p key={i}>{point}</p>)}
          </div>
        </details>
      )}
    </li>
  )
}

export default function ListeningRoom() {
  const [chapter, setChapter] = useState('')
  const [rounds, setRounds] = useState(() => drawRounds(loadProgress()))
  const [started, setStarted] = useState(false)
  const [picks, setPicks] = useState<number[]>([])
  const title = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  const done = picks.length === rounds.length
  const current = rounds[picks.length]
  const count = picks.filter((pick, i) => pick === rounds[i].target).length

  useEffect(() => {
    if (first.current) { first.current = false; return }
    title.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [started, picks.length])

  function select(id: string) {
    setChapter(id)
    setRounds(drawRounds(loadProgress(), id))
    setPicks([])
    setStarted(false)
  }

  return (
    <main className="sea atlas listen-room">
      <div className="listen-wrap">
        <nav aria-label="听辨小课导航">
          <Link to="/theory/room"><Glyph name="next" size={16} />返回琴房</Link>
          {started && <button type="button" onClick={() => select(chapter)}>重新选题</button>}
        </nav>
        {!started ? (
          <>
            <header className="listen-hero">
              <img src="/studio/xiaoxi-listen.webp" alt="" width="1400" height="700" />
              <Starlight />
              <div>
                <p><Glyph name="listen" size={16} />小汐的琴房</p>
                <h1 tabIndex={-1} ref={title}>听辨小课</h1>
                <span>先听声音，再选答案。</span>
              </div>
            </header>
            <section className="listen-playlist">
              <h2><Treasure name="compass" />今天想练什么？</h2>
              <div className="listen-genres" role="group" aria-label="选择章节">
                {[{ id: '', name: '推荐' }, ...CHAPTERS].map(({ id, name }) =>
                  <button key={id} type="button" aria-pressed={chapter === id} onClick={() => select(id)}>{name}</button>)}
              </div>
              <p className="listen-sub">{chapter ? '本章随机选三关，点示范可以先对照听。' : '优先选今天待交付的课和错题，不足三关随机补齐。'}</p>
              <ol>{rounds.map(round => <Track key={round.level.id} round={round} />)}</ol>
              <button className="listen-cta" type="button" onClick={() => setStarted(true)}>
                <Glyph name="play" size={16} />开始听辨 · {ROUND_COUNT} 轮
              </button>
            </section>
          </>
        ) : done ? (
          <section className="listen-playlist listen-summary">
            <Treasure name={count === rounds.length ? 'prize' : 'sail'} />
            <h1 tabIndex={-1} ref={title}>本组听对 {count} / {rounds.length}</h1>
            <p className="listen-sub">{count === rounds.length ? '三段都听出来了，换一章试试。' : '选一段重听，看看刚才差在哪里。'}</p>
            <ol>{rounds.map((round, i) => <Track key={round.level.id} round={round} pick={picks[i]} />)}</ol>
            <button className="listen-cta" type="button" onClick={() => select(chapter)}>再来一组</button>
          </section>
        ) : (
          <section className="listen-round">
            <div className="listen-meter">
              <p>听辨小课　{picks.length + 1} / {rounds.length}</p>
              <div aria-hidden="true">{rounds.map((round, i) =>
                <i key={round.level.id} data-state={i === picks.length ? 'active' : i < picks.length ? 'done' : ''} />)}</div>
            </div>
            <h1 tabIndex={-1} ref={title}><LevelArt level={current.level} />{current.level.title}</h1>
            <ListenPanel key={current.level.id} pair={current.pair} challenge={{
              target: current.target, last: picks.length === rounds.length - 1, onNext: pick => setPicks([...picks, pick]),
            }} />
          </section>
        )}
        {(!started || done) && (
          <>
            <Link to="/theory/room/keys" state={{ from: 'listen' }} className="listen-to-keys">
              <Glyph name="idea" size={17} />琴键小课 <span>试着补齐大、小三和弦</span><Glyph name="next" size={16} />
            </Link>
            <Link to="/theory/room/rehearsal" state={{ from: 'listen' }} className="listen-to-keys">
              <Glyph name="listen" size={17} />节奏听写 <span>跟小满听鼓点、补节奏</span><Glyph name="next" size={16} />
            </Link>
          </>
        )}
        <p className="listen-note">不录音 · 不计入成绩或琴房交付</p>
      </div>
    </main>
  )
}
