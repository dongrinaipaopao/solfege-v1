import { createContext, useRef, type ReactNode, type RefObject } from 'react'
import type { LookupState } from './levelIndex'

/** 只在本次网页运行中记住最近打开的一张卡。查找文字不进网址和学习备份。 */
export interface ChapterPosition {
  key: string
  path: string
  levelId: string
  collapsed: Record<string, boolean>
  finder?: LookupState
}
export const ChapterMemory = createContext<RefObject<ChapterPosition | null> | null>(null)

export function ChapterSession({ children }: { children: ReactNode }) {
  const position = useRef<ChapterPosition | null>(null)
  return <ChapterMemory.Provider value={position}>{children}</ChapterMemory.Provider>
}
