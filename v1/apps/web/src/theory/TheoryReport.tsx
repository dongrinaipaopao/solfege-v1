import { MasteryGrid } from "./MasteryGrid"
import { useStudyRefresh } from './useStudyRefresh'
import { Link } from 'react-router-dom'
import { Icon } from '@solfege/ui'
import { PracticeWeek } from './PracticeWeek'
import { MasteryForecast } from './MasteryForecast'
import { OfflinePack } from './OfflinePack'
import { TheoryBackup } from './TheoryBackup'
import { LevelArt, Starlight, Treasure } from './AtlasArt'
import { Glyph } from './TheoryLayout'
import { groupByChapter } from './chapters'
import { pickDaily } from './daily'
import { pendingLevel } from './levelDraft'
import { allLevels } from './levels'
import { mockEntry, MOCK_TOTAL } from './mock'
import { hasMastered, MASTERED_PERCENT, reviewPlan } from './review'
import { buildReport } from './report'
import { readProgressSource, openStudio } from './storage'

const EMPTY_PREVIEW = [
  ['levels', '答题数', '累计完成的练习题量'],
  ['target', '正确率', '包括订正和隔天回顾的累计正确率'],
  ['chart', '最弱知识点', '已练习的关卡中，正确率最低的一关'],
  ['idea', '下一步建议', '优先复习薄弱点，再练新知识'],
] as const

function Stars({ value }: { value: number }) {
  return (
    <span className="best" aria-label={`${value} 星`}>
      {'★'.repeat(value)}
      <span className="text-line">{'☆'.repeat(Math.max(0, 3 - value))}</span>
    </span>
  )
}

export function TheoryReportPage({ sample = false }: { sample?: boolean }) {
  const refresh = useStudyRefresh()
  const { progress, issue } = readProgressSource()
  const levels = allLevels()
  const { mistakes, due } = reviewPlan(progress, new Date(), levels)
  const report = buildReport(progress, levels)
  const groups = groupByChapter(levels)
  const byId = new Map(report.levels.map(item => [item.level.id, item]))
  const mock = mockEntry()
  const pending = pendingLevel(progress)
  const daily = pending ?? pickDaily(levels, progress, report)
  const { weakest, suggestion } = report

  return (
    <main className="report-page mx-auto max-w-[1120px] px-4 py-6">
      <header className="postcard report-cover">
        <Starlight />
        <p className="postcard-kicker"><Treasure name="compass" />学习报告</p>
        <h1>练得怎么样</h1>
        <div className="report-shortcuts">
          <Link to="/theory">返回知识点<Glyph name="next" size={17} /></Link>
          {!sample && <Link to="#learning-backup-title"><Glyph name="upload" size={16} />备份与恢复</Link>}
          {!sample && <OfflinePack shortcut />}
        </div>
      </header>
      {issue ? (
        <p role="alert" className="progress-notice">
          {issue === 'blocked' ? '无法读取学习进度，请检查浏览器存储权限。' : '本机进度无法完整读取。请先在下方保留原始副本。'}
        </p>
      ) : report.answered === 0 ? (
        <div className="report-empty">
          <section className="stationery report-welcome">
            <Treasure name="sail" />
            <h2>还没有练习记录。</h2>
            <p>今日一练是「{daily.title}」</p>
            <Link to={`/theory/${encodeURIComponent(daily.id)}`} className="start-daily" onClick={() => openStudio(levels)}>
              <Glyph name="play" size={15} />{pending ? '继续上次练习' : '去练今日一练'}
            </Link>
          </section>
          <section className="report-preview">
            <h2>完成一关后可以看到</h2>
            <ul>
              {EMPTY_PREVIEW.map(([icon, label, detail]) => (
                <li key={label}>
                  <Glyph name={icon} />
                  <div><strong>{label}</strong><p>{detail}</p></div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <>
          <div className="report-overview">
            <div className="report-total stationery">
              <dl>
                <div><dt>答题</dt><dd>{report.answered}</dd></div>
                <div><dt>正确率</dt><dd>{report.accuracy}%</dd></div>
                <div><dt>练习天数</dt><dd>{report.days}</dd></div>
              </dl>
              {weakest && (!hasMastered(weakest.mastery)
                ? <p>最弱知识点：{weakest.level.title} · 掌握度 {weakest.mastery.percent}%</p>
                : <p>练过的知识点均已达到 {MASTERED_PERCENT}% 掌握线</p>)}
              {(mistakes.length > 0 || due.length > 0) && (
                <Link className="report-recall" to="/theory/review">
                  <Glyph name="book" size={17} />
                  {due.length > 0 && <span>隔天回顾 {due.length} 题</span>}
                  {mistakes.length > 0 && <span>待订正 {mistakes.length} 题</span>}
                  <Glyph name="next" size={16} />
                </Link>
              )}
            </div>
            {pending ? (
              <Link className="report-next" to={`/theory/${encodeURIComponent(pending.id)}`} onClick={() => openStudio(levels)}>
                <span><LevelArt level={pending} />继续上次练习</span>
                <strong>{pending.title}<Icon name="arrow" size={20} /></strong>
                <p>本页有未完成的作答，接着上次的位置练。</p>
              </Link>
            ) : suggestion ? (
              <Link className="report-next" to={`/theory/${encodeURIComponent(suggestion.level.id)}`} onClick={() => openStudio(levels)}>
                <span><LevelArt level={suggestion.level} />下一步练</span>
                <strong>{suggestion.level.title}<Icon name="arrow" size={20} /></strong>
                <p>{suggestion.mastery.answered > 0
                  ? `掌握度 ${suggestion.mastery.percent}% · 累计答对 ${suggestion.mastery.correct}/${suggestion.mastery.answered} 题`
                  : '还没练过，先试试这一关。'}</p>
              </Link>
            ) : report.needsScores ? (
              <Link className="report-next" to="/theory/import">
                <span><Glyph name="book" size={17} />可练的关卡都已掌握</span>
                <strong>去修订谱例<Icon name="arrow" size={20} /></strong>
                <p>还有自编题需要补上谱例，原记录已保留。</p>
              </Link>
            ) : (
              <Link className="report-next" to="/theory/mock">
                <span><Glyph name="star" size={17} />所有知识点都已掌握</span>
                <strong>试试模拟卷<Icon name="arrow" size={20} /></strong>
                <p>综合练习各章节，保持答题手感。</p>
              </Link>
            )}
          </div>
          <div className="report-detail">
            <PracticeWeek progress={progress} />
            <div className="report-mastery">
              <div className="report-mastery-head">
                <h2>各知识点掌握度</h2>
                {weakest && <MasteryForecast initial={weakest} lessons={report.levels} />}
              </div>
              <p className="text-caption text-muted">章节进度按掌握度达到 {MASTERED_PERCENT}% 的知识点计算。展开章节可重练。</p>
              <MasteryGrid lessons={report.levels} />
              {groups.map(({ chapter, levels }) => {
                const items = levels.map(level => byId.get(level.id)!)
                const mastered = items.filter(item => hasMastered(item.mastery)).length
                const practised = items.some(item => item.mastery.answered > 0)
                return (
                  <section key={chapter.id} className="report-chapter" data-chapter={chapter.id}>
                    <details open={practised}>
                      <summary>
                        <h3><span>{chapter.prefix}</span>{chapter.name}</h3>
                        <span className="report-segments" aria-hidden="true">
                          {items.map(({ level, mastery }) => (
                            <span key={level.id} className={hasMastered(mastery) ? 'bg-blue' : 'bg-line'} />
                          ))}
                        </span>
                        <span>已掌握 {mastered}/{levels.length}</span>
                        <Glyph name="up" size={16} />
                      </summary>
                      <div className="report-levels">
                        {items.map(({ level, mastery, bestStars }) => (
                          <Link key={level.id} to={`/theory/${encodeURIComponent(level.id)}`}>
                            <LevelArt level={level} />
                            <strong>{level.title}</strong>
                            <span>{mastery.answered ? `${mastery.percent}%` : '未练'}</span>
                            {mastery.answered > 0 && (
                              <>
                                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                                  <div className="h-full rounded-full bg-blue" style={{ width: `${mastery.percent}%` }} />
                                </div>
                                <p>已答 {mastery.answered} 题 · 最佳 {bestStars ? <Stars value={bestStars} /> : '未获得'}</p>
                              </>
                            )}
                          </Link>
                        ))}
                      </div>
                    </details>
                  </section>
                )
              })}
            </div>
            <section className="report-recent">
              <h2><Treasure name="book" />最近练习</h2>
              {report.recent.length === 0 && <p className="text-body text-muted">还没有记录。</p>}
              <ul>
                {report.recent.map((item, index) => (
                  <li key={`${item.levelId}-${item.at}-${index}`}>
                    <div>
                      <strong>{item.levelTitle}</strong>
                      <p>{new Date(item.at).toLocaleDateString('zh-CN')}</p>
                    </div>
                    <div>
                      {item.correct} / {item.total} · {item.kind === 'review' ? '单题复习' : <Stars value={item.stars} />}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
      <Link to="/theory/mock" className="report-mock">
        <Treasure name="prize" />
        <span>模拟考</span>
        <strong>{mock.summary || `还没考过 · 做一套 ${MOCK_TOTAL} 题`}</strong>
        <span>{mock.action} <Icon name="arrow" size={16} /></span>
      </Link>
      {!sample && <TheoryBackup onChange={refresh} />}
    </main>
  )
}
