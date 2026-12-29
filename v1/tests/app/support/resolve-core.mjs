import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const corePractice = new URL(
  '../.build/packages/core/src/practice.js',
  import.meta.url,
).href

export const uiIcon = new URL('../.build/packages/ui/src/Icon.js', import.meta.url).href

export function extensionCandidate(specifier, parentURL) {
  if (
    !parentURL ||
    !(specifier.startsWith('./') || specifier.startsWith('../')) ||
    /\.[cm]?[jt]sx?$/.test(specifier)
  ) {
    return null
  }
  // tsc 输出保留无扩展名的相对导入；目录导入要落到 index.js。
  for (const suffix of ['.js', '/index.js']) {
    const candidate = new URL(`${specifier}${suffix}`, parentURL)
    if (existsSync(fileURLToPath(candidate))) return candidate.href
  }
  return null
}

export function mapBareSpecifier(specifier) {
  if (specifier === '@solfege/core/practice') return corePractice
  if (specifier === '@solfege/ui') return uiIcon
  return null
}
