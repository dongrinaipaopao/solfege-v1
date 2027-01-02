import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Glyph } from './TheoryLayout'
import { Mark, Prop } from './StudioArt'
import { StudioScene } from './StudioScene'
import {
  displayedFacilities, JOURNAL, journalCount, orderBest, orderReady, ownedFacilities, REPUTATION_TIERS,
  roomIndex, SPECIAL_LESSONS, studioOf, tierIndex, type SwapOffer,
} from './studio'
import type { TheoryProgress } from './room'

export type StudioLine = {
  expression: 'smile' | 'focus' | 'happy' | 'puzzled' | 'surprise'
  text: string
}

const ASIDES: StudioLine[] = [
  { expression: 'smile', text: '今天的风刚好能吹动谱子。我用一枚贝壳压住了页角。' },
  { expression: 'puzzled', text: '奇怪，每回我练到最难的地方，休止符就睡着了。' },
  { expression: 'surprise', text: '店长，快看！点「布置琴房」，现在就能去音乐厅看月亮！' },
  { expression: 'happy', text: '学员的信我都收好啦。哪天想读了，随时来找我。' },
  { expression: 'focus', text: '打开窗边合奏，试着用最右边的高音，接住旋律的最后一拍。' },
]

const CAT_LINES = [
  '嘘，休止符在做梦呢。你看，它的爪子还在打拍子。',
  '休止符刚刚翻了个身，又把尾巴搭在了琴谱上。',
  '它只肯听慢板。上次我们一加速，休止符就走了。',
]

function greeting(progress: TheoryProgress): StudioLine {
  const studio = studioOf(progress)
  const waiting = studio.orders.filter(order => !order.delivered)
  const ready = waiting.find(order => orderReady(progress, order))
  const planned = waiting.find(order => order.id === studio.special?.orderId)
  if (!waiting.length) return { expression: 'happy', text: '今天的课都上完啦！收好琴谱，来一场窗边合奏吧。' }
  if (ready) return { expression: 'happy', text: ready.student + '已经准备好啦。交付这堂课，我来记账！' }
  const retry = waiting.find(order => orderBest(progress, order) !== null)
  if (retry) return { expression: 'puzzled', text: retry.student + '卡在哪儿了？一起找找看。整关练到 80% 就能交付。' }
  if (planned && studio.special) return {
    expression: 'focus', text: '我把' + planned.student + '的' + SPECIAL_LESSONS[studio.special.mode].name + '写进课表啦。一起去备课吧！',
  }
  if (studio.special) return { expression: 'smile', text: '特别课顺利结束！还有 ' + waiting.length + ' 位学员在等你。' }
  return { expression: 'smile', text: '店长，今天有 ' + waiting.length + ' 位学员在等你。特别课想留给谁呢？' }
}

export type StudioPanel = 'decor' | 'panorama' | 'concert' | 'journal' | 'letters' | 'guide' | 'ledger'
  | { lesson: string } | { preview: string } | { letter: string } | { teach: string } | { swap: SwapOffer }

export function StudioStage({ progress, score, message, celebrate, onOpen }: {
  progress: TheoryProgress
  score: number
  message?: StudioLine
  celebrate: number
  onOpen: (panel: StudioPanel) => void
}) {
  const [chat, setChat] = useState(0)
  const [cat, setCat] = useState(0)
  const [purring, setPurring] = useState(false)
  const studio = studioOf(progress)
  const tier = tierIndex(score)
  const room = roomIndex(studio, tier)
  const next = REPUTATION_TIERS[tier + 1]
  const owned = ownedFacilities(progress)
  const visible = displayedFacilities(progress)
  const letters = Object.values(studio.album ?? {}).reduce((sum, n) => sum + n, 0)
  const pages = journalCount(studio.delivered)
  const line: StudioLine = purring ? { expression: 'happy', text: CAT_LINES[(cat - 1) % CAT_LINES.length] }
    : chat ? ASIDES[chat - 1] : message ?? greeting(progress)
  const piano = visible.includes('piano')
  return (
    <section className="room-stage" aria-label="琴房实景">
      <div className="room-window">
        <StudioScene tier={room} facilities={visible} members={progress.members}
          delivered={studio.delivered} waiting={studio.orders.filter(o => !o.delivered).length} />
        <div className="stage-shade" />
        <button className="stage-rank" type="button" aria-haspopup="dialog" onClick={() => onOpen('decor')}>
          <span className="stage-medal" aria-hidden="true">{['I', 'II', 'III', 'IV', 'V'][tier]}</span>
          <span>
            <b>{REPUTATION_TIERS[tier].name} <Glyph name="next" size={14} /></b>
            <span className="stage-reputation">口碑 {score}{next ? ' / ' + next.min : ' · 满级'}</span>
            <span className="stage-meter" aria-hidden="true">
              <span style={{ width: (next ? 100 * score / next.min : 100) + '%' }} />
            </span>
          </span>
        </button>
        <button type="button" className="room-circle stage-expand" onClick={() => onOpen('panorama')}
          aria-label="欣赏全景" title="欣赏全景" aria-haspopup="dialog"><Mark name="focus" /></button>
        <button className="stage-cat" type="button" aria-label="摸摸小猫休止符" title="摸摸休止符"
          onClick={() => { setPurring(true); setCat(c => c + 1) }}>
          <span aria-hidden="true"><sup /></span>
          {!!cat && <i key={cat}><Mark name="heart" size={22} /></i>}
        </button>
        <button type="button" className={'stage-point' + (piano ? ' on-piano' : '')}
          aria-haspopup="dialog" onClick={() => onOpen(piano ? 'concert' : { preview: 'piano' })}>
          <Mark name={piano ? 'music' : 'plus'} size={18} />
          {piano ? '弹奏' : owned.includes('piano') ? '摆放钢琴' : '试放钢琴'}
        </button>
        <button type="button" className="room-banner" data-expression={line.expression}
          onClick={() => { setPurring(false); setChat(c => (c + 1) % (ASIDES.length + 1)) }}>
          <span className="sr-only">和小汐聊天</span>
          <span className="xiaoxi-portrait" aria-hidden="true">
            <img src="/studio/xiaoxi-smile.webp" alt="" width="600" height="600" draggable={false} />
            {line.expression !== 'smile' && <span className="xiaoxi-face" />}
          </span>
          <span className="stage-speech">
            <span className="desk-name">小汐 <small>琴房店助</small></span>
            <span className="stage-line" aria-live="polite">{line.text} <i aria-hidden="true" /></span>
          </span>
        </button>
        {!!celebrate && <div className="room-confetti" key={celebrate} aria-hidden="true">
          {Array.from({ length: 22 }, (_, i) => <i key={i} style={{
            left: (3 + i * 29 % 93) + '%', animationDelay: (i % 8) * 0.08 + 's',
          }} />)}
        </div>}
      </div>
      <div className="room-dock">
        <button type="button" onClick={() => onOpen('decor')} aria-haspopup="dialog">
          <Prop name="lounge" /><span>布置琴房</span>
        </button>
        <button type="button" onClick={() => onOpen('concert')} aria-haspopup="dialog">
          <Prop name="piano" /><span>窗边合奏</span>
        </button>
        <button type="button" onClick={() => onOpen('letters')} aria-haspopup="dialog">
          <Prop name="mail" /><span>学员来信{letters > 0 && <small>{letters} 封</small>}</span>
        </button>
        <button type="button" onClick={() => onOpen('journal')} aria-label={'琴房手记 ' + pages + '/' + JOURNAL.length}
          aria-haspopup="dialog">
          <Prop name="journal" /><span>琴房手记<small>{pages}/{JOURNAL.length}</small></span>
        </button>
      </div>
      <div className="studio-music">
        <Link to="/theory/room/ferry" className="score-letter">
          <Mark name="music" size={21} />
          <span>配乐委托<b>末班渡轮</b></span>
          <Glyph name="next" size={17} />
        </Link>
        <Link to="/theory/room/listen" className="score-letter listen-letter">
          <Glyph name="listen" size={21} />
          <span>三轮盲听<b>听辨小课</b></span>
          <Glyph name="next" size={17} />
        </Link>
        <Link to="/theory/room/keys" className="score-letter keys-letter">
          <Mark name="piano" size={21} />
          <span>补一个音<b>琴键小课</b></span>
          <Glyph name="next" size={17} />
        </Link>
        <Link to="/theory/room/rehearsal" className="score-letter rehearsal-letter">
          <Mark name="drum" size={22} />
          <span>听鼓接力<b>节奏排练</b></span>
          <Glyph name="next" size={17} />
        </Link>
      </div>
    </section>
  )
}
