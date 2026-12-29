/**
 * Node 测试用解析钩子：
 * - 把 @solfege/core/practice 指向仓库内契约文件（主控合并时由 packages/core 的
 *   exports 提供同名子路径）；
 * - 允许生产代码里的无扩展名相对导入（Vite/TS Bundler 风格）在 node --test 下运行。
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const CORE_PRACTICE = new URL('../../packages/core/src/practice.ts', import.meta.url).href

function firstExisting(base) {
  for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    try {
      if (existsSync(fileURLToPath(candidate))) return candidate
    } catch {
      // ignore invalid URL candidates
    }
  }
  return null
}

export function resolve(specifier, context, nextResolve) {
  if (specifier === '@solfege/core/practice') {
    return { url: CORE_PRACTICE, shortCircuit: true }
  }

  if (specifier.startsWith('.') && context.parentURL) {
    const resolved = new URL(specifier, context.parentURL).href
    const hasKnownExtension = /\.(?:[cm]?[jt]sx?|json)$/.test(resolved)
    if (!hasKnownExtension) {
      const candidate = firstExisting(resolved)
      if (candidate) return { url: candidate, shortCircuit: true }
    }
  }

  return nextResolve(specifier, context)
}
