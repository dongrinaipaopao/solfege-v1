import type { Profile } from '@solfege/core/practice'
import { Stars as StarRow } from './Stars'
import { CATALOG_CHAPTERS } from '../data/catalog'
import { Starlight, Treasure } from '../theory/AtlasArt'
import type {
  ChallengeChapterView,
  ChallengeLevelView,
  ChallengeProgressView,
  MapNotice,
} from './types'

const scenery = ['notation', 'interval', 'chord', 'rhythm', 'mode']

export interface ChallengeMapProps {
  profile: Profile
  progress: ChallengeProgressView
  /** False when the real practice module has not been wired in yet. */
  canStart: boolean
  notice?: MapNotice | null
  focusLevelId?: string | null
  onSelectLevel: (levelId: string) => void
}

function actionLabel(view: ChallengeLevelView, canStart: boolean): string {
  if (!view.unlocked) return '未解锁'
  if (!canStart) return '待接入'
  return view.stars > 0 ? '重练' : '开始'
}

function LevelCard({
  view,
  canStart,
  focused,
  onSelect,
}: {
  view: ChallengeLevelView
  canStart: boolean
  focused: boolean
  onSelect: (levelId: string) => void
}) {
  const { level, stars, unlocked } = view
  const playable = unlocked && canStart
  const hint = !unlocked
    ? view.requiredLevel ? `需第 ${view.requiredLevel.index} 关 ${view.requiredStars} 星` : '需完成前置关卡'
    : !canStart ? '练习模块尚未接入' : stars > 0 ? `最高 ${stars} 星` : ''
  const label = `第 ${level.index} 关 ${level.title}`
  const action = actionLabel(view, canStart)
  const stateLabel = !unlocked
    ? '未解锁'
    : !canStart
      ? '练习待接入'
      : stars > 0
        ? `最高 ${stars} 星，可重练`
        : '已解锁，可开始'

  const base =
    'relative flex min-h-[136px] flex-col items-start justify-between gap-2 rounded-card border p-3 text-left transition-colors sm:p-4'
  const tone = !unlocked
    ? 'cursor-not-allowed border-line bg-card opacity-60'
    : playable
      ? 'border-line bg-card hover:border-blue hover:bg-card-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue'
      : 'cursor-not-allowed border-line bg-card opacity-70'
  const focusRing = focused ? 'ring-2 ring-blue' : ''

  return (
    <button
      type="button"
      data-level-id={level.id}
      data-locked={unlocked ? undefined : 'true'}
      data-focused={focused ? 'true' : undefined}
      aria-label={[label, action, hint].filter(Boolean).join(' ')}
      title={`${label}，${stateLabel}`}
      aria-current={focused ? 'step' : undefined}
      disabled={!playable}
      onClick={() => onSelect(level.id)}
      className={`${base} ${tone} ${focusRing}`}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <span className="text-caption text-muted">第 {level.index} 关{' '}</span>
        {unlocked ? <StarRow value={stars} /> : <LockIcon />}
      </span>

      <span className="text-body font-semibold leading-snug text-ink">{level.title}</span>

      <span className="flex w-full items-center justify-between gap-2">
        <span className={unlocked ? 'text-caption text-blue' : 'text-caption text-muted'}>
          {action}
        </span>
        <span className="text-caption text-muted">{hint}</span>
      </span>
    </button>
  )
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" className="text-muted" aria-hidden="true">
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

function ChapterSection({
  chapter,
  canStart,
  focusLevelId,
  onSelectLevel,
}: {
  chapter: ChallengeChapterView
  canStart: boolean
  focusLevelId?: string | null
  onSelectLevel: (levelId: string) => void
}) {
  const headingId = `chapter-${chapter.chapter}`
  const title = CATALOG_CHAPTERS.find(item => item.chapter === chapter.chapter)?.title
  return (
    <section aria-labelledby={headingId} data-chapter={scenery[chapter.chapter - 1] ?? 'custom'} className="sing-chapter">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id={headingId} className="text-heading font-semibold text-ink">
          第 {chapter.chapter} 章{title && <span>{title}</span>}
        </h2>
        <span className="text-caption text-muted">
          {chapter.levels.length} 关 · {chapter.starsEarned}/{chapter.starsTotal} 星
        </span>
      </div>
      <div className="sing-levels grid grid-cols-2 gap-3 md:grid-cols-4">
        {chapter.levels.map(view => (
          <LevelCard
            key={view.level.id}
            view={view}
            canStart={canStart}
            focused={focusLevelId === view.level.id}
            onSelect={onSelectLevel}
          />
        ))}
      </div>
    </section>
  )
}

/**
 * Presentational map: 20 levels grouped by chapter, with lock, best stars and
 * replay labels. It assumes the caller has already read real provider data.
 */
export function ChallengeMap({
  profile,
  progress,
  canStart,
  notice,
  focusLevelId,
  onSelectLevel,
}: ChallengeMapProps) {
  return (
    <section className="sing-map" aria-labelledby="challenge-heading">
      <header className="postcard sing-cover">
        <Starlight />
        <div>
          <p className="postcard-kicker"><Treasure name="compass" />视唱练耳</p>
          <h1 id="challenge-heading" className="mt-1 text-display font-bold text-ink">
            关卡地图
          </h1>
          <p className="mt-2 text-body text-muted">
            已解锁 {progress.unlockedCount}/{progress.totalLevels} · 最高星 {progress.starsEarned}/
            {progress.starsTotal}
          </p>
        </div>
        <div className="sing-learner">
          <p className="text-body font-semibold text-ink">{profile.name}</p>
          <p className="text-caption text-muted">{profile.role === 'teacher' ? '教师' : '学生'}</p>
        </div>
      </header>

      {!canStart ? (
        <p
          role="status"
          className="mt-4 rounded-control border border-line bg-card-raised p-3 text-body text-muted"
        >
          练习模块尚未接入，关卡可以查看，但暂时无法开始录唱。
        </p>
      ) : null}

      {notice ? (
        <p
          role="alert"
          className="mt-4 rounded-control border border-[#f8514966] bg-[#f851491a] p-3 text-body text-[#f85149]"
        >
          {notice.message}
        </p>
      ) : null}

      {progress.chapters.length === 0 ? (
        <p className="mt-6 rounded-card border border-dashed border-line bg-card p-5 text-center text-body text-muted">
          暂无关卡数据。
        </p>
      ) : (
        progress.chapters.map(chapter => (
          <ChapterSection
            key={chapter.chapter}
            chapter={chapter}
            canStart={canStart}
            focusLevelId={focusLevelId}
            onSelectLevel={onSelectLevel}
          />
        ))
      )}
    </section>
  )
}
