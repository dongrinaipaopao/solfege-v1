import * as nodeModule from 'node:module'
import { chooseLoaderApi } from './loader-choice.mjs'

// Loader hooks keep the Node test run aligned with Vite resolution: the real
// package export for @solfege/core/practice is added by the lead at integration.
//
// The API is probed on the namespace instead of imported by name, so Node 20.19
// (which has `module.register` but no `registerHooks`) still starts the run.
const loaderApi = chooseLoaderApi(nodeModule)

if (loaderApi === 'register-hooks') {
  const { resolve } = await import('./resolve-sync.mjs')
  nodeModule.registerHooks({ resolve })
} else {
  nodeModule.register('./resolve.mjs', import.meta.url)
}
