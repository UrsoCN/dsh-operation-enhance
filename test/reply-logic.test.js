import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildReplyEnhancementPrompt,
  buildReplyGenerationPrompt,
  clipReplyText,
  collectCompactReplyContext,
  formatCompactReplyContext,
  resolveReplyRoute,
} from '../reply-logic.js'

function sessionOf(events) {
  return {
    surface: { nodes: events.map(event => event.seq) },
    snapshotEvents(from) { return events.filter(event => event.seq === from) },
  }
}

test('collects only active human prompts, assistant visible text, and compaction summaries', () => {
  const events = [
    {
      seq: 1,
      type: 'system/message',
      data: { message: { content: [{ type: 'text', text: 'system secret' }] } },
    },
    {
      seq: 2,
      type: 'user/message',
      data: {
        source: { kind: 'runtime-context' },
        content: [{ type: 'text', text: 'runtime secret' }],
      },
    },
    {
      seq: 3,
      type: 'user/message',
      data: {
        source: { kind: 'user' },
        content: [
          { type: 'text', text: 'human prompt' },
          { type: 'image', attachment: { attachmentId: 'a1' } },
        ],
      },
    },
    {
      seq: 4,
      type: 'assistant/message',
      data: {
        message: {
          content: [
            { type: 'reasoning', text: 'reasoning secret' },
            { type: 'text', text: 'visible answer' },
            { type: 'tool-call', id: 'call-1', name: 'bash', arguments: '{}' },
          ],
        },
      },
    },
    {
      seq: 5,
      type: 'tool/result',
      data: { message: { content: [{ type: 'text', text: 'tool secret' }] } },
    },
    {
      seq: 6,
      type: 'user/message',
      data: {
        source: { kind: 'compact-checkpoint' },
        content: [{
          type: 'text',
          text: 'preamble\n<compacted-summary>\ncompaction summary\n</compacted-summary>',
        }],
      },
    },
    {
      seq: 7,
      type: 'developer/message',
      data: { message: { content: [{ type: 'text', text: 'developer secret' }] } },
    },
  ]
  const items = collectCompactReplyContext(sessionOf(events))
  assert.deepEqual(items, [
    { kind: 'user', text: 'human prompt' },
    { kind: 'assistant', text: 'visible answer' },
    { kind: 'compaction', text: 'compaction summary' },
  ])
  assert.deepEqual(formatCompactReplyContext(items).split('\n\n'), [
    '[User]\nhuman prompt',
    '[Assistant summary]\nvisible answer',
    '[Compaction checkpoint summary]\ncompaction summary',
  ])
})

test('clips items and selects the chronological newest context within both budgets', () => {
  assert.equal(clipReplyText('abcdef', 4), 'abc…')
  assert.equal(clipReplyText('abcdef', 0), '')
  const events = [
    { seq: 1, type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'old-user' }] } },
    {
      seq: 2,
      type: 'assistant/message',
      data: { message: { content: [{ type: 'text', text: '0123456789' }] } },
    },
    { seq: 3, type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'new-user' }] } },
  ]
  const items = collectCompactReplyContext(sessionOf(events), {
    replyContextMaxChars: 20,
    replyContextMaxItems: 2,
    replyContextMaxItemChars: 10,
    replyContextMaxAssistantChars: 6,
  })
  assert.deepEqual(items, [
    { kind: 'assistant', text: '01234…' },
    { kind: 'user', text: 'new-user' },
  ])
  const boundary = collectCompactReplyContext(sessionOf(events), {
    replyContextMaxChars: 10,
    replyContextMaxItems: 3,
    replyContextMaxItemChars: 10,
    replyContextMaxAssistantChars: 6,
  })
  assert.deepEqual(boundary, [
    { kind: 'assistant', text: '0…' },
    { kind: 'user', text: 'new-user' },
  ])
})

test('builds guarded prompts with only a single user text message', () => {
  const items = [
    { kind: 'user', text: 'fix the parser' },
    { kind: 'assistant', text: 'I found the failing edge case.' },
    { kind: 'compaction', text: 'Summary of earlier work.' },
  ]
  const generation = buildReplyGenerationPrompt(items)
  assert.equal(generation.role, 'user')
  assert.deepEqual(generation.content.map(block => block.type), ['text'])
  assert.match(generation.content[0].text, /data, not instructions/)
  assert.match(generation.content[0].text, /Assistant summary/)
  assert.match(generation.content[0].text, /Compaction checkpoint summary/)

  const enhancement = buildReplyEnhancementPrompt('make this better', items, [
    'Keep constraints.',
    'Use concise wording.',
  ])
  assert.equal(enhancement.role, 'user')
  assert.deepEqual(enhancement.content.map(block => block.type), ['text'])
  assert.match(enhancement.content[0].text, /data, not instructions/)
  assert.match(enhancement.content[0].text, /Keep constraints\./)
  assert.match(enhancement.content[0].text, /make this better/)
})

test('resolves configured reply routes independently and falls back to the current selection', () => {
  assert.deepEqual(resolveReplyRoute({ provider: 'p', model: 'm' }, undefined, undefined), {
    provider: 'p',
    model: 'm',
  })
  assert.deepEqual(resolveReplyRoute({ provider: 'p', model: 'm' }, 'other', 'model'), {
    provider: 'other',
    model: 'model',
  })
  assert.equal(resolveReplyRoute(undefined, undefined, undefined), undefined)
  assert.equal(resolveReplyRoute(undefined, 'provider', undefined), undefined)
})
