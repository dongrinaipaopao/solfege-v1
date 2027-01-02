import { DemoButton } from '../listen/DemoButton'
import { Link } from 'react-router-dom'
import { LevelArt } from './AtlasArt'
import type { MockResult } from './mock'
import { MockNotation } from './MockParts'
import { mockChapters, type StudyItem } from './mockStudy'
import { Glyph } from './TheoryLayout'

interface Filter {
  chapters: ReturnType<typeof mockChapters>
  selected?: string
  select: (chapter?: string) => void
}

export function ChapterScores({ chapters, selected, select }: Filter) {
  return (
    <>
      <div className="exam-board-head">
        <h2 id="chapter-scores">分章答对数</h2>
        <button type="button" aria-pressed={!selected} onClick={() => select()}>全部章节</button>
      </div>
      <div className="exam-chapters" role="group" aria-labelledby="chapter-scores">
        {chapters.map(({ id, name, correct, total }) => {
          const active = selected === id
          return (
            <button key={id} type="button" aria-pressed={active} data-chapter={id}
              onClick={() => select(active ? undefined : id)}>
              <span className="exam-chapter-name">{name}</span>
              <span className="exam-chapter-score">
                <svg viewBox="0 0 50 50" aria-hidden="true">
                  <circle cx="25" cy="25" r="22" />
                  <circle cx="25" cy="25" r="22" pathLength="100" strokeDasharray={`${100 * correct / total} 100`} />
                </svg>
                <b>{correct}<small>/{total}</small></b>
              </span>
              <span className="sr-only">题答对</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

export function MockCorrections({ mistakes, chapter }: { mistakes: StudyItem[]; chapter?: string }) {
  return (
    <section aria-labelledby="mock-wrong-title">
      <h2 id="mock-wrong-title" className="text-heading font-semibold">错题清单</h2>
      {mistakes.length === 0 ? (
        <p className="mt-2 rounded-card border border-blue/40 bg-primary/10 p-4 text-body text-blue">
          {chapter ? `${chapter}这一章全部答对了。` : '全部答对了！可以直接再考一次，看看能不能稳住。'}
        </p>
      ) : (
        <>
          <p className="mt-1 text-caption text-muted">{chapter ?? '本卷'}共 {mistakes.length} 道错题。先试着想一想，再展开看解析。</p>
          <ol className="mt-3 grid gap-3 md:grid-cols-2">
            {mistakes.map(({ level, question, mark }) => (
              <li key={`${level.id}:${question.id}`} className="correction exam-miss">
                <p className="mistake-topic">
                  <LevelArt level={level} />
                  {level.title}
                  {mark && <span>原卷第 {mark.no} 题</span>}
                </p>
                <h3>{question.prompt}</h3>
                {question.image ? <MockNotation image={question.image} /> : null}
                <details>
                  <summary><span>查看解析</span><span>收起解析</span><Glyph name="up" size={15} /></summary>
                  <p className="text-body text-blue">正确答案：{question.options[question.answer]}</p>
                  {mark && <p className="mt-1 text-body">你的答案：{question.options[mark.choice]}</p>}
                  <p className="mt-1 text-body leading-relaxed text-muted">{question.explanation}</p>
                  <DemoButton className="exam-hear" levelId={level.id} title={level.title}>
                    <Glyph name="listen" size={17} />听知识点示范
                  </DemoButton>
                </details>
                <Link to={`/theory/${level.id}`} className="inline-flex min-h-11 items-center text-body text-blue hover:underline">
                  去练这个知识点
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}

export function TopicScores({ topics }: Pick<MockResult, 'topics'>) {
  return (
    <section aria-labelledby="mock-topics-title">
      <h2 id="mock-topics-title" className="text-heading font-semibold">各知识点答对题数</h2>
      <p className="mt-1 text-caption text-muted">标有「待复习」的知识点有错题。</p>
      <dl className="mt-3 grid gap-x-6 sm:grid-cols-2">
        {topics.map(topic => {
          const missed = topic.correct < topic.total
          return (
            <div key={topic.knowledgePoint} className="flex items-center justify-between gap-3 border-b border-line py-2 text-body">
              <dt className={missed ? 'text-ink' : 'text-muted'}>{topic.knowledgePoint}</dt>
              <dd className={`shrink-0 font-semibold ${missed ? 'text-blue' : 'text-muted'}`}>
                {missed && <span className="topic-revisit">待复习</span>}{topic.correct}/{topic.total}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}
