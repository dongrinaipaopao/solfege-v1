import { corePractice, extensionCandidate } from './resolve-core.mjs'

// Synchronous resolve hook used by module.registerHooks (Node >= 22.15).
export function resolve(specifier, context, nextResolve) {
  if (specifier === '@solfege/core/practice') {
    return { url: corePractice, shortCircuit: true }
  }

  // tsc keeps Vite-style extensionless relative imports. Node ESM needs the
  // emitted .js suffix; Vite itself resolves both forms during the real build.
  const candidate = extensionCandidate(specifier, context.parentURL)
  if (candidate) return { url: candidate, shortCircuit: true }

  return nextResolve(specifier, context)
}
