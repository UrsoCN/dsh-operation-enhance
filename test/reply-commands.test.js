import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from '../index.js'

const EVENTS = [
  {
    seq: 1,
    type: 'user/message',
    data: {
      id: 'user-1',
      source: { kind: 'user' },
      content: [{ type: 'text', text: 'previous user request' }],
    },
  },
  {
    seq: 2,
    type: 'assistant/message',
    data: {
      message: {
        content: [
          { type: 'reasoning', text: 'hidden reasoning' },
          { type: 'text', text: 'previous assistant answer' },
        ],
      },
    },
  },
]

async function createHost(config, llm) {
  const commands = new Map()
  const ctx = {
    effect(callback) { return callback() },
    on() { return () => {} },
    commands: {
      register(definition) {
        commands.set(definition.name, definition)
        return () => {}
      },
    },
    sessions: { async flush() { return true } },
    sessionProjections: {
      async register() {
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
  return commands
}

function createAgent(currentSelection) {
  let appendCalls = 0
  let deriveCalls = 0
  let toolHistoryCalls = 0
  const session = {
    surface: { nodes: EVENTS.map(event => event.seq) },
    snapshotEvents(from) { return EVENTS.filter(event => event.seq === from) },
    append() {
      appendCalls++
      throw new Error('reply commands must not append to Session')
    },
    deriveMessages() {
      deriveCalls++
      throw new Error('reply commands must not derive the full Session')
    },
    toolHistory() {
      toolHistoryCalls++
      throw new Error('reply commands must not read tool history')
    },
  }
  const agent = {
    id: 'session-1',
    session,
    model: { current: () => currentSelection },
  }
  return {
    agent,
    counts: () => ({ appendCalls, deriveCalls, toolHistoryCalls }),
  }
}

function invocation(agent, rawInput = '') {
  return { agent, rawInput, signal: new AbortController().signal }
}

function textStream(text, kind = 'stop') {
  return (async function* () {
    if (text !== '') yield { type: 'text-delta', text }
    yield { type: 'finish', reason: { kind } }
  })()
}

test('reply commands use independent routes, no tools or tool history, and never mutate the Session', async () => {
  const calls = []
  const resolved = []
  const llm = {
    async resolveModelInfo(provider, model) {
      resolved.push(`${provider}/${model}`)
      return { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }
    },
    stream(options) {
      calls.push(options)
      return textStream(calls.length === 1 ? 'generated draft' : 'enhanced draft')
    },
  }
  const commands = await createHost({
    replyGenerationProvider: 'gen-provider',
    replyGenerationModel: 'gen-model',
    replyEnhancementProvider: 'enh-provider',
    replyEnhancementModel: 'enh-model',
    replyMaxOutputTokens: 321,
  }, llm)
  const { agent, counts } = createAgent({ provider: 'current', model: 'current-model' })
  const generated = await commands.get('reply-generate').handler(invocation(agent))
  const enhanced = await commands.get('reply-enhance').handler(invocation(agent, 'make this clearer'))

  assert.deepEqual(generated, { kind: 'success', text: 'generated draft' })
  assert.deepEqual(enhanced, { kind: 'success', text: 'enhanced draft' })
  assert.deepEqual(resolved, ['gen-provider/gen-model', 'enh-provider/enh-model'])
  assert.equal(calls.length, 2)
  assert.equal(calls[0].provider, 'gen-provider')
  assert.equal(calls[0].model, 'gen-model')
  assert.equal(calls[1].provider, 'enh-provider')
  assert.equal(calls[1].model, 'enh-model')
  for (const call of calls) {
    assert.equal(Object.hasOwn(call, 'tools'), false)
    assert.equal(Object.hasOwn(call, 'toolHistory'), false)
    assert.equal(call.reasoningEffort, 'low')
    assert.equal(call.maxTokens, 321)
    assert.equal(call.messages.length, 1)
    assert.equal(call.messages[0].role, 'user')
    assert.deepEqual(call.messages[0].content.map(block => block.type), ['text'])
    assert.doesNotMatch(call.messages[0].content[0].text, /hidden reasoning/)
    assert.doesNotMatch(call.messages[0].content[0].text, /system/i)
  }
  assert.match(calls[0].messages[0].content[0].text, /previous user request/)
  assert.match(calls[0].messages[0].content[0].text, /previous assistant answer/)
  assert.match(calls[1].messages[0].content[0].text, /make this clearer/)
  assert.deepEqual(counts(), { appendCalls: 0, deriveCalls: 0, toolHistoryCalls: 0 })
})

test('reply commands honor configured reasoning effort when the model supports it', async () => {
  const streamOptions = []
  const llm = {
    async resolveModelInfo() {
      return { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }
    },
    stream(options) {
      streamOptions.push(options)
      return textStream('draft')
    },
  }
  const commands = await createHost({
    replyReasoningEffort: 'high',
    replyGenerationProvider: 'p',
    replyGenerationModel: 'm',
  }, llm)
  const { agent, counts } = createAgent(undefined)
  assert.equal((await commands.get('reply-generate').handler(invocation(agent))).kind, 'success')
  assert.equal(streamOptions[0].reasoningEffort, 'high')
  assert.deepEqual(counts(), { appendCalls: 0, deriveCalls: 0, toolHistoryCalls: 0 })
})

test('reply commands fall back independently to the current Agent model and omit unsupported reasoning', async () => {
  const resolved = []
  const calls = []
  const llm = {
    async resolveModelInfo(provider, model) {
      resolved.push(`${provider}/${model}`)
      return { reasoning: undefined }
    },
    stream(options) {
      calls.push(options)
      return textStream('fallback draft')
    },
  }
  const commands = await createHost({
    replyReasoningEffort: 'high',
  }, llm)
  const { agent, counts } = createAgent({ provider: 'current', model: 'current-model' })
  const result = await commands.get('reply-generate').handler(invocation(agent))

  assert.deepEqual(result, { kind: 'success', text: 'fallback draft' })
  assert.deepEqual(resolved, ['current/current-model'])
  assert.deepEqual(calls[0].provider, 'current')
  assert.deepEqual(calls[0].model, 'current-model')
  assert.equal(Object.hasOwn(calls[0], 'reasoningEffort'), false)
  assert.equal(Object.hasOwn(calls[0], 'tools'), false)
  assert.equal(Object.hasOwn(calls[0], 'toolHistory'), false)
  assert.deepEqual(counts(), { appendCalls: 0, deriveCalls: 0, toolHistoryCalls: 0 })
})

test('reply commands report explicit empty-input, missing-route, empty-output, and model failures', async () => {
  const emptyLlm = {
    async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'high' }] } } },
    stream() { return textStream('') },
  }
  const emptyCommands = await createHost({
    replyGenerationProvider: 'p',
    replyGenerationModel: 'm',
    replyEnhancementProvider: 'p2',
    replyEnhancementModel: 'm2',
  }, emptyLlm)
  const { agent, counts } = createAgent(undefined)

  assert.deepEqual(await emptyCommands.get('reply-generate').handler(invocation(agent, 'not allowed')), {
    kind: 'error',
    text: 'Usage: /reply-generate',
  })
  assert.deepEqual(await emptyCommands.get('reply-enhance').handler(invocation(agent, '   ')), {
    kind: 'error',
    text: 'Usage: /reply-enhance <draft>',
  })
  assert.deepEqual(await emptyCommands.get('reply-generate').handler(invocation(agent)), {
    kind: 'error',
    text: 'Reply generation returned no text.',
  })
  assert.deepEqual(await emptyCommands.get('reply-enhance').handler(invocation(agent, 'draft')), {
    kind: 'error',
    text: 'Reply enhancement returned no text.',
  })

  const missingCommands = await createHost({}, emptyLlm)
  assert.match((await missingCommands.get('reply-generate').handler(invocation(agent))).text, /Choose a model/)
  assert.equal((await missingCommands.get('reply-generate').handler(invocation(agent))).kind, 'error')

  const failureLlm = {
    async resolveModelInfo() { return {} },
    stream() {
      return (async function* () {
        yield {
          type: 'finish',
          reason: { kind: 'error', failure: { message: 'provider down' } },
        }
      })()
    },
  }
  const failureCommands = await createHost({
    replyEnhancementProvider: 'p',
    replyEnhancementModel: 'm',
  }, failureLlm)
  assert.deepEqual(await failureCommands.get('reply-enhance').handler(invocation(agent, 'draft')), {
    kind: 'error',
    text: 'Reply enhancement failed: provider down',
  })
  assert.deepEqual(counts(), { appendCalls: 0, deriveCalls: 0, toolHistoryCalls: 0 })
})
