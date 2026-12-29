import { useEffect, useReducer } from 'react'
import { dayKey } from './calendar'
import { CUSTOM_LEVELS_KEY } from './customLevels'
import { THEORY_STORAGE_KEY } from './storage'

/** 学习页跨日或别的标签页改动进度时更新；不会重新安排练习中的题。 */
export function useStudyRefresh() {
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const today = dayKey(new Date())
  useEffect(() => {
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    function onFocus() {
      if (dayKey(new Date()) !== today) refresh()
    }
    function onStorage(event: StorageEvent) {
      if (event.key === THEORY_STORAGE_KEY || event.key === CUSTOM_LEVELS_KEY || event.key === null) refresh()
    }
    const timer = window.setTimeout(refresh, midnight.getTime() - now.getTime() + 50)
    window.addEventListener('focus', onFocus)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [today])
  return refresh
}
