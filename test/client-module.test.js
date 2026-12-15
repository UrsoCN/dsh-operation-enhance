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

  const injections = []
  const ctx = {
    effect(callback) { return callback() },
    locale: {
      register() { return () => {} },
      bind() { return (key, values) => `${key}:${values?.m ?? ''}/${values?.d ?? ''}` },
    },
    slots: {
      inject(key, callback) {
        injections.push({ key, registrations: callback() })
        return () => {}
      },
      register(options) { return options },
    },
    remote: { commands: { execute: async () => ({ ok: true, value: {} }) } },
  }
  plugin.apply(ctx)
  const chat = injections.find(entry => entry.key === 'conversation.chat.node').registrations
  assert.deepEqual(chat.map(reg => reg.key), ['user', 'steering'])
  const userFace = chat[0].inject('session-1')
  assert.equal(typeof userFace.rewind, 'function')
  assert.equal(typeof userFace.formatClock, 'function')
  const commandView = injections.find(entry => entry.key === 'conversation.chat.commandview')
  assert.equal(commandView.registrations.key, 'btw')
  const overlays = injections.filter(entry => entry.key === 'shell.overlay')
  assert.deepEqual(overlays.map(entry => entry.registrations.id), ['operation-enhance.styles'])

  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(loaded.id, manifest.name)
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.exports['./client'], './client.js')
})
