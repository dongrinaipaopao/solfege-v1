import { Link } from 'react-router-dom'
import { Treasure } from '../theory/AtlasArt'
import { Glyph } from '../theory/TheoryLayout'

export function PracticePage() {
  return (
    <main className="sea atlas ear-page">
      <header className="ear-heading">
        <Treasure name="pearl" />
        <h1>视唱练耳</h1>
        <p>跟唱和测音需麦克风，节奏练习直接点按</p>
        <a href="/pelagia.html"><Glyph name="play" size={13} />浮光演奏</a>
        <Link to="/"><Glyph name="home" size={17} />返回乐理</Link>
      </header>
      <iframe
        src="/legacy/index.html"
        title="视唱练耳 AI 陪练"
        onLoad={event => {
          if (window.location.hash === '#rhythm') {
            event.currentTarget.contentDocument?.getElementById('tabRhythm')?.click()
          }
        }}
        className="practice-frame"
        allow="microphone; autoplay"
      />
    </main>
  )
}
