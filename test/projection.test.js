import assert from 'node:assert/strict'
import test from 'node:test'
import { PROJECTION_SCHEMA_VERSION } from '../contract.js'
import {
  applyOperationEnhanceProjection,
  initOperationEnhanceProjection,
  operationEnhanceProjection,
  operationEnhanceStateSchema,
  operationEnhanceViewSchema,
  viewOperationEnhanceProjection,
} from '../projection.js'

function userMessage(seq, id, text, options = {}) {
  return {
    type: 'user/message',
    seq,
    time: 100 + seq,
    surfaceOp: 'append',
    data: {
      id,
      role: 'user',
      content: text === '' ? [] : [{ type: 'text', text }],
      source: { kind: 'user' },
    },
    ...options,
  }
}

function assistantMessage(seq) {
  return {
    type: 'assistant/message',
    seq,
    time: 100 + seq,
    surfaceOp: 'append',
    data: { turn: 1, step: 1, message: { id: `a${seq}` }, stream: [] },
  }
}

function replacement(seq, text) {
  return userMessage(seq, `edited-${seq}`, text, {
    surfaceOp: { op: 'replace', startSeq: 0, endSeq: 1 },
    data: {
      id: `edited-${seq}`,
      role: 'user',
      content: [{ type: 'text', text }],
      source: {
        kind: 'user',
        operationEnhance: {
          schemaVersion: PROJECTION_SCHEMA_VERSION,
          targetMessageId: 'message-1',
          rootMessageId: 'message-1',
          version: 2,
        },
      },
    },
  })
}

test('folds surface appends and keeps the same state and view for ignored events', () => {
  let state = initOperationEnhanceProjection()
  state = applyOperationEnhanceProjection(state, userMessage(0, 'message-1', 'first'))
  const view = viewOperationEnhanceProjection(state)
  assert.deepEqual(view, {
    schemaVersion: PROJECTION_SCHEMA_VERSION,
    prompts: [{
      messageId: 'message-1',
      text: 'first',
      hasAttachments: false,
      time: 100,
    }],
  })

  const withAssistant = applyOperationEnhanceProjection(state, assistantMessage(1))
  assert.notEqual(withAssistant, state)
  assert.equal(withAssistant.prompts, state.prompts)
  assert.equal(viewOperationEnhanceProjection(withAssistant), view)
  assert.equal(applyOperationEnhanceProjection(withAssistant, { type: 'turn/start', seq: 2 }), withAssistant)

  const replacedAssistant = {
    type: 'assistant/message',
    seq: 2,
    time: 102,
    surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 },
    data: { turn: 1, step: 1, message: { id: 'a2' }, stream: [] },
  }
  const withNewAssistant = applyOperationEnhanceProjection(withAssistant, replacedAssistant)
  assert.equal(withNewAssistant.prompts, withAssistant.prompts)
  assert.equal(viewOperationEnhanceProjection(withNewAssistant), view)
})

test('exposes only active human prompts after replacement and supports replay', () => {
  const events = [
    userMessage(0, 'message-1', 'first'),
    assistantMessage(1),
    replacement(2, 'edited'),
  ]
  let state = operationEnhanceProjection.init({ id: 'session-1' }, 2)
  for (const event of events) state = operationEnhanceProjection.apply(state, event)

  assert.deepEqual(operationEnhanceProjection.wire.view(state), {
    schemaVersion: PROJECTION_SCHEMA_VERSION,
    prompts: [{
      messageId: 'edited-2',
      text: 'edited',
      hasAttachments: false,
      version: 2,
      rootMessageId: 'message-1',
      time: 102,
    }],
  })
  assert.deepEqual(state.nodes, [2])
  assert.equal(Object.hasOwn(state.prompts, '0'), false)

  const replayed = events.reduce(
    (current, event) => operationEnhanceProjection.apply(current, event),
    operationEnhanceProjection.init({ id: 'session-1' }, 0),
  )
  assert.deepEqual(replayed, state)

  const checkpoint = operationEnhanceStateSchema.parse(JSON.parse(JSON.stringify(state)))
  const next = operationEnhanceProjection.apply(checkpoint, userMessage(3, 'message-2', 'next'))
  assert.deepEqual(operationEnhanceProjection.wire.view(next).prompts.map(prompt => prompt.messageId), [
    'edited-2',
    'message-2',
  ])
  operationEnhanceViewSchema.parse(operationEnhanceProjection.wire.view(next))
})

test('records image attachments in projected prompts', () => {
  const image = {
    type: 'user/message',
    seq: 0,
    time: 100,
    surfaceOp: 'append',
    data: {
      id: 'image-message',
      role: 'user',
      content: [
        { type: 'text', text: 'see image' },
        { type: 'image', attachment: { attachmentId: 'a1' } },
      ],
      source: { kind: 'user' },
    },
  }
  const state = applyOperationEnhanceProjection(initOperationEnhanceProjection(), image)
  assert.deepEqual(viewOperationEnhanceProjection(state).prompts, [{
    messageId: 'image-message',
    text: 'see image',
    hasAttachments: true,
    time: 100,
  }])
})
