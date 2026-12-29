/** 独立试玩构建会将这里换成已经内嵌的谱例，联网版与 PWA 使用同一个相对路径。 */
export async function readFigure(name: string, signal: AbortSignal) {
  const response = await fetch('/theory/' + name, { signal })
  if (!response.ok) throw new Error('无法读取谱例')
  return response.text()
}
