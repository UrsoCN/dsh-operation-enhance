import assert from 'node:assert/strict'
import test from 'node:test'
import {
  btwContinuationMessage,
  btwHistoryMessages,
  btwRequestMessage,
  btwSubagentLabel,
  buildEditedContent,
  chooseReasoningEffort,
  collectBtwAnswer,
  createWakeMessage,
  editMetadataOf,
  findActiveUserPrompt,
  formatBtwSubagentResult,
  isWakeMessage,
  listActiveUserPrompts,
  nextEditMetadata,
  normalizeConfig,
  parseBtwInput,
  parseBtwSubagentChildId,
  parseRewindInput,
  removeWakeMessages,
} from '../host-logic.js'

test('config defaults to low and validates optional limits', () => {
  assert.deepEqual(normalizeConfig(undefined), {
    btwReasoningEffort: 'low',
    btwMaxOutputTokens: undefined,
    btwMaxContinuations: 2,
    btwHistoryMaxTurns: 8,
    btwHistoryMaxChars: 12000,
  })
  assert.deepEqual(normalizeConfig({
    btwReasoningEffort: null,
    btwMaxOutputTokens: 2048,
    btwHistoryMaxTurns: 3,
    btwHistoryMaxChars: 3000,
  }), {
    btwReasoningEffort: null,
    btwMaxOutputTokens: 2048,
    btwMaxContinuations: 2,
    btwHistoryMaxTurns: 3,
    btwHistoryMaxChars: 3000,
  })
  assert.throws(() => normalizeConfig({ btwReasoningEffort: '' }), /non-empty string or null/)
  assert.throws(() => normalizeConfig({ btwMaxOutputTokens: 0 }), /positive safe integer/)
  assert.throws(() => normalizeConfig({ btwMaxContinuations: 9 }), /integer from 0 to 8/)
  assert.throws(() => normalizeConfig({ btwHistoryMaxTurns: -1 }), /integer from 0 to 64/)
  assert.throws(() => normalizeConfig({ btwHistoryMaxTurns: 65 }), /integer from 0 to 64/)
  assert.throws(() => normalizeConfig({ btwHistoryMaxChars: -1 }), /integer from 0 to 200000/)
  assert.throws(() => normalizeConfig({ btwHistoryMaxChars: 200001 }), /integer from 0 to 200000/)
})

test('parses the optional BTW effort flag without consuming the question', () => {
  assert.deepEqual(parseBtwInput('  --effort high explain the tradeoff  '), {
    question: 'explain the tradeoff',
    requestedEffort: 'high',
  })
  assert.deepEqual(parseBtwInput('--effort=low what changed?'), {
    question: 'what changed?',
    requestedEffort: 'low',
  })
  assert.deepEqual(parseBtwInput('what changed?'), {
    question: 'what changed?',
    requestedEffort: undefined,
  })
})

test('parses only a complete rewind payload', () => {
  assert.deepEqual(parseRewindInput('{"messageId":"m1","text":"fixed typo"}'), {
    messageId: 'm1',
    text: 'fixed typo',
  })
  assert.throws(() => parseRewindInput('{'), /malformed/)
  assert.throws(() => parseRewindInput('{"messageId":"m1"}'), /must be text/)
})

test('marks and removes only the plugin wake message without changing decision fields', () => {
  const wake = createWakeMessage('wake-1')
  const message = {
    id: 'user-1',
    role: 'user',
    content: [{ type: 'text', text: 'hello' }],
    source: { kind: 'user' },
  }
  const context = {
    id: 'context-1',
    role: 'user',
    content: [{ type: 'text', text: 'context' }],
    source: { kind: 'runtime-context' },
  }
  assert.equal(isWakeMessage(wake), true)
  assert.equal(isWakeMessage(message), false)
  assert.equal(isWakeMessage({ ...wake, content: [{ type: 'text', text: 'not a wake' }] }), false)
  const decision = {
    kind: 'enter',
    messages: [message, wake, context],
    startsRequestSeries: true,
    selection: { provider: 'p', model: 'm' },
  }
  const filtered = removeWakeMessages(decision)
  assert.deepEqual(filtered, {
    ...decision,
    messages: [message, context],
  })
  const rejected = { kind: 'reject', reason: 'blocked' }
  assert.equal(removeWakeMessages(rejected), rejected)
  const unchanged = { kind: 'enter', messages: [message] }
  assert.equal(removeWakeMessages(unchanged), unchanged)
})

test('rewinds text while preserving non-text prompt blocks', () => {
  const image = { type: 'image', attachment: { attachmentId: 'a1' } }
  const file = { type: 'file', attachment: { attachmentId: 'a2' } }
  assert.deepEqual(buildEditedContent([
    { type: 'text', text: 'old' },
    image,
    { type: 'text', text: 'tail' },
    file,
  ], 'new'), [
    { type: 'text', text: 'new' },
    image,
    file,
  ])
  assert.deepEqual(buildEditedContent([image], ''), [image])
})

test('chooses exact or nearest supported reasoning effort', () => {
  const efforts = [{ id: 'minimal' }, { id: 'low' }, { id: 'high' }]
  assert.deepEqual(chooseReasoningEffort(efforts, 'low'), { effort: 'low', note: undefined })
  assert.deepEqual(chooseReasoningEffort(efforts, 'medium'), {
    effort: 'low',
    note: 'Requested reasoning "medium" is unavailable; BTW used "low".',
  })
  assert.equal(chooseReasoningEffort(undefined, 'low').effort, null)
  assert.equal(chooseReasoningEffort(efforts, null).effort, null)
})

test('collects visible answer text without duplicating deltas or reasoning', async () => {
  async function* chunks() {
    yield { type: 'reasoning-delta', text: 'hidden' }
    yield { type: 'text-delta', text: 'Hel' }
    yield { type: 'text-delta', text: 'lo' }
    yield { type: 'block-end', block: { type: 'text', text: 'Hello' } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
  assert.deepEqual(await collectBtwAnswer(chunks()), { text: 'Hello', failure: undefined, finish: 'stop' })
})

test('preserves exact answer whitespace across model chunks', async () => {
  async function* chunks() {
    yield { type: 'text-delta', text: '  hello' }
    yield { type: 'text-delta', text: ' world  ' }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
  assert.deepEqual(await collectBtwAnswer(chunks()), {
    text: '  hello world  ',
    failure: undefined,
    finish: 'stop',
  })
})

test('reports max-token termination for continuation', async () => {
  async function* chunks() {
    yield { type: 'text-delta', text: 'partial' }
    yield { type: 'finish', reason: { kind: 'max-tokens' } }
  }
  assert.deepEqual(await collectBtwAnswer(chunks()), { text: 'partial', failure: undefined, finish: 'max-tokens' })
})

test('collects a terminal model failure', async () => {
  async function* chunks() {
    yield { type: 'finish', reason: { kind: 'error', failure: { message: 'offline' } } }
  }
  assert.deepEqual(await collectBtwAnswer(chunks()), { text: '', failure: 'offline', finish: 'error' })
})

test('collects prior successful BTW exchanges without touching model context', () => {
  const messages = btwHistoryMessages([
    { type: 'command/run', data: { commandId: 'c1', name: 'btw', args: ' first question ' } },
    {
      type: 'command/done',
      data: {
        commandId: 'c1',
        kind: 'success',
        text: 'BTW (default reasoning)\n\nThis model does not expose adjustable reasoning, so BTW used its default.\n\nfirst answer\n\n[BTW output is still truncated after 2 continuations.]',
      },
    },
    { type: 'command/run', data: { commandId: 'c2', name: 'btw', args: ' failed question ' } },
    { type: 'command/done', data: { commandId: 'c2', kind: 'error', text: 'failed' } },
  ])
  assert.equal(messages.length, 2)
  assert.match(messages[0].content[0].text, /first question/)
  assert.match(messages[0].content[0].text, /side question/)
  assert.equal(messages[1].content[0].text, 'first answer')
  assert.match(btwContinuationMessage().content[0].text, /Continue/)
})

test('filters BTW history on replaced branches and skips legacy subagent placeholders', () => {
  const events = [
    { type: 'command/run', seq: 1, data: { commandId: 'before', name: 'btw', args: 'before?' } },
    { type: 'command/done', seq: 2, data: { commandId: 'before', kind: 'success', text: 'BTW (low reasoning)\n\nbefore answer' } },
    { type: 'user/message', seq: 3, data: { id: 'target', source: { kind: 'user' } } },
    { type: 'command/run', seq: 4, data: { commandId: 'stale', name: 'btw', args: 'stale?' } },
    { type: 'command/done', seq: 5, data: { commandId: 'stale', kind: 'success', text: 'BTW (low reasoning)\n\nstale answer' } },
    {
      type: 'user/message',
      seq: 6,
      surfaceOp: { op: 'replace', startSeq: 3, endSeq: 5 },
      data: { id: 'replacement', source: { kind: 'user' } },
    },
    { type: 'command/run', seq: 7, data: { commandId: 'legacy', name: 'btw', args: 'legacy?' } },
    {
      type: 'command/done',
      seq: 8,
      data: { commandId: 'legacy', kind: 'success', text: 'BTW (low reasoning) [btw-session:child-1]' },
    },
    { type: 'command/run', seq: 9, data: { commandId: 'after', name: 'btw', args: 'after?' } },
    { type: 'command/done', seq: 10, data: { commandId: 'after', kind: 'success', text: 'BTW (low reasoning)\n\nafter answer' } },
  ]
  const messages = btwHistoryMessages(events)
  assert.deepEqual(messages.map(message => message.id), [
    'btw-history-question-before',
    'btw-history-answer-before',
    'btw-history-question-after',
    'btw-history-answer-after',
  ])
  assert.deepEqual(messages.filter(message => message.role === 'assistant').map(message => message.content[0].text), [
    'before answer',
    'after answer',
  ])
})

test('bounds BTW history to the newest complete exchanges by turns and characters', () => {
  function exchange(id, question, answer) {
    return [
      { type: 'command/run', seq: Number(id), data: { commandId: id, name: 'btw', args: question } },
      {
        type: 'command/done',
        seq: Number(id) + 1,
        data: { commandId: id, kind: 'success', text: `BTW (low reasoning)\n\n${answer}` },
      },
    ]
  }
  const events = [
    ...exchange('1', 'q1', 'a1'),
    ...exchange('3', 'q2', 'a2'),
    ...exchange('5', 'q3', 'a3'),
    ...exchange('7', 'q4', 'a4'),
  ]
  const byTurns = btwHistoryMessages(events, { maxTurns: 2, maxChars: 1000 })
  assert.deepEqual(byTurns.map(message => message.id), [
    'btw-history-question-5',
    'btw-history-answer-5',
    'btw-history-question-7',
    'btw-history-answer-7',
  ])
  const byChars = btwHistoryMessages(events, { maxTurns: 10, maxChars: 8 })
  assert.deepEqual(byChars.map(message => message.id), [
    'btw-history-question-5',
    'btw-history-answer-5',
    'btw-history-question-7',
    'btw-history-answer-7',
  ])
  assert.deepEqual(btwHistoryMessages(events, { maxTurns: 0, maxChars: 1000 }), [])
})

test('frames BTW as a no-tools side question', () => {
  const message = btwRequestMessage('Why this API?')
  assert.equal(message.role, 'user')
  assert.match(message.content[0].text, /side question/)
  assert.match(message.content[0].text, /Do not call tools/)
  assert.match(message.content[0].text, /Why this API\?/)
  assert.equal(btwSubagentLabel('  Why   this API?  '), 'BTW: Why this API?')
  const formatted = formatBtwSubagentResult('child-123', 'low reasoning', undefined)
  assert.equal(parseBtwSubagentChildId(formatted), 'child-123')
  assert.equal(parseBtwSubagentChildId('BTW (low reasoning)\n\nplain answer'), undefined)
})

test('builds and reads durable prompt revision metadata', () => {
  const first = nextEditMetadata({ kind: 'user' }, 'message-1')
  assert.deepEqual(first, {
    schemaVersion: 1,
    targetMessageId: 'message-1',
    rootMessageId: 'message-1',
    version: 2,
  })
  assert.deepEqual(editMetadataOf({ kind: 'user', operationEnhance: first }), first)
  assert.deepEqual(editMetadataOf({
    kind: 'user',
    operationEnhance: {
      targetMessageId: 'message-1',
      rootMessageId: 'message-1',
      version: 2,
    },
  }), first)
  assert.deepEqual(nextEditMetadata({ operationEnhance: first }, 'message-2'), {
    schemaVersion: 1,
    targetMessageId: 'message-2',
    rootMessageId: 'message-1',
    version: 3,
  })
  assert.equal(editMetadataOf({ kind: 'user', operationEnhance: { ...first, version: 1 } }), undefined)
  assert.equal(editMetadataOf({ kind: 'user', operationEnhance: { ...first, schemaVersion: 0 } }), undefined)
})

test('lists active human prompts and their revision metadata on the current surface', () => {
  const events = new Map([
    [2, {
      type: 'user/message',
      seq: 2,
      time: 100,
      data: {
        id: 'message-1',
        source: { kind: 'user' },
        content: [{ type: 'text', text: 'first' }],
      },
    }],
    [3, { type: 'assistant/message', seq: 3, time: 110, data: {} }],
    [5, {
      type: 'user/message',
      seq: 5,
      time: 120,
      data: {
        id: 'message-2',
        source: {
          kind: 'user',
          operationEnhance: {
            targetMessageId: 'message-1',
            rootMessageId: 'message-1',
            version: 3,
          },
        },
        content: [
          { type: 'text', text: 'edited' },
          { type: 'image', attachment: { attachmentId: 'a1' } },
        ],
      },
    }],
    [6, {
      type: 'user/message',
      seq: 6,
      time: 130,
      data: { id: 'context-1', source: { kind: 'runtime-context' }, content: [] },
    }],
  ])
  const session = {
    surface: { nodes: [2, 3, 5, 6] },
    snapshotEvents(from) { return events.has(from) ? [events.get(from)] : [] },
  }
  assert.deepEqual(listActiveUserPrompts(session), {
    schemaVersion: 1,
    prompts: [
      {
        messageId: 'message-1',
        text: 'first',
        hasAttachments: false,
        time: 100,
      },
      {
        messageId: 'message-2',
        text: 'edited',
        hasAttachments: true,
        version: 3,
        rootMessageId: 'message-1',
        time: 120,
      },
    ],
  })
})

test('finds an active human prompt and includes the full surface tail', () => {
  const events = new Map([
    [5, { type: 'user/message', data: { id: 'target', source: { kind: 'user' } } }],
    [9, { type: 'assistant/message', data: { id: 'answer' } }],
  ])
  const session = {
    surface: { nodes: [1, 5, 9] },
    snapshotEvents(from) { return [events.get(from)] },
  }
  assert.deepEqual(findActiveUserPrompt(session, 'target'), {
    targetSeq: 5,
    tailSeq: 9,
    shadowedSeqs: [5, 9],
    event: events.get(5),
  })
  assert.equal(findActiveUserPrompt(session, 'missing'), undefined)
})
