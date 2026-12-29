import { extensionCandidate, mapBareSpecifier } from './resolve-core.mjs'

// 同步 resolver（Node >= 22.15 的 module.registerHooks）。
export function resolve(specifier, context, nextResolve) {
  const mapped = mapBareSpecifier(specifier)
  if (mapped) return { url: mapped, shortCircuit: true }

  const candidate = extensionCandidate(specifier, context.parentURL)
  if (candidate) return { url: candidate, shortCircuit: true }

  return nextResolve(specifier, context)
}
