import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * 路由切换后的焦点与滚动复位（无障碍）。
 *
 * 问题：SPA 换页时浏览器不会移动焦点，键盘/读屏用户会把焦点留在上一个页面的
 * 元素上（甚至停在已经卸载的按钮里），Tab 顺序也从半路开始。
 *
 * 做法：路径变化后把焦点移到本页 `h1`（临时加 tabIndex=-1 使其可编程聚焦），
 * 同时滚回顶部。找不到 h1 时退回 `<main>`，再退回 body。
 *
 * 只在 pathname 变化时触发：query 变化（例如 ?from=report）不应抢走焦点。
 */
export function RouteFocus() {
  const { pathname } = useLocation()

  useEffect(() => {
    // 等本页渲染完成再取标题。
    const timer = window.setTimeout(() => {
      if (document.querySelector('dialog[open]')) return
      const returning = document.querySelector<HTMLElement>('[data-route-focus="true"]')
      if (returning) {
        returning.focus({ preventScroll: true })
        returning.scrollIntoView?.({ block: 'center' })
        return
      }
      window.scrollTo(0, 0)
      const target =
        document.querySelector<HTMLElement>('main h1') ??
        document.querySelector<HTMLElement>('h1') ??
        document.querySelector<HTMLElement>('main')
      if (!target) return
      // tabindex="-1" 只允许编程聚焦，不会把标题塞进 Tab 序列，
      // 因此**必须保留**：聚焦后移除它会把焦点掉回 body。
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [pathname])

  return null
}
