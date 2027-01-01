/**
 * 模考页共用的小件：按钮样式与谱例缩略图。
 * 三处视图（介绍、答题、成绩）共用同一套深色主题与 44px 触控尺寸。
 */

import { Notation, ReadOnlyNotation, type useNotation } from './Notation'

export const mockPrimary =
  'inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-4 text-body font-semibold text-white disabled:opacity-40'

export const mockSecondary =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-line px-4 text-body text-muted hover:text-ink disabled:opacity-40'

export const mockGhost =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-line px-3 text-caption text-muted hover:text-ink'

export function MockNotation({ image, load }: { image: string; load?: ReturnType<typeof useNotation> }) {
  const className = 'mx-auto block h-auto max-h-[200px] max-w-full'
  return (
    <div className="mt-3 overflow-hidden rounded-control border border-line bg-white p-2">
      {load ? <Notation load={load} className={className} /> : <ReadOnlyNotation image={image} className={className} />}
    </div>
  )
}
