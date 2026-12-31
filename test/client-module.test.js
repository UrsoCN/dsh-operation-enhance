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
  const commandCalls = []
  const listeners = new Map()
  const effectDisposers = []
  const visibleTabs = new Set()
  let disposedTabRegistrations = 0
  const ctx = {
    effect(callback, label) {
      const dispose = callback()
      if (typeof dispose === 'function') effectDisposers.push({ label, dispose })
      return dispose
    },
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
      return () => {
        if (listeners.get(name) === callback) listeners.delete(name)
      }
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
    remote: {
      commands: {
        async execute(sessionId, line, attachments) {
          commandCalls.push({ sessionId, line, attachments })
          return { ok: true, value: { result: { kind: 'success', text: 'reply draft' } } }
        },
      },
    },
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
        return () => { disposedTabRegistrations++ }
      },
    },
    sidebarRight: {
      openTab(kind) {
        openedTabs.push(kind)
        visibleTabs.add(kind)
      },
    },
  }
  plugin.apply(ctx)

  const chatRegistration = injections.find(entry => entry.key === 'conversation.chat.node').registrations
  const chat = Array.isArray(chatRegistration) ? chatRegistration : [chatRegistration]
  assert.deepEqual(chat.map(registration => registration.key), ['operation-enhance-prompt'])
  assert.equal(chat.some(registration => registration.priority === -1), false)
  assert.equal(Object.hasOwn(chat[0], 'children'), false)
  const promptFace = chat[0].inject('session-1')
  assert.equal(typeof promptFace.openPicker, 'function')

  const commandViews = injections.find(entry => entry.key === 'conversation.chat.commandview').registrations
  assert.deepEqual(commandViews.map(registration => registration.key), [
    'btw',
    'reply-enhance',
    'reply-generate',
    'rewind',
  ])
  const btwView = commandViews[0]
  const btwCommandOpen = btwView.inject('session-1')
  assert.equal(typeof btwCommandOpen.open, 'function')
  assert.equal(listeners.has('command/executed'), true)
  const commandExecuted = listeners.get('command/executed')
  commandExecuted('session-1', 'btw', { kind: 'success' })
  assert.deepEqual(openedTabs, ['operation-enhance-btw'])
  assert.deepEqual([...visibleTabs], ['operation-enhance-btw'])
  commandExecuted('session-1', 'rewind', { kind: 'success' })
  assert.deepEqual(openedTabs, ['operation-enhance-btw'])
  btwCommandOpen.open()
  assert.deepEqual(openedTabs, ['operation-enhance-btw', 'operation-enhance-btw'])
  assert.deepEqual([...visibleTabs], ['operation-enhance-btw'])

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
    'operation-enhance.reply',
  ])
  assert.equal(typeof left[0].inject('session-1').open, 'function')
  assert.equal(typeof left[1].inject('session-1').open, 'function')
  assert.equal(typeof left[2].inject('session-1').open, 'function')

  const overlayRegistration = injections.find(entry => entry.key === 'conversation.input.overlay').registrations
  const inputOverlays = Array.isArray(overlayRegistration) ? overlayRegistration : [overlayRegistration]
  assert.deepEqual(inputOverlays.map(registration => registration.id), [
    'operation-enhance.prompt-picker',
    'operation-enhance.reply-assistant',
  ])
  const picker = inputOverlays[0]
  const pickerFace = picker.inject('session-1')
  assert.equal(pickerFace.sessionId, 'session-1')
  assert.equal(typeof pickerFace.rewind, 'function')
  const replyPanel = inputOverlays[1]
  const replyFace = replyPanel.inject('session-1')
  assert.equal(replyFace.sessionId, 'session-1')
  assert.equal(typeof replyFace.executeReply, 'function')

  const assistant = plugin.replyAssistant
  assert.equal(assistant.commandLine('generate'), '/reply-generate')
  assert.equal(assistant.commandLine('enhance', 'raw draft'), '/reply-enhance raw draft')
  assert.deepEqual(assistant.interpretResult({
    ok: true,
    value: { result: { kind: 'success', text: 'reply draft' } },
  }), { ok: true, text: 'reply draft' })
  assert.deepEqual(assistant.interpretResult({
    ok: false,
    error: { message: 'offline', code: 'network' },
  }), { ok: false, error: 'offline (network)' })
  assert.deepEqual(assistant.interpretResult({
    ok: true,
    value: { result: { kind: 'error', text: 'failed' } },
  }), { ok: false, error: 'failed' })

  const replyStore = assistant.createStore()
  replyStore.open('session-1')
  const requestNonce = replyStore.getSnapshot().nonce
  assert.equal(assistant.isRequestCurrent(replyStore.getSnapshot(), 'session-1', requestNonce), true)
  replyStore.close()
  assert.equal(assistant.isRequestCurrent(replyStore.getSnapshot(), 'session-1', requestNonce), false)
  replyStore.open('session-1')
  assert.equal(assistant.isRequestCurrent(replyStore.getSnapshot(), 'session-1', requestNonce), false)

  const appliedDrafts = []
  const inputActions = {
    setDraft(text) { appliedDrafts.push(text) },
  }
  assert.deepEqual(await replyFace.executeReply('/reply-generate'), {
    ok: true,
    text: 'reply draft',
  })
  assert.deepEqual(await replyFace.executeReply('/reply-enhance raw draft'), {
    ok: true,
    text: 'reply draft',
  })
  assert.deepEqual(commandCalls.slice(-2), [
    { sessionId: 'session-1', line: '/reply-generate', attachments: [] },
    { sessionId: 'session-1', line: '/reply-enhance raw draft', attachments: [] },
  ])
  assert.deepEqual(appliedDrafts, [])
  assert.equal(assistant.applyDraft(inputActions, 'reply draft'), true)
  assert.deepEqual(appliedDrafts, ['reply draft'])

  const originalExecute = ctx.remote.commands.execute
  ctx.remote.commands.execute = async () => { throw new Error('network down') }
  assert.deepEqual(await replyFace.executeReply('/reply-generate'), {
    ok: false,
    error: 'network down',
  })
  ctx.remote.commands.execute = originalExecute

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
  assert.match(clientSource, /command\/executed/)
  assert.doesNotMatch(clientSource, /conversation\.chat\.user\.before/)
  assert.doesNotMatch(clientSource, /renderSlotChain/)
  assert.doesNotMatch(clientSource, /\bchildren\s*:/)
  assert.match(clientSource, /useInput\(input => input\?\.draft \?\? ''\)/)
  assert.match(clientSource, /applyReplyDraft\(inputActions, result\)/)
  assert.match(clientSource, /inputActions\.setDraft\(result\)/)
  assert.doesNotMatch(clientSource, /inputActions\.submit/)

  const observerEffect = effectDisposers.find(entry => (
    entry.label === 'operation-enhance: BTW sidebar tab and command observer'
  ))
  assert.ok(observerEffect)
  observerEffect.dispose()
  assert.equal(listeners.has('command/executed'), false)
  assert.equal(disposedTabRegistrations, 1)

  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(loaded.id, manifest.name)
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  assert.equal(manifest.exports['./client'], './client.js')
})

test('Reply assistant action state clears stale results on action switch, failure, and reset', async () => {
  let loaded
  globalThis.window = {
    __ModuleLoader__: {
      load(definition) { loaded = definition },
    },
  }
  try {
    await import(`../client.js?test=reply-transition-${Date.now()}`)
  } finally {
    delete globalThis.window
  }
  const plugin = loaded.factory(() => ({ createElement() { return null } }))
  const assistant = plugin.replyAssistant

  let state = assistant.transitionAction(assistant.initialActionState(), {
    type: 'success',
    text: 'old result',
  })
  assert.equal(state.result, 'old result')
  state = assistant.transitionAction(state, { type: 'start' })
  assert.deepEqual(state, { result: '', loading: true, error: undefined })
  state = assistant.transitionAction(state, {
    type: 'failure',
    error: 'failed request',
  })
  assert.deepEqual(state, { result: '', loading: false, error: 'failed request' })

  state = assistant.transitionAction(
    assistant.transitionAction(assistant.initialActionState(), {
      type: 'success',
      text: 'old result',
    }),
    { type: 'failure', error: 'empty draft' },
  )
  assert.equal(state.result, '')

  state = assistant.transitionAction(
    assistant.transitionAction(assistant.initialActionState(), {
      type: 'success',
      text: 'old result',
    }),
    { type: 'reset' },
  )
  assert.deepEqual(state, assistant.initialActionState())
})
