import assert from 'node:assert/strict'
import test from 'node:test'
import Module from 'node:module'
import { chooseLoaderApi } from './support/loader-choice.mjs'

test('prefers module.registerHooks when the running Node exports it', () => {
  assert.equal(
    chooseLoaderApi({
      registerHooks: () => {},
      register: () => {},
    }),
    'register-hooks',
  )
})

test('falls back to module.register on Node 20.19', () => {
  // Node 20.19 has `register` but no `registerHooks`; the loader used to import
  // the missing binding statically, which failed the whole test run at load.
  assert.equal(chooseLoaderApi({ register: () => {} }), 'register')
})

test('fails with a clear message when neither loader API exists', () => {
  assert.throws(() => chooseLoaderApi({}), /module\.registerHooks/)
})

test('the real node:module namespace selects a usable loader API', () => {
  const api = chooseLoaderApi(Module)
  const available = typeof Module.registerHooks === 'function' ? 'register-hooks' : 'register'
  assert.equal(api, available)
})
