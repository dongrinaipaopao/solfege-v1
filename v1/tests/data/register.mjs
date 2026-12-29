import * as nodeModule from 'node:module'
import { chooseLoaderApi } from '../challenge/support/loader-choice.mjs'

if (chooseLoaderApi(nodeModule) === 'register-hooks') {
  const { resolve } = await import('./hooks.mjs')
  nodeModule.registerHooks({ resolve })
} else {
  nodeModule.register('./hooks.mjs', import.meta.url)
}
