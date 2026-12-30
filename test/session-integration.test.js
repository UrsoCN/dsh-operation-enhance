import assert from 'node:assert/strict'
import test from 'node:test'
import { Session } from '@deepseek-ai/dsh-session'
import {
  PROJECTION_SCHEMA_VERSION,
  PROMPT_METADATA_SCHEMA_VERSION,
  nextEditMetadata,
} from '../contract.js'
import { createWakeMessage, removeWakeMessages } from '../host-logic.js'
import {
  applyOperationEnhanceProjection,
  initOperationEnhanceProjection,
  operationEnhanceStateSchema,
  operationEnhanceViewSchema,
  viewOperationEnhanceProjection,
} from '../projection.js'

test('real Session replacement derives only the edited prompt and projects the active surface', () => {
  const session = Session.create('session-1')
  const original = {
    id: 'message-1',
    role: 'user',
    content: [{ type: 'text', text: 'original' }],
    source: { kind: 'user' },
  }
  const originalEvent = session.append('user/message', original, { surfaceOp: 'append' })
  const replacement = {
    id: 'message-2',
    role: 'user',
    content: [{ type: 'text', text: 'edited' }],
    source: {
      kind: 'user',
      operationEnhance: nextEditMetadata(original.source, original.id),
    },
  }
  session.append('user/message', replacement, {
    surfaceOp: { op: 'replace', startSeq: originalEvent.seq, endSeq: originalEvent.seq },
    sourceEventSeqs: [originalEvent.seq],
  })

  const messages = session.deriveMessages()
  assert.equal(messages.length, 1)
  assert.deepEqual(messages[0].content, [{ type: 'text', text: 'edited' }])
  assert.equal(messages.some(message => message.content.length === 0), false)
  assert.equal(messages.some(message => message.id === 'wake-1'), false)

  const decision = removeWakeMessages({
    kind: 'enter',
    messages: [createWakeMessage('wake-1')],
    startsRequestSeries: true,
  })
  assert.deepEqual(decision.messages, [])
  assert.equal(decision.startsRequestSeries, true)
  assert.equal(session.snapshotEvents().some(event => event.data?.id === 'wake-1'), false)

  const events = session.snapshotEvents()
  let state = initOperationEnhanceProjection()
  for (const event of events) state = applyOperationEnhanceProjection(state, event)
  const view = viewOperationEnhanceProjection(state)
  assert.deepEqual(view, {
    schemaVersion: PROJECTION_SCHEMA_VERSION,
    prompts: [{
      messageId: 'message-2',
      text: 'edited',
      hasAttachments: false,
      version: 2,
      rootMessageId: 'message-1',
      time: events.at(-1).time,
    }],
  })
  operationEnhanceViewSchema.parse(view)
  assert.equal(replacement.source.operationEnhance.schemaVersion, PROMPT_METADATA_SCHEMA_VERSION)

  const replayed = Session.create('session-1-replay', events)
  assert.deepEqual(replayed.deriveMessages(), messages)
  const restored = Session.fromRestore(
    'session-1',
    events,
    session.header,
    session.inheritedEventCount,
    'detached',
  )
  assert.deepEqual(restored.deriveMessages(), messages)

  const checkpoint = operationEnhanceStateSchema.parse(JSON.parse(JSON.stringify(
    events.slice(0, 1).reduce(
      (current, event) => applyOperationEnhanceProjection(current, event),
      initOperationEnhanceProjection(),
    ),
  )))
  const replayedState = events.slice(1).reduce(
    (current, event) => applyOperationEnhanceProjection(current, event),
    checkpoint,
  )
  assert.deepEqual(viewOperationEnhanceProjection(replayedState), view)
})
