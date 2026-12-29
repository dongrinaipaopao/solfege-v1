import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Glyph } from '../theory/TheoryLayout'
import { DemoButton } from '../listen/DemoButton'
import { major, minor, usePlayer, type Take } from './usePlayer'
import './ferry.css'

const names = ['C', 'E', 'G']
const positions = ['根音', '三音', '五音']
const pages = ['盲听', '改编', '试一题']
type Mode = 'blind' | 'edit' | 'friend' | 'quiz'
type Change = { index: number; step: 1 | -1 }
function pitches(change: Change | null) {
  return major.map((p, i) => (change?.index === i ? p + change.step : p))
}
function label(change: Change | null, i: number) {
  return names[i] + (change?.index === i ? (change.step === 1 ? '♯' : '♭') : '')
}

// 仅接受站内的固定入口，查询参数不包含作答结果。
function returnPath(search: string) {
  switch (new URLSearchParams(search).get('from')) {
    case 'review': return { path: '/theory/review', label: '回错题本' }
    case 'lesson': return { path: '/theory', label: '继续选关' }
    case 'room': return { path: '/theory/room', label: '回琴房' }
  }
}

function ChordPair({ root, third, lowered, fifth }: { root: string; third: string; lowered: string; fifth: string }) {
  return (
    <p className="ferry-chords">
      <span>{root} · <em>{third}</em> · {fifth}</span>
      <span className="sr-only">变成</span>
      <Glyph name="next" size={16} />
      <span>{root} · <em>{lowered}</em> · {fifth}</span>
    </p>
  )
}

export default function Ferry() {
  const player = usePlayer()
  const back = returnPath(useLocation().search)
  const [mode, setMode] = useState<Mode>('blind')
  const [reverse, setReverse] = useState(() => Math.random() < 0.5)
  const [heard, setHeard] = useState<string[]>([])
  const [vote, setVote] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [change, setChange] = useState<Change | null>(null)
  const [answer, setAnswer] = useState('')
  const [firstAnswer, setFirstAnswer] = useState('')
  const [ending, setEnding] = useState(Boolean(back))
  const heading = useRef<HTMLHeadingElement>(null)
  const mounted = useRef(false)
  const friend = mode === 'friend'
  const listening = mode === 'blind' || friend
  const title = friend
    ? '同伴盲听'
    : listening
      ? '哪一版更像重逢？'
      : mode === 'edit'
        ? '换一个音，改写结尾'
        : '换一组音试试'
  const stage = listening ? 0 : mode === 'edit' ? 1 : 2
  const mine = pitches(change)
  const versions = reverse ? [friend ? mine : minor, major] : [major, friend ? mine : minor]
  const tracks: Take[] = versions.map((notes, i) => ({ name: i ? 'B' : 'A', notes, ending }))
  const heardBoth = heard.includes('A') && heard.includes('B')
  const finished = !!vote
  const right = answer === 'F♯'
  const takeLabel = friend ? '你的改编' : 'C 小三和弦'
  const diff = change ? names[change.index] + ' → ' + label(change, change.index) : ''
  const cue = friend
    ? '把手机交给同伴。哪一版更像一封没寄出的信？'
    : mode === 'blind'
      ? '十年后，两个人在码头重逢。船靠岸的那一刻，你想听到哪种结尾？'
      : mode === 'edit'
        ? '船开走了，信还在口袋里。店长，能替这个结局配一段音乐吗？'
        : right
          ? '对啦！根音和五音不动，三音降低半音。'
          : '换个根音，这次你会动哪个音？'

  useEffect(() => {
    if (mounted.current) {
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'nearest' })
    }
    mounted.current = true
  }, [mode])
  function move(next: Mode) {
    player.reset()
    setMode(next)
    setVote('')
    setHeard([])
    setAnswer('')
    setEnding(next === 'friend' || (next === 'blind' && Boolean(back)))
    if (next === 'blind' || next === 'friend') setReverse(Math.random() < 0.5)
    if (next === 'blind') {
      setChange(null)
      setSelected(null)
    }
  }
  function listen(queue: Take[]) {
    void player.play(queue, (name) => setHeard((old) => (old.includes(name) ? old : [...old, name])))
  }
  function adjust(step: 1 | -1) {
    if (selected === null) return
    const next = { index: selected, step }
    setChange(next)
    void player.play([{ name: '我的配乐', notes: pitches(next), ending: true }])
  }
  const original = { name: '原版', notes: major }
  const edited = { name: '我的配乐', notes: mine }
  return (
    <main className="ferry">
      <div className="ferry-wrap">
        <header>
          <Link to={back?.path ?? '/theory/room'}>
            <span aria-hidden="true">←</span> {back?.label ?? '我的琴房'}
          </Link>
          <span>{back ? '小汐来信　/　01' : '配乐委托　/　01'}</span>
        </header>
        <div className="ferry-title">
          <div>
            <p className="ferry-kicker">LAST FERRY</p>
            <h1>末班渡轮</h1>
          </div>
          <ol>
            {pages.map((text, i) => (
              <li key={text} aria-current={stage === i ? 'step' : undefined}>
                <b>0{i + 1}</b> {text}
              </li>
            ))}
          </ol>
        </div>
        <div className="ferry-desk">
          <div className="ferry-left">
            <figure>
              <canvas
                width="1440"
                height="600"
                role="img"
                aria-label="月光下，灯塔扫过海面，最后一班渡轮缓缓驶向码头。"
                ref={player.canvas}
              />
              <div className="ferry-progress">
                <div ref={player.bar} />
              </div>
              <figcaption>
                <span role="status">
                  {player.busy
                    ? '准备配乐…'
                    : player.active
                      ? '正在播放 · ' + player.active
                      : player.seconds === 12
                        ? '播放完毕'
                        : '短片试听'}
                </span>
                <time>00:{String(player.seconds).padStart(2, '0')} / 00:12</time>
                {player.active && <button onClick={player.stop}>停止</button>}
              </figcaption>
            </figure>
            {player.error && <p role="alert">{player.error}</p>}
            <aside>
              <img
                src={
                  mode === 'edit'
                    ? '/studio/xiaoxi-focus.webp'
                    : right
                      ? '/studio/xiaoxi-happy.webp'
                      : '/studio/xiaoxi-smile.webp'
                }
                alt=""
              />
              <div>
                <strong>小汐</strong>
                <p>{cue}</p>
              </div>
            </aside>
          </div>
          <section className="ferry-tools">
            <p className="ferry-kicker">{friend ? '同伴投票' : ['听听结尾', '配乐台', '和弦练习'][stage]}</p>
            <h2 tabIndex={-1} ref={heading}>
              {title}
            </h2>
            {listening ? (
              <>
                <div className="ferry-row">
                  {tracks.map((t) => (
                    <button
                      className="ferry-take"
                      key={t.name}
                      data-playing={player.active === t.name}
                      onClick={() => listen([t])}
                    >
                      <Glyph name="play" size={16} />
                      试听 {t.name}
                      {heard.includes(t.name) && <Glyph name="check" size={17} />}
                    </button>
                  ))}
                </div>
                <div className="ferry-options">
                  <button className="link" onClick={() => listen(tracks)}>
                    连听 A / B
                  </button>
                  <label>
                    <input
                      type="checkbox"
                      checked={ending}
                      onChange={() => {
                        player.stop()
                        setEnding(!ending)
                      }}
                    />
                    只听末 3 秒
                  </label>
                </div>
                {!finished ? (
                  <div className="ferry-vote">
                    <p aria-live="polite">
                      {heardBoth ? '说说理由再投票。感受没有标准答案。' : '两版都听完后再选。感受不计分。'}
                    </p>
                    <div className="ferry-row">
                      {['A', 'B', '都可以'].map((choice) => (
                        <button
                          key={choice}
                          disabled={!heardBoth}
                          onClick={() => {
                            player.stop()
                            setVote(choice)
                          }}
                        >
                          {choice === '都可以' ? choice : '选 ' + choice}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="ferry-reveal" role="status">
                    <strong>
                      {vote === '都可以' ? '两版都可以' : '你选了 ' + vote} · {reverse ? 'B' : 'A'} 是
                      {friend ? '原版' : 'C 大三和弦'}，{reverse ? 'A' : 'B'} 是{takeLabel}。
                    </strong>
                    <p>
                      {friend
                        ? '改动在最后三秒，' + diff + '。'
                        : 'C · E · G → C · E♭ · G。只把三音 E 降低半音，听感就变了。'}
                    </p>
                    {!friend && (
                      <button className="cta" onClick={() => move('edit')}>
                        动手改编 <Glyph name="next" />
                      </button>
                    )}
                  </div>
                )}
                {friend && (
                  <button className="link" onClick={() => move('edit')}>
                    返回配乐台
                  </button>
                )}
                {!friend && (!finished || player.error) && (
                  <button className="link" onClick={() => move('edit')}>
                    直接进入配乐台
                  </button>
                )}
              </>
            ) : mode === 'edit' ? (
              <>
                <p>从 C 大三和弦出发，选一个音升降半音。每次改动都从原版开始。</p>
                <div className="ferry-row pitches">
                  {names.map((n, i) => (
                    <button key={n} aria-pressed={selected === i} onClick={() => setSelected(i)}>
                      <b>{label(change, i)}</b>
                      <small>{positions[i]}</small>
                    </button>
                  ))}
                </div>
                <div className="ferry-row">
                  <button disabled={selected === null} onClick={() => adjust(-1)}>
                    ♭ 降半音
                  </button>
                  <button disabled={selected === null} onClick={() => adjust(1)}>
                    ♯ 升半音
                  </button>
                  <button
                    disabled={!change}
                    onClick={() => {
                      player.reset()
                      setChange(null)
                      setSelected(null)
                    }}
                  >
                    还原
                  </button>
                </div>
                <p className="ferry-hint" role="status">
                  {!change
                    ? '想听 C 小三和弦？试试降低三音 E。'
                    : diff +
                      (change.index === 1 && change.step === -1
                        ? ' · 现在是 C 小三和弦。'
                        : ' · 还能试试其他音，听听哪个更贴合故事。')}
                </p>
                <div className="ferry-row">
                  <button onClick={() => player.play([original])}>听原版</button>
                  <button disabled={!change} onClick={() => player.play([edited])}>
                    听改编
                  </button>
                </div>
                <button
                  className="cta"
                  disabled={!change}
                  onClick={() =>
                    player.play([
                      { ...original, ending: true },
                      { ...edited, ending: true },
                    ])
                  }
                >
                  <Glyph name="play" size={16} />
                  连听两个结尾
                </button>
                <div className="ferry-options">
                  <button className="link" disabled={!change} onClick={() => move('friend')}>
                    同伴盲听
                  </button>
                  <button className="link" disabled={!change} onClick={() => player.download(mine)}>
                    保存 WAV
                  </button>
                  <button className={back && change ? 'ferry-next' : 'link'} disabled={!change} onClick={() => move('quiz')}>
                    试一题 →
                  </button>
                </div>
                <small>离开页面前可以下载配乐，琴房不保留草稿。</small>
              </>
            ) : (
              <>
                <p>把 D 大三和弦变成 D 小三和弦，应该把哪个音降低半音？</p>
                <div className="ferry-row pitches">
                  {['D', 'F♯', 'A'].map((note) => (
                    <button key={note} aria-pressed={answer === note} onClick={() => {
                      setFirstAnswer(previous => previous || note)
                      setAnswer(note)
                    }}>
                      <b>{note}</b>
                    </button>
                  ))}
                </div>
                <div role="status" className={back && right ? 'ferry-reply' : 'ferry-hint'}>
                  {back && right ? (
                    <>
                      <strong><Glyph name="check" size={18} />{firstAnswer === 'F♯' ? '首答正确' : '提示后订正'}</strong>
                      <p>同根大三变小三，三音降半音。</p>
                      <ChordPair root="C" third="E" lowered="E♭" fifth="G" />
                      <ChordPair root="D" third="F♯" lowered="F" fifth="A" />
                    </>
                  ) : !answer
                    ? '这道题只用来练习，不改变星级。'
                    : right
                      ? 'F♯ 降低半音变成 F，得到 D · F · A。'
                      : answer === 'D'
                        ? 'D 是根音，保留它，再看看另外两个音。'
                        : 'A 是五音，保持不变。再找找三音。'}
                </div>
                {right && (
                  <DemoButton levelId="theory-chord-ear-01" title="D 大三与 D 小三" className="link" beforeOpen={player.reset}>
                    <Glyph name="listen" size={17} />听听 F♯ 变成 F
                  </DemoButton>
                )}
                {back && right && <Link className="cta" to={back.path}>完成，{back.label}<Glyph name="next" size={17} /></Link>}
                <button className={back && right ? 'link' : 'cta'} onClick={() => move('edit')}>
                  回到我的配乐
                </button>
                {!(back && right) && <Link to="/theory/theory-chord-01">
                  练习 D-01 · 三和弦的构成 <Glyph name="next" />
                </Link>}
              </>
            )}
          </section>
        </div>
        <footer>
          <span>海边琴房　·　声音工作室</span>
          {!friend && (
            <button className="link" onClick={() => move('blind')}>
              {change ? '清空改编，重新盲听' : '重新盲听'}
            </button>
          )}
        </footer>
      </div>
    </main>
  )
}
