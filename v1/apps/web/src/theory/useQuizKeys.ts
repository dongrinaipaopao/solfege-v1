import { useLayoutEffect } from 'react'

/** 只传显示位置。原生控件保留 Enter 激活，输入法与修饰键交给系统。 */
export function useQuizKeys(
  active: boolean,
  onOption: (position: number) => void,
  onNext?: () => void,
) {
  // 可见按钮与键盘在同一帧切换题目及可答状态。
  useLayoutEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      if (document.querySelector('dialog[open]')) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.isContentEditable || target?.closest('input, textarea, select')) return
      if (event.key === 'Enter') {
        if (!onNext || target?.closest('button:enabled, a[href], [role="button"], summary')) return
        event.preventDefault()
        onNext()
        return
      }
      const key = event.key.length === 1 ? event.key.toUpperCase() : event.code.replace(/^Key/, '')
      if (!/^[A-D]$/.test(key)) return
      event.preventDefault()
      onOption('ABCD'.indexOf(key))
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [active, onOption, onNext])
}
