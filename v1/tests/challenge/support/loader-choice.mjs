// Chooses the loader hook API available on the running Node version.
//
// `node:module` did not always export `registerHooks`: it arrived in Node 22.15.
// Importing it as a named binding (`import { registerHooks }`) makes the whole
// test run fail on Node 20.19 before any business test executes, so the probe
// receives the module namespace and is unit-tested with fakes.

/**
 * @param {{ registerHooks?: unknown, register?: unknown }} moduleApi
 * @returns {'register-hooks' | 'register'}
 */
export function chooseLoaderApi(moduleApi) {
  if (moduleApi && typeof moduleApi.registerHooks === 'function') return 'register-hooks'
  if (moduleApi && typeof moduleApi.register === 'function') return 'register'
  throw new Error('当前 Node 版本既没有 module.registerHooks 也没有 module.register')
}
