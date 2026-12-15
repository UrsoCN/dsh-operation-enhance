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
  assert.deepEqual(plugin.inject, ['slots', 'locale'])
  assert.equal(typeof plugin.apply, 'function')

  const injections = []
  const definitions = []
  const tabTypes = []
  const openedTabs = []
  const openedResources = []
  const listeners = new Map()
  const ctx = {
    effect(callback) { return callback() },
    inject(_names, callback) {
      callback(this)
      return () => {}
    },
    get(name) {
      if (name === 'sidebarRightTabs') return undefined
      if (name === 'remote.commands') return this.remote.commands
      return this[name]
    },
    on(name, callback) {
      listeners.set(name, callback)
      return () => {}
    },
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
    remote: { commands: { execute: async () => ({ ok: true, value: { result: { kind: 'success', text: 'ok' } } }) } },
    uiConversation: {
      events: {
        register(definition) {
          definitions.push(definition)
          return () => {}
        },
      },
    },
    sidebarRightTabs: {
      register(definition) {
        tabTypes.push(definition)
        return () => {}
      },
    },
    sidebarRight: {
      openTab(kind) { openedTabs.push(kind) },
      openResource(address, options) { openedResources.push({ address, options }) },
    },
  }
  plugin.apply(ctx)
  const chat = injections.find(entry => entry.key === 'conversation.chat.node').registrations
  assert.deepEqual(chat.map(reg => reg.key), ['user', 'steering', 'operation-enhance-prompt'])
  assert.equal(chat[0].priority, -1)
  assert.equal(chat[0].children, undefined)
  assert.equal(chat[1].priority, -1)
  const userFace = chat[0].inject('session-1')
  assert.equal(userFace.sessionId, 'session-1')
  assert.equal(typeof userFace.rewind, 'function')
  assert.equal(typeof userFace.formatClock, 'function')
  const commandViews = injections.find(entry => entry.key === 'conversation.chat.commandview').registrations
  assert.deepEqual(commandViews.map(reg => reg.key), ['btw', 'rewind'])
  assert.ok(injections.some(entry => entry.key === 'conversation.input.left'))
  const sidebarBody = injections.find(entry => entry.key === 'sidebar.right.pane.tab')
  assert.equal(sidebarBody.registrations.key, '@local/dsh-operation-enhance/btw')
  const sidebarFace = sidebarBody.registrations.inject('session-1')
  assert.equal(await sidebarFace.send('hello'), undefined)
  assert.equal(tabTypes[0].kind, 'operation-enhance-btw')
  listeners.get('command/executed')('session-1', 'btw', { kind: 'success' })
  assert.deepEqual(openedTabs, ['operation-enhance-btw'])
  listeners.get('command/executed')('session-1', 'btw', {
    kind: 'success',
    text: 'BTW (low reasoning) [btw-session:child-42]',
  })
  assert.deepEqual(openedResources, [{
    address: 'dsh-resource://subagentchat/session/child-42?parent=session-1&mode=continuable',
    options: { kind: 'subagentchat', preferNewPane: true },
  }])
  const overlays = injections.filter(entry => entry.key === 'shell.overlay')
  assert.deepEqual(overlays.map(entry => entry.registrations.id), ['operation-enhance.styles'])

  const editDefinition = definitions.find(definition => definition.kind === 'operation-enhance-prompt')
  const replacement = {
    type: 'user/message',
    seq: 12,
    time: 100,
    surfaceOp: { op: 'replace', startSeq: 4, endSeq: 9 },
    data: {
      id: 'edited-message',
      role: 'user',
      content: [{ type: 'text', text: 'edited' }],
      source: {
        kind: 'user',
        operationEnhance: {
          targetMessageId: 'root-message',
          rootMessageId: 'root-message',
          version: 2,
        },
      },
    },
  }
  assert.deepEqual(editDefinition.match(replacement), { id: 'edited-message', role: 'start' })
  assert.deepEqual(editDefinition.match({
    ...replacement,
    data: { ...replacement.data, source: { kind: 'user' } },
  }), { id: 'edited-message', role: 'start' })
  assert.equal(editDefinition.match({ ...replacement, surfaceOp: 'append' }), null)
  const state = editDefinition.start(null, { event: replacement })
  assert.equal(state.editTargetSeq, 4)
  assert.equal(state.editRootMessageId, 'root-message')
  assert.equal(state.editVersion, 2)
  const node = editDefinition.buildViewNode({
    key: 'prompt-key',
    id: 'edited-message',
    state,
    start: { location: { kind: 'unresolved' } },
    matches: [],
  })
  assert.equal(node.kind, 'operation-enhance-prompt')
  assert.equal(node.anchorSeq, 12)

  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(loaded.id, manifest.name)
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  assert.equal(manifest.exports['./client'], './client.js')
})
