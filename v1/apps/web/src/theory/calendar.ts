/** 本地日历日期。跨月、跨年或夏令时都不用固定的 24 小时换算。 */
export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
