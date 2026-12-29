import { extensionCandidate, mapBareSpecifier } from './resolve-core.mjs'

// 异步 resolver（Node 20.19 的 module.register 回退）。
export async function resolve(specifier, context, nextResolve) {
  const mapped = mapBareSpecifier(specifier)
  if (mapped) return { url: mapped, shortCircuit: true }

  const candidate = extensionCandidate(specifier, context.parentURL)
  if (candidate) return { url: candidate, shortCircuit: true }

  return nextResolve(specifier, context)
}
