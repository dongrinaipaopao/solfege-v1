/** 本地日历日期。跨月、跨年或夏令时都不用固定的 24 小时换算。 */
export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * 定时器计的是经过的时间，本地日期还可能受校时、休眠和时区变化影响。
 * 每次唤醒都重新核对。若还没到午夜，必须继续等，不能丢掉这一天的换日通知。
 * 每次订阅只通知一次，页面按更新后的日期重新订阅。
 */
export function onDayChange(today: string, changed: (now: Date) => void) {
  let timer: number | undefined
  function stop() {
    window.clearTimeout(timer)
    window.removeEventListener('focus', check)
    window.removeEventListener('pageshow', check)
    document.removeEventListener('visibilitychange', check)
  }
  function check() {
    const now = new Date()
    if (dayKey(now) !== today) {
      stop()
      changed(now)
      return
    }
    window.clearTimeout(timer)
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const wait = midnight.getTime() - now.getTime() + 50
    // 长时间打开时也定期对时，避免一直按已经失效的时区等到旧的午夜。
    timer = window.setTimeout(check, Math.min(wait, 60 * 60_000))
  }
  window.addEventListener('focus', check)
  window.addEventListener('pageshow', check)
  document.addEventListener('visibilitychange', check)
  check()
  return stop
}
