import { corePractice, extensionCandidate } from './resolve-core.mjs'

// Asynchronous loader hook used by module.register (Node 20.19 fallback).
export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@solfege/core/practice') {
    return { url: corePractice, shortCircuit: true }
  }

  const candidate = extensionCandidate(specifier, context.parentURL)
  if (candidate) return { url: candidate, shortCircuit: true }

  return nextResolve(specifier, context)
}
