import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const corePractice = new URL(
  '../.build/packages/core/src/practice.js',
  import.meta.url,
).href

export function extensionCandidate(specifier, parentURL) {
  if (
    !parentURL ||
    !(specifier.startsWith('./') || specifier.startsWith('../')) ||
    /\.[cm]?[jt]sx?$/.test(specifier)
  ) {
    return null
  }
  const candidate = new URL(`${specifier}.js`, parentURL)
  return existsSync(fileURLToPath(candidate)) ? candidate.href : null
}
