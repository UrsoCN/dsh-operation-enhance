import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import {
  PROJECTION_SCHEMA_VERSION,
  PROMPT_METADATA_SCHEMA_VERSION,
} from '../contract.js'

test('registers a supported-slot Client module without overriding native chat rows', async () => {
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
  const effects = []
  let nextRef
  const fakeReact = {
    Fragment: Symbol('Fragment'),
    createElement() { return null },
    useEffect(callback) { effects.push(callback) },
    useMemo(factory) { return factory() },
    useRef(initial) {
      if (nextRef === undefined) nextRef = { current: initial }
      return nextRef
    },
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
  }
  const plugin = loaded.factory(() => fakeReact)
  assert.deepEqual(plugin.inject, ['slots', 'locale'])
  assert.deepEqual(plugin.contract, {
    promptMetadataSchemaVersion: PROMPT_METADATA_SCHEMA_VERSION,
    projectionSchemaVersion: PROJECTION_SCHEMA_VERSION,
  })
  const activePrompts = [
    { messageId: 'root', text: 'root', hasAttachments: false, time: 1 },
    { messageId: 'active', text: 'edited', hasAttachments: false, version: 2, rootMessageId: 'root', time: 2 },
  ]
  assert.equal(plugin.pickerSelection(activePrompts).selected.messageId, 'root')
  assert.equal(plugin.pickerSelection(activePrompts, 'active').selected.messageId, 'active')
  assert.equal(plugin.pickerSelection(activePrompts, 'missing', 'root').selected.messageId, 'active')
  assert.deepEqual(plugin.pickerSelection(activePrompts, 'missing'), {
    selected: undefined,
    inactive: true,
  })
  assert.equal(typeof plugin.apply, 'function')

  const injections = []
  const definitions = []
  const tabTypes = []
  const openedTabs = []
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
      bind() { return key => key },
    },
    slots: {
      inject(key, callback) {
        injections.push({ key, registrations: callback() })
        return () => {}
      },
      register(options, component) { return { ...options, component } },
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
    },
  }
  plugin.apply(ctx)

  const chatRegistration = injections.find(entry => entry.key === 'conversation.chat.node').registrations
  const chat = Array.isArray(chatRegistration) ? chatRegistration : [chatRegistration]
  assert.deepEqual(chat.map(registration => registration.key), ['operation-enhance-prompt'])
  assert.equal(chat.some(registration => registration.priority === -1), false)
  assert.equal(chat[0].children['conversation.chat.user.before'].kind, 'chain')
  const promptFace = chat[0].inject('session-1')
  assert.equal(typeof promptFace.openPicker, 'function')

  const commandViews = injections.find(entry => entry.key === 'conversation.chat.commandview').registrations
  assert.deepEqual(commandViews.map(registration => registration.key), ['btw', 'rewind'])
  const btwView = commandViews[0]
  const btwCommandOpen = btwView.inject('session-1')
  assert.equal(typeof btwCommandOpen.open, 'function')
  btwCommandOpen.open()
  assert.deepEqual(openedTabs, ['operation-enhance-btw'])
  assert.equal(listeners.has('command/executed'), false)

  const renderCommandView = (props, ref) => {
    effects.length = 0
    nextRef = ref
    btwView.component(props)
    return { effects: effects.splice(0), ref: nextRef }
  }
  let autoOpened = 0
  const pending = renderCommandView({
    node: { data: { outcome: null } },
    open: () => { autoOpened++ },
  })
  assert.equal(pending.effects.length, 1)
  pending.effects[0]()
  assert.equal(autoOpened, 1)
  const rerendered = renderCommandView({
    node: { data: { outcome: null } },
    open: () => { autoOpened++ },
  }, pending.ref)
  assert.equal(rerendered.effects.length, 1)
  rerendered.effects[0]()
  assert.equal(autoOpened, 1)
  const completed = renderCommandView({
    node: { data: { outcome: { kind: 'success' } } },
    open: () => { autoOpened++ },
  })
  completed.effects[0]()
  assert.equal(autoOpened, 1)
  const failed = renderCommandView({
    node: { data: { outcome: { kind: 'error' } } },
    open: () => { autoOpened++ },
  })
  failed.effects[0]()
  assert.equal(autoOpened, 1)

  const left = injections.find(entry => entry.key === 'conversation.input.left').registrations
  assert.deepEqual(left.map(registration => registration.id), [
    'operation-enhance.edit',
    'operation-enhance.btw',
  ])
  assert.equal(typeof left[0].inject('session-1').open, 'function')
  assert.equal(typeof left[1].inject('session-1').open, 'function')

  const picker = injections.find(entry => entry.key === 'conversation.input.overlay').registrations
  assert.equal(picker.id, 'operation-enhance.prompt-picker')
  const pickerFace = picker.inject('session-1')
  assert.equal(pickerFace.sessionId, 'session-1')
  assert.equal(typeof pickerFace.rewind, 'function')

  const sidebarBody = injections.find(entry => entry.key === 'sidebar.right.pane.tab').registrations
  assert.equal(sidebarBody.key, '@local/dsh-operation-enhance/btw')
  const sidebarFace = sidebarBody.inject('session-1')
  assert.equal(await sidebarFace.send('hello'), undefined)
  assert.equal(tabTypes[0].kind, 'operation-enhance-btw')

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
          schemaVersion: 1,
          targetMessageId: 'root-message',
          rootMessageId: 'root-message',
          version: 2,
        },
      },
    },
  }
  assert.deepEqual(editDefinition.match(replacement), { id: 'edited-message', role: 'start' })
  assert.equal(editDefinition.match({
    ...replacement,
    data: { ...replacement.data, source: { kind: 'user' } },
  }), null)
  assert.equal(editDefinition.match({
    ...replacement,
    data: {
      ...replacement.data,
      source: {
        ...replacement.data.source,
        operationEnhance: { ...replacement.data.source.operationEnhance, schemaVersion: 2 },
      },
    },
  }), null)
  assert.equal(editDefinition.match({ ...replacement, surfaceOp: 'append' }), null)
  const state = editDefinition.start(null, { event: replacement })
  assert.equal(state.targetMessageId, 'root-message')
  assert.equal(state.rootMessageId, 'root-message')
  assert.equal(state.version, 2)
  const node = editDefinition.buildViewNode({
    key: 'prompt-key',
    id: 'edited-message',
    state,
    start: { location: { kind: 'unresolved' } },
    matches: [],
  })
  assert.equal(node.kind, 'operation-enhance-prompt')
  assert.equal(node.anchorSeq, 12)

  const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(clientSource, /useProjection\('operationEnhance'/)
  assert.doesNotMatch(clientSource, /data-chat-flow|editVisibilityCss|VersionSwitcher|priority:\s*-1/)
  assert.doesNotMatch(clientSource, /#dsw-icon-|openResource|subagentchat|btwSubagentAddress/)
  assert.doesNotMatch(clientSource, /document\.body|appendChild|display:\s*none/)
  assert.doesNotMatch(clientSource, /command\/executed/)

  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(loaded.id, manifest.name)
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  assert.equal(manifest.exports['./client'], './client.js')
})
