import * as nodeModule from 'node:module'
import { chooseLoaderApi } from '../../challenge/support/loader-choice.mjs'

// Same loader selection as the challenge suite, but pointed at tests/app/.build.
const loaderApi = chooseLoaderApi(nodeModule)

if (loaderApi === 'register-hooks') {
  const { resolve } = await import('./resolve-sync.mjs')
  nodeModule.registerHooks({ resolve })
} else {
  nodeModule.register('./resolve.mjs', import.meta.url)
}
