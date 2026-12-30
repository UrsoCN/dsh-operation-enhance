import assert from 'node:assert/strict'
import test from 'node:test'
import { apply, waitForAgentIdle } from '../index.js'
import { createWakeMessage, isWakeMessage } from '../host-logic.js'

async function createHost({ config, llm, onFlush } = {}) {
  const commands = new Map()
  const listeners = new Map()
  const projections = new Map()
  const ctx = {
    effect(callback) { return callback() },
    on(name, listener) {
      listeners.set(name, listener)
      return () => {}
    },
    commands: {
      register(definition) {
        commands.set(definition.name, definition)
        return () => {}
      },
    },
    sessions: {
      async flush(session) {
        await onFlush?.(session)
        return true
      },
    },
    sessionProjections: {
      async register(definition) {
        projections.set(definition.key, definition)
        return {
          stateOf() {},
          readerFor() { return () => undefined },
          async dispose() {},
        }
      },
    },
    llm,
  }
  await apply(ctx, config)
  return { commands, listeners, projections }
}

function createRewindAgent({ status = 'idle', whenIdle } = {}) {
  const order = []
  const appends = []
  const followups = []
  const cancelCalls = []
  let inMaintenance = false
  const target = {
    type: 'user/message',
    seq: 10,
    time: 100,
    data: {
      id: 'message-1',
      role: 'user',
      content: [{ type: 'text', text: 'original' }],
      source: { kind: 'user' },
    },
  }
  const session = {
    surface: { nodes: [10] },
    snapshotEvents(from) { return from === 10 ? [target] : [] },
    append(type, data, options) {
      order.push('append')
      appends.push({ type, data, options })
      return { type, seq: 11, time: 200, data, ...options }
    },
  }
  const agent = {
    id: 'session-1',
    status,
    session,
    inbox: {
      clear() { order.push('clear') },
    },
    cancel(...args) {
      order.push('cancel')
      cancelCalls.push(args)
    },
    async whenIdle() {
      order.push('idle')
      if (whenIdle !== undefined) await whenIdle()
    },
    async runMaintenance(task) {
      order.push('maintenance')
      inMaintenance = true
      try {
        return await task(new AbortController().signal)
      } finally {
        inMaintenance = false
      }
    },
    followup(message) {
      order.push('followup')
      followups.push({ message, inMaintenance })
    },
  }
  return { agent, appends, cancelCalls, followups, order }
}

function rewindInvocation(agent, rawInput, signal = new AbortController().signal) {
  return { agent, rawInput, signal }
}

test('filters only the marked wake message after the downstream pre-step decision', async () => {
  const { listeners } = await createHost()
  const wake = createWakeMessage('wake-1')
  const human = {
    id: 'human-1',
    role: 'user',
    content: [{ type: 'text', text: 'hello' }],
    source: { kind: 'user' },
  }
  const downstream = {
    kind: 'enter',
    messages: [human, wake],
    startsRequestSeries: true,
    selection: { provider: 'p', model: 'm' },
  }
  let nextCalls = 0
  const decision = await listeners.get('agent/pre-step')({}, async () => {
    nextCalls++
    return downstream
  })
  assert.equal(nextCalls, 1)
  assert.deepEqual(decision, {
    ...downstream,
    messages: [human],
  })

  const clean = { kind: 'enter', messages: [human], startsRequestSeries: true }
  assert.equal(await listeners.get('agent/pre-step')({}, async () => clean), clean)
})

test('rewind commits only the replacement and queues a marked wake inside maintenance', async () => {
  const fakes = createRewindAgent({ status: 'running' })
  const { commands } = await createHost({
    onFlush() { fakes.order.push('flush') },
  })
  const result = await commands.get('rewind').handler(rewindInvocation(
    fakes.agent,
    '{"messageId":"message-1","text":"edited"}',
  ))

  assert.deepEqual(result, {
    kind: 'success',
    text: 'Prompt replaced. Regenerating the conversation from the edited message.',
  })
  assert.equal(fakes.appends.length, 1)
  assert.equal(fakes.appends.some(appended => appended.data.content.length === 0), false)
  assert.equal(fakes.appends[0].type, 'user/message')
  assert.deepEqual(fakes.appends[0].data.content, [{ type: 'text', text: 'edited' }])
  assert.deepEqual(fakes.appends[0].options.surfaceOp, { op: 'replace', startSeq: 10, endSeq: 10 })
  assert.deepEqual(fakes.appends[0].options.sourceEventSeqs, [10])
  assert.deepEqual(fakes.cancelCalls, [[{ kind: 'user' }]])
  assert.deepEqual(fakes.order, ['cancel', 'idle', 'maintenance', 'clear', 'append', 'flush', 'followup'])
  assert.equal(fakes.followups.length, 1)
  assert.equal(fakes.followups[0].inMaintenance, true)
  assert.equal(isWakeMessage(fakes.followups[0].message), true)
})

test('registers the Client-visible operationEnhance projection and keeps both commands', async () => {
  const { commands, projections } = await createHost()
  const projection = projections.get('operationEnhance')
  assert.equal(projection.key, 'operationEnhance')
  assert.equal(projection.stateVersion, 1)
  assert.equal(projection.wire.summary, false)
  assert.deepEqual([...commands.keys()].sort(), [
    'btw',
    'reply-enhance',
    'reply-generate',
    'rewind',
  ])
})

test('rewind serializes concurrent edits and reports cancellation and idle failures', async () => {
  const fakes = createRewindAgent()
  let releaseFlush
  const flushGate = new Promise(resolve => { releaseFlush = resolve })
  const { commands } = await createHost({
    async onFlush() { await flushGate },
  })
  const first = commands.get('rewind').handler(rewindInvocation(
    fakes.agent,
    '{"messageId":"message-1","text":"first"}',
  ))
  const second = await commands.get('rewind').handler(rewindInvocation(
    fakes.agent,
    '{"messageId":"message-1","text":"second"}',
  ))
  assert.deepEqual(second, {
    kind: 'error',
    text: 'Another prompt edit is already in progress for this conversation.',
  })
  releaseFlush()
  assert.equal((await first).kind, 'success')
  assert.equal(fakes.appends.length, 1)

  const cancelledFakes = createRewindAgent()
  const cancelledHost = await createHost()
  const cancelledSignal = new AbortController()
  cancelledSignal.abort()
  assert.deepEqual(await cancelledHost.commands.get('rewind').handler(rewindInvocation(
    cancelledFakes.agent,
    '{"messageId":"message-1","text":"cancelled"}',
    cancelledSignal.signal,
  )), {
    kind: 'error',
    text: 'Prompt edit was cancelled.',
  })
  assert.equal(cancelledFakes.order.length, 0)

  const blockedFakes = createRewindAgent({
    whenIdle: () => { throw new Error('maintenance stuck') },
  })
  const blockedHost = await createHost()
  assert.deepEqual(await blockedHost.commands.get('rewind').handler(rewindInvocation(
    blockedFakes.agent,
    '{"messageId":"message-1","text":"blocked"}',
  )), {
    kind: 'error',
    text: 'Could not edit the prompt: maintenance stuck',
  })
  assert.equal(blockedFakes.appends.length, 0)
})

test('idle waits time out and remove their abort listeners', async () => {
  await assert.rejects(
    waitForAgentIdle({ whenIdle: () => new Promise(() => {}) }, new AbortController().signal, 5),
    /Timed out waiting for the conversation to become idle\./,
  )

  const listeners = new Set()
  const signal = {
    aborted: false,
    addEventListener(_name, listener) { listeners.add(listener) },
    removeEventListener(_name, listener) { listeners.delete(listener) },
  }
  const waiting = waitForAgentIdle({ whenIdle: () => new Promise(() => {}) }, signal, 1000)
  signal.aborted = true
  for (const listener of listeners) listener()
  await assert.rejects(waiting, /Prompt edit was cancelled\./)
  assert.equal(listeners.size, 0)
})

test('BTW streams directly with zero tools and branch-bounded history', async () => {
  const streamOptions = []
  const events = [
    { type: 'command/run', seq: 1, data: { commandId: 'old', name: 'btw', args: 'old?' } },
    { type: 'command/done', seq: 2, data: { commandId: 'old', kind: 'success', text: 'BTW (low reasoning)\n\nold answer' } },
    { type: 'user/message', seq: 3, data: { id: 'target', source: { kind: 'user' } } },
    { type: 'command/run', seq: 4, data: { commandId: 'stale', name: 'btw', args: 'stale?' } },
    { type: 'command/done', seq: 5, data: { commandId: 'stale', kind: 'success', text: 'BTW (low reasoning)\n\nstale answer' } },
    { type: 'user/message', seq: 6, surfaceOp: { op: 'replace', startSeq: 3, endSeq: 5 }, data: { source: { kind: 'user' } } },
    { type: 'command/run', seq: 7, data: { commandId: 'new', name: 'btw', args: 'new?' } },
    { type: 'command/done', seq: 8, data: { commandId: 'new', kind: 'success', text: 'BTW (low reasoning)\n\nnew answer' } },
  ]
  const llm = {
    async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'low' }] } } },
    stream(options) {
      streamOptions.push(options)
      return (async function* () {
        yield { type: 'text-delta', text: 'direct answer' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const { commands } = await createHost({ config: { btwHistoryMaxTurns: 1 }, llm })
  let toolHistoryCalls = 0
  const agent = {
    id: 'session-1',
    model: { current: () => ({ provider: 'p', model: 'm' }) },
    session: {
      deriveMessages: () => [{
        id: 'main',
        role: 'user',
        content: [{ type: 'text', text: 'main context' }],
        source: { kind: 'user' },
      }],
      snapshotEvents: () => events,
      toolHistory: () => {
        toolHistoryCalls++
        return { tools: [{ name: 'bash' }], updates: [] }
      },
    },
  }
  const result = await commands.get('btw').handler({
    agent,
    rawInput: 'why?',
    signal: new AbortController().signal,
  })
  assert.equal(result.kind, 'success')
  assert.match(result.text, /direct answer/)
  assert.equal(toolHistoryCalls, 0)
  assert.equal(streamOptions.length, 1)
  assert.equal('tools' in streamOptions[0], false)
  assert.equal('toolHistory' in streamOptions[0], false)
  assert.deepEqual(
    streamOptions[0].messages.filter(message => message.source?.provider === 'btw-history')
      .map(message => message.content[0].text),
    ['new answer'],
  )
})

test('BTW preserves continuation whitespace', async () => {
  const calls = []
  const llm = {
    async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'low' }] } } },
    stream(options) {
      calls.push(options)
      if (calls.length === 1) {
        return (async function* () {
          yield { type: 'text-delta', text: 'part' }
          yield { type: 'finish', reason: { kind: 'max-tokens' } }
        })()
      }
      if (calls.length === 2) {
        return (async function* () {
          yield { type: 'text-delta', text: ' tail ' }
          yield { type: 'finish', reason: { kind: 'max-tokens' } }
        })()
      }
      return (async function* () {
        yield { type: 'finish', reason: { kind: 'max-tokens' } }
      })()
    },
  }
  const { commands } = await createHost({
    config: { btwMaxContinuations: 1 },
    llm,
  })
  const agent = {
    id: 'session-1',
    model: { current: () => ({ provider: 'p', model: 'm' }) },
    session: {
      deriveMessages: () => [],
      snapshotEvents: () => [],
    },
  }
  const result = await commands.get('btw').handler({
    agent,
    rawInput: 'question',
    signal: new AbortController().signal,
  })
  assert.equal(result.kind, 'success')
  assert.match(result.text, /part tail /)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].messages.filter(message => (
    message.role === 'assistant' && message.content.length === 0
  )).length, 0)
})

test('BTW stops after an empty max-token continuation without appending an empty assistant turn', async () => {
  const calls = []
  const llm = {
    async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'low' }] } } },
    stream(options) {
      calls.push(options)
      if (calls.length === 1) {
        return (async function* () {
          yield { type: 'text-delta', text: 'partial' }
          yield { type: 'finish', reason: { kind: 'max-tokens' } }
        })()
      }
      if (calls.length === 2) {
        return (async function* () {
          yield { type: 'finish', reason: { kind: 'max-tokens' } }
        })()
      }
      return (async function* () {
        yield { type: 'text-delta', text: 'must not be requested' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const { commands } = await createHost({ llm })
  const agent = {
    id: 'session-1',
    model: { current: () => ({ provider: 'p', model: 'm' }) },
    session: {
      deriveMessages: () => [],
      snapshotEvents: () => [],
    },
  }
  const result = await commands.get('btw').handler({
    agent,
    rawInput: 'question',
    signal: new AbortController().signal,
  })
  assert.equal(result.kind, 'success')
  assert.match(result.text, /partial/)
  assert.match(result.text, /truncated after 1 continuation/)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].messages.some(message => (
    message.role === 'assistant' && message.content.length === 0
  )), false)
})
