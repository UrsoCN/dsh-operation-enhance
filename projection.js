/** Pure Session projection for active prompt revisions. */

import { z } from 'zod'
import { editMetadataOf } from './host-logic.js'

const PROMPT_VIEW_SCHEMA_VERSION = 1

const promptViewSchema = z.object({
  messageId: z.string().min(1),
  text: z.string(),
  hasAttachments: z.boolean(),
  version: z.number().int().min(2).optional(),
  rootMessageId: z.string().min(1).optional(),
  time: z.number(),
}).strict()

const promptStateSchema = promptViewSchema.extend({
  seq: z.number().int().nonnegative(),
})

/** Persisted projection state schema. */
export const operationEnhanceStateSchema = z.object({
  schemaVersion: z.literal(PROMPT_VIEW_SCHEMA_VERSION),
  nodes: z.array(z.number().int().nonnegative()),
  prompts: z.record(z.string(), promptStateSchema),
}).strict()

/** Client-visible projection view schema. */
export const operationEnhanceViewSchema = z.object({
  schemaVersion: z.literal(PROMPT_VIEW_SCHEMA_VERSION),
  prompts: z.array(promptViewSchema),
}).strict()

const viewByPrompts = new WeakMap()

/**
 * Initialize the empty active-surface fold.
 * @returns {{schemaVersion: 1, nodes: number[], prompts: Record<string, object>}} empty state.
 */
export function initOperationEnhanceProjection() {
  return {
    schemaVersion: PROMPT_VIEW_SCHEMA_VERSION,
    nodes: [],
    prompts: {},
  }
}

/**
 * Derive one active human prompt entry from a committed surface event.
 * @param {any} event Session event.
 * @returns {{seq: number, messageId: string, text: string, hasAttachments: boolean, version?: number, rootMessageId?: string, time: number} | undefined} prompt entry.
 */
function promptEntryOf(event) {
  if (event?.type !== 'user/message' || event.data?.source?.kind !== 'user') return undefined
  if (typeof event.data.id !== 'string' || event.data.id === '') return undefined
  const content = Array.isArray(event.data.content) ? event.data.content : []
  const metadata = editMetadataOf(event.data.source)
  return {
    seq: event.seq,
    messageId: event.data.id,
    text: content
      .filter(block => block?.type === 'text' && typeof block.text === 'string')
      .map(block => block.text)
      .join(''),
    hasAttachments: content.some(block => block?.type === 'image' || block?.type === 'file'),
    ...(metadata === undefined ? {} : {
      version: metadata.version,
      rootMessageId: metadata.rootMessageId,
    }),
    time: event.time,
  }
}

/**
 * Fold one committed event into the active surface and its human prompts.
 * Unrelated events and malformed replacement ranges preserve the state reference.
 * @param {any} state projection state.
 * @param {any} event Session event.
 * @returns {any} next state, or the original state when ignored.
 */
export function applyOperationEnhanceProjection(state, event) {
  const surfaceOp = event?.surfaceOp
  if (surfaceOp === undefined) return state

  const prompt = promptEntryOf(event)
  if (surfaceOp === 'append') {
    const nodes = [...state.nodes, event.seq]
    if (prompt === undefined) return { ...state, nodes }
    return {
      ...state,
      nodes,
      prompts: { ...state.prompts, [String(event.seq)]: prompt },
    }
  }

  if (surfaceOp?.op !== 'replace') return state
  const startIndex = state.nodes.indexOf(surfaceOp.startSeq)
  const endIndex = state.nodes.indexOf(surfaceOp.endSeq)
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) return state

  const removedSeqs = state.nodes.slice(startIndex, endIndex + 1)
  const nodes = [
    ...state.nodes.slice(0, startIndex),
    event.seq,
    ...state.nodes.slice(endIndex + 1),
  ]
  const removedPrompt = removedSeqs.some(seq => Object.hasOwn(state.prompts, String(seq)))
  if (prompt === undefined && !removedPrompt) return { ...state, nodes }

  const prompts = { ...state.prompts }
  for (const seq of removedSeqs) delete prompts[String(seq)]
  if (prompt !== undefined) prompts[String(event.seq)] = prompt
  return { ...state, nodes, prompts }
}

/**
 * Project the current active human prompts for the Client.
 * The view is cached by the prompts object so non-prompt surface updates keep the same reference.
 * @param {any} state projection state.
 * @returns {{schemaVersion: 1, prompts: object[]}} Client view.
 */
export function viewOperationEnhanceProjection(state) {
  const cached = viewByPrompts.get(state.prompts)
  if (cached !== undefined) return cached

  const prompts = []
  for (const seq of state.nodes) {
    const prompt = state.prompts[String(seq)]
    if (prompt === undefined) continue
    prompts.push({
      messageId: prompt.messageId,
      text: prompt.text,
      hasAttachments: prompt.hasAttachments,
      ...(prompt.version === undefined ? {} : { version: prompt.version }),
      ...(prompt.rootMessageId === undefined ? {} : { rootMessageId: prompt.rootMessageId }),
      time: prompt.time,
    })
  }
  const view = { schemaVersion: PROMPT_VIEW_SCHEMA_VERSION, prompts }
  viewByPrompts.set(state.prompts, view)
  return view
}

/** Session projection definition registered under `operationEnhance`. */
export const operationEnhanceProjection = {
  key: 'operationEnhance',
  stateVersion: 1,
  stateSchema: operationEnhanceStateSchema,
  init: initOperationEnhanceProjection,
  apply: applyOperationEnhanceProjection,
  wire: {
    summary: false,
    viewSchema: operationEnhanceViewSchema,
    view: viewOperationEnhanceProjection,
  },
}
