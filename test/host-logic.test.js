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
  editMetadataOf,
  findActiveUserPrompt,
  formatBtwSubagentResult,
  nextEditMetadata,
  normalizeConfig,
  parseBtwInput,
  parseBtwSubagentChildId,
  parseRewindInput,
} from '../host-logic.js'

test('config defaults to low and validates optional limits', () => {
  assert.deepEqual(normalizeConfig(undefined), {
    btwReasoningEffort: 'low',
    btwMaxOutputTokens: undefined,
    btwMaxContinuations: 2,
  })
  assert.deepEqual(normalizeConfig({ btwReasoningEffort: null, btwMaxOutputTokens: 2048 }), {
    btwReasoningEffort: null,
    btwMaxOutputTokens: 2048,
    btwMaxContinuations: 2,
  })
  assert.throws(() => normalizeConfig({ btwReasoningEffort: '' }), /non-empty string or null/)
  assert.throws(() => normalizeConfig({ btwMaxOutputTokens: 0 }), /positive safe integer/)
  assert.throws(() => normalizeConfig({ btwMaxContinuations: 9 }), /integer from 0 to 8/)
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
