import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'

test('registers a Client module with the package identity and required services', async () => {
  let loaded
  globalThis.window = {
    __ModuleLoader__: {
      load(definition) { loaded = definition },
    },
  }
  try {
    await import(`../client.js?test=${Date.now()}`)
  } finally {
    delete globalThis.window
  }

  assert.ok(loaded, 'client.js did not call the DSH module loader')
  assert.equal(loaded.id, '@local/dsh-operation-enhance')
  const plugin = loaded.factory(() => ({}))
  assert.ok(plugin.inject.includes('slots'))
  assert.ok(plugin.inject.includes('remote.commands'))
  assert.equal(typeof plugin.apply, 'function')

  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(loaded.id, manifest.name)
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.exports['./client'], './client.js')
})
