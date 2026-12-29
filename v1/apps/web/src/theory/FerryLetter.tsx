import { Link } from 'react-router-dom'
import { Glyph } from './TheoryLayout'

type Props = {
  from: 'review' | 'lesson' | 'room'
  onSkip: () => void
}

/** 一次订正只显示一封。插画、短笺、操作分开，窄屏和文字缩放时也能完整阅读。 */
export function FerryLetter({ from, onSkip }: Props) {
  const compact = from !== 'review'
  return (
    <aside className="ferry-letter" data-compact={compact} aria-labelledby="ferry-letter-title">
      <div className="letter-sheet">
        <img src="/studio/ferry-letter.webp" alt="" width="1200" height="800" />
        <div className="letter-copy">
          <p className="letter-from">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
              strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
              <rect x="2" y="5" width="20" height="14" rx="2.4" />
              <path d="m3 6 9 7 9-7M3 18l6.5-7M21 18l-6.5-7" />
            </svg>
            小汐来信
          </p>
          <h2 id="ferry-letter-title">末班渡轮</h2>
          <p className="letter-message">
            {compact ? '三和弦配乐 · 不计分' : '店长，十年后，他们终于在码头重逢了。能用刚练过的三和弦，替我选个结尾吗？'}
          </p>
          <div className="letter-actions">
            <Link className="bg-primary" to={`/theory/room/ferry?from=${from}`}>
              <Glyph name="listen" size={18} />去听两个结尾
            </Link>
            <button type="button" onClick={onSkip}>这次跳过</button>
          </div>
          {!compact && <small>选做，不计分。以后也能从琴房进入。</small>}
        </div>
      </div>
    </aside>
  )
}
