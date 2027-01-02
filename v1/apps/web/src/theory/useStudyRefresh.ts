import { useEffect, useReducer } from 'react'
import { dayKey, onDayChange } from './calendar'
import { CUSTOM_LEVELS_KEY } from './customLevels'
import { MOCK_RESULT_KEY } from './mock'
import { THEORY_STORAGE_KEY } from './storage'

/** 学习页跨日或别的标签页改动进度时更新；不会重新安排练习中的题。 */
export function useStudyRefresh() {
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const today = dayKey(new Date())
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === THEORY_STORAGE_KEY || event.key === CUSTOM_LEVELS_KEY ||
          event.key === MOCK_RESULT_KEY || event.key === null) refresh()
    }
    const cancelDayChange = onDayChange(today, refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      cancelDayChange()
      window.removeEventListener('storage', onStorage)
    }
  }, [today])
  return refresh
}
