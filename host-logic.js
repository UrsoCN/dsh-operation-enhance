/** Pure parsing and request-shaping helpers for the operation-enhance Host plugin. */

import {
  CONFIG_DEFAULTS,
  CONFIG_KEYS,
  CONFIG_LIMITS,
  REPLY_ROUTE_FIELDS,
  assertCompleteReplyRoute,
  normalizeOptionalConfigString,
  normalizeReplyEnhancementRules,
  parseBtwInput,
} from './contract.js'

const STANDARD_EFFORT_ORDER = ['minimal', 'low', 'medium', 'high', 'xhigh']

/**
 * Validate the small configuration surface read by this bundle.
 * @param {unknown} input raw Loader row configuration.
 * @returns {object} normalized BTW, reply-route, reply-context, and reply-rule values.
 */
export function normalizeConfig(input) {
  if (input === undefined) input = {}
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new TypeError('operation-enhance config must be an object')
  }
  const unknown = Object.keys(input).filter(key => !CONFIG_KEYS.includes(key))
  if (unknown.length > 0) {
    throw new TypeError(`Unknown operation-enhance config key${unknown.length === 1 ? '' : 's'}: ${unknown.join(', ')}`)
  }
  const effort = input.btwReasoningEffort === undefined
    ? CONFIG_DEFAULTS.btwReasoningEffort
    : input.btwReasoningEffort
  if (effort !== null && (typeof effort !== 'string' || effort.trim() === '')) {
    throw new TypeError('operation-enhance config.btwReasoningEffort must be a non-empty string or null')
  }
  const maxTokens = input.btwMaxOutputTokens
  if (maxTokens !== undefined && (!Number.isSafeInteger(maxTokens)
    || maxTokens < CONFIG_LIMITS.btwMaxOutputTokens.min
    || maxTokens > CONFIG_LIMITS.btwMaxOutputTokens.max)) {
    throw new TypeError('operation-enhance config.btwMaxOutputTokens must be a positive safe integer')
  }
  const maxContinuations = input.btwMaxContinuations === undefined
    ? CONFIG_LIMITS.btwMaxContinuations.default
    : input.btwMaxContinuations
  if (!Number.isSafeInteger(maxContinuations)
    || maxContinuations < CONFIG_LIMITS.btwMaxContinuations.min
    || maxContinuations > CONFIG_LIMITS.btwMaxContinuations.max) {
    throw new TypeError(`operation-enhance config.btwMaxContinuations must be an integer from ${CONFIG_LIMITS.btwMaxContinuations.min} to ${CONFIG_LIMITS.btwMaxContinuations.max}`)
  }
  const historyMaxTurns = input.btwHistoryMaxTurns === undefined
    ? CONFIG_LIMITS.btwHistoryMaxTurns.default
    : input.btwHistoryMaxTurns
  if (!Number.isSafeInteger(historyMaxTurns)
    || historyMaxTurns < CONFIG_LIMITS.btwHistoryMaxTurns.min
    || historyMaxTurns > CONFIG_LIMITS.btwHistoryMaxTurns.max) {
    throw new TypeError(`operation-enhance config.btwHistoryMaxTurns must be an integer from ${CONFIG_LIMITS.btwHistoryMaxTurns.min} to ${CONFIG_LIMITS.btwHistoryMaxTurns.max}`)
  }
  const historyMaxChars = input.btwHistoryMaxChars === undefined
    ? CONFIG_LIMITS.btwHistoryMaxChars.default
    : input.btwHistoryMaxChars
  if (!Number.isSafeInteger(historyMaxChars)
    || historyMaxChars < CONFIG_LIMITS.btwHistoryMaxChars.min
    || historyMaxChars > CONFIG_LIMITS.btwHistoryMaxChars.max) {
    throw new TypeError(`operation-enhance config.btwHistoryMaxChars must be an integer from ${CONFIG_LIMITS.btwHistoryMaxChars.min} to ${CONFIG_LIMITS.btwHistoryMaxChars.max}`)
  }

  const replyGenerationProvider = normalizeOptionalConfigString(
    input.replyGenerationProvider,
    REPLY_ROUTE_FIELDS.generation.provider,
  )
  const replyGenerationModel = normalizeOptionalConfigString(
    input.replyGenerationModel,
    REPLY_ROUTE_FIELDS.generation.model,
  )
  const replyEnhancementProvider = normalizeOptionalConfigString(
    input.replyEnhancementProvider,
    REPLY_ROUTE_FIELDS.enhancement.provider,
  )
  const replyEnhancementModel = normalizeOptionalConfigString(
    input.replyEnhancementModel,
    REPLY_ROUTE_FIELDS.enhancement.model,
  )
  assertCompleteReplyRoute(replyGenerationProvider, replyGenerationModel, 'reply generation')
  assertCompleteReplyRoute(replyEnhancementProvider, replyEnhancementModel, 'reply enhancement')

  const replyReasoningEffort = input.replyReasoningEffort === undefined
    ? CONFIG_DEFAULTS.replyReasoningEffort
    : input.replyReasoningEffort
  if (replyReasoningEffort !== null
    && (typeof replyReasoningEffort !== 'string' || replyReasoningEffort.trim() === '')) {
    throw new TypeError('operation-enhance config.replyReasoningEffort must be a non-empty string or null')
  }
  const replyMaxOutputTokens = input.replyMaxOutputTokens
  if (replyMaxOutputTokens !== undefined
    && (!Number.isSafeInteger(replyMaxOutputTokens)
      || replyMaxOutputTokens < CONFIG_LIMITS.replyMaxOutputTokens.min
      || replyMaxOutputTokens > CONFIG_LIMITS.replyMaxOutputTokens.max)) {
    throw new TypeError('operation-enhance config.replyMaxOutputTokens must be a positive safe integer')
  }
  const replyContextMaxChars = input.replyContextMaxChars === undefined
    ? CONFIG_LIMITS.replyContextMaxChars.default
    : input.replyContextMaxChars
  if (!Number.isSafeInteger(replyContextMaxChars)
    || replyContextMaxChars < CONFIG_LIMITS.replyContextMaxChars.min
    || replyContextMaxChars > CONFIG_LIMITS.replyContextMaxChars.max) {
    throw new TypeError(`operation-enhance config.replyContextMaxChars must be an integer from ${CONFIG_LIMITS.replyContextMaxChars.min} to ${CONFIG_LIMITS.replyContextMaxChars.max}`)
  }
  const replyContextMaxItems = input.replyContextMaxItems === undefined
    ? CONFIG_LIMITS.replyContextMaxItems.default
    : input.replyContextMaxItems
  if (!Number.isSafeInteger(replyContextMaxItems)
    || replyContextMaxItems < CONFIG_LIMITS.replyContextMaxItems.min
    || replyContextMaxItems > CONFIG_LIMITS.replyContextMaxItems.max) {
    throw new TypeError(`operation-enhance config.replyContextMaxItems must be an integer from ${CONFIG_LIMITS.replyContextMaxItems.min} to ${CONFIG_LIMITS.replyContextMaxItems.max}`)
  }
  const replyContextMaxItemChars = input.replyContextMaxItemChars === undefined
    ? CONFIG_LIMITS.replyContextMaxItemChars.default
    : input.replyContextMaxItemChars
  if (!Number.isSafeInteger(replyContextMaxItemChars)
    || replyContextMaxItemChars < CONFIG_LIMITS.replyContextMaxItemChars.min
    || replyContextMaxItemChars > CONFIG_LIMITS.replyContextMaxItemChars.max) {
    throw new TypeError(`operation-enhance config.replyContextMaxItemChars must be an integer from ${CONFIG_LIMITS.replyContextMaxItemChars.min} to ${CONFIG_LIMITS.replyContextMaxItemChars.max}`)
  }
  const replyContextMaxAssistantChars = input.replyContextMaxAssistantChars === undefined
    ? CONFIG_LIMITS.replyContextMaxAssistantChars.default
    : input.replyContextMaxAssistantChars
  if (!Number.isSafeInteger(replyContextMaxAssistantChars)
    || replyContextMaxAssistantChars < CONFIG_LIMITS.replyContextMaxAssistantChars.min
    || replyContextMaxAssistantChars > CONFIG_LIMITS.replyContextMaxAssistantChars.max) {
    throw new TypeError(`operation-enhance config.replyContextMaxAssistantChars must be an integer from ${CONFIG_LIMITS.replyContextMaxAssistantChars.min} to ${CONFIG_LIMITS.replyContextMaxAssistantChars.max}`)
  }
  const replyEnhancementRules = normalizeReplyEnhancementRules(input.replyEnhancementRules)

  return {
    btwReasoningEffort: effort === null ? null : effort.trim(),
    btwMaxOutputTokens: maxTokens,
    btwMaxContinuations: maxContinuations,
    btwHistoryMaxTurns: historyMaxTurns,
    btwHistoryMaxChars: historyMaxChars,
    replyGenerationProvider,
    replyGenerationModel,
    replyEnhancementProvider,
    replyEnhancementModel,
    replyReasoningEffort: replyReasoningEffort === null ? null : replyReasoningEffort.trim(),
    replyMaxOutputTokens,
    replyContextMaxChars,
    replyContextMaxItems,
    replyContextMaxItemChars,
    replyContextMaxAssistantChars,
    replyEnhancementRules,
  }
}

/**
 * Build the durable-shaped wake message that only wakes the agent for a committed edit.
 * The message is owned by an `agent/pre-step` listener and must never be committed.
 * @param {string} id message identity.
 * @returns {object} marked user message.
 */
export function createWakeMessage(id) {
  return {
    id,
    role: 'user',
    content: [],
    source: {
      kind: 'user',
      operationEnhance: { wake: true },
    },
  }
}

/**
 * Test for the plugin-owned wake marker, including its empty wake payload.
 * @param {unknown} message candidate inbox message.
 * @returns {boolean} whether this is an uncommitted operation-enhance wake message.
 */
export function isWakeMessage(message) {
  return typeof message === 'object'
    && message !== null
    && message.role === 'user'
    && Array.isArray(message.content)
    && message.content.length === 0
    && message.source?.kind === 'user'
    && message.source.operationEnhance?.wake === true
}

/**
 * Remove only wake messages from an accepted pre-step decision.
 * @param {any} decision downstream pre-step decision.
 * @returns {any} the original decision when unchanged, otherwise a shallow copy with filtered messages.
 */
export function removeWakeMessages(decision) {
  if (decision?.kind !== 'enter' || !Array.isArray(decision.messages)) return decision
  const messages = decision.messages.filter(message => !isWakeMessage(message))
  if (messages.length === decision.messages.length) return decision
  return { ...decision, messages }
}

/**
 * Pick the closest supported effort to the requested value.
 * @param {readonly {id: string}[] | undefined} efforts model-advertised efforts.
 * @param {string | null} requested requested effort, or null to disable an override.
 * @returns {{effort: string | null, note: string | undefined}} selected effort and a user-visible fallback note.
 */
export function chooseReasoningEffort(efforts, requested) {
  if (requested === null) return { effort: null, note: undefined }
  if (!Array.isArray(efforts) || efforts.length === 0) {
    return {
      effort: null,
      note: 'This model does not expose adjustable reasoning, so BTW used its default.',
    }
  }
  const normalized = requested.toLowerCase()
  const exact = efforts.find(item => item.id.toLowerCase() === normalized)
  if (exact !== undefined) return { effort: exact.id, note: undefined }

  const requestedRank = standardRank(normalized)
  let selected = efforts[0]
  let selectedDistance = Number.POSITIVE_INFINITY
  for (const item of efforts) {
    const rank = standardRank(item.id.toLowerCase())
    const distance = requestedRank === undefined || rank === undefined
      ? Number.POSITIVE_INFINITY
      : Math.abs(requestedRank - rank)
    if (distance < selectedDistance) {
      selected = item
      selectedDistance = distance
    }
  }
  return {
    effort: selected.id,
    note: `Requested reasoning "${requested}" is unavailable; BTW used "${selected.id}".`,
  }
}

/** Translate a known effort to its natural numeric order. */
function standardRank(effort) {
  const index = STANDARD_EFFORT_ORDER.indexOf(effort)
  return index === -1 ? undefined : index
}

/**
 * Build the ephemeral user turn that frames a side question without altering the Session log.
 * @param {string} question side question.
 * @returns {{role: 'user', content: {type: 'text', text: string}[]}} request input.
 */
export function btwRequestMessage(question) {
  return {
    role: 'user',
    content: [{
      type: 'text',
      text: [
        'This is a side question about the conversation so far. Answer it directly from the available context.',
        'Do not continue, replace, or modify the main task. Do not call tools. If the context is insufficient, say what is missing.',
        '',
        question,
      ].join('\n'),
    }],
  }
}

/**
 * Extract successful prior BTW exchanges from durable command records on the current branch.
 * Command records are log-only, so these messages never become main-Agent history.
 * @param {readonly any[]} events complete Session event log.
 * @param {{maxTurns?: number, maxChars?: number}} [options] history budget.
 * @returns {{role: 'user' | 'assistant', content: {type: 'text', text: string}[], id?: string, source?: unknown}[]} side-thread messages.
 */
export function btwHistoryMessages(events, options = {}) {
  const maxTurns = options.maxTurns ?? CONFIG_LIMITS.btwHistoryMaxTurns.default
  const maxChars = options.maxChars ?? CONFIG_LIMITS.btwHistoryMaxChars.default
  const replacedRanges = []
  for (const event of events) {
    const surfaceOp = event?.surfaceOp
    if (surfaceOp?.op !== 'replace' || !Number.isSafeInteger(surfaceOp.startSeq)
      || !Number.isSafeInteger(event.seq) || event.seq <= surfaceOp.startSeq) continue
    replacedRanges.push({ afterSeq: surfaceOp.startSeq, beforeSeq: event.seq })
  }
  const isStale = seq => Number.isSafeInteger(seq)
    && replacedRanges.some(range => seq > range.afterSeq && seq < range.beforeSeq)
  const pending = new Map()
  const exchanges = []
  for (const event of events) {
    if (event.type === 'command/run' && event.data?.name === 'btw') {
      pending.set(event.data.commandId, {
        seq: event.seq,
        question: parseBtwInput(String(event.data.args ?? '')).question,
      })
      continue
    }
    if (event.type !== 'command/done') continue
    const pendingEntry = pending.get(event.data?.commandId)
    pending.delete(event.data?.commandId)
    if (pendingEntry === undefined
      || pendingEntry.question === ''
      || event.data?.kind !== 'success'
      || isStale(pendingEntry.seq)
      || isStale(event.seq)
      || isLegacyBtwSubagentResult(event.data.text)) continue
    const text = extractBtwAnswerText(event.data.text)
    if (text === '') continue
    exchanges.push({
      commandId: event.data.commandId,
      question: pendingEntry.question,
      text,
      characters: pendingEntry.question.length + text.length,
    })
  }

  const selected = []
  let usedChars = 0
  for (let index = exchanges.length - 1; index >= 0 && selected.length < maxTurns; index--) {
    const exchange = exchanges[index]
    if (usedChars + exchange.characters > maxChars) break
    selected.push(exchange)
    usedChars += exchange.characters
  }
  selected.reverse()
  return selected.flatMap(exchange => [
    {
      id: `btw-history-question-${String(exchange.commandId)}`,
      role: 'user',
      content: btwRequestMessage(exchange.question).content,
    },
    {
      id: `btw-history-answer-${String(exchange.commandId)}`,
      role: 'assistant',
      source: { kind: 'model', provider: 'btw-history', model: 'btw-history' },
      content: [{ type: 'text', text: exchange.text }],
    },
  ])
}

/** Whether a persisted result is the legacy fork-subagent placeholder rather than an answer. */
function isLegacyBtwSubagentResult(text) {
  return /^BTW \([^)\n]+\) \[btw-session:[^\]\s]+\](?:\s|$)/u.test(String(text ?? ''))
}

/**
 * Strip display-only BTW headers, reasoning fallback notes, and truncation notices
 * before replaying a prior BTW answer into model context.
 * @param {unknown} rawText persisted command/done text.
 * @returns {string} clean answer text.
 */
export function extractBtwAnswerText(rawText) {
  return String(rawText ?? '')
    .replace(/^BTW \([^)]+\)\n\n/u, '')
    .replace(/^(?:This model does not expose adjustable reasoning, so BTW used its default\.|Requested reasoning "[^"]+" is unavailable; BTW used "[^"]+"\.)\n\n/u, '')
    .replace(/\n\n\[BTW output is still truncated after \d+ continuations?\.\]\s*$/u, '')
    .trim()
}

/**
 * Extract the answer text from a model stream while ignoring reasoning blocks.
 * @param {AsyncIterable<unknown>} stream model chunks.
 * @returns {Promise<{text: string, failure: string | undefined, finish: string | undefined}>} answer, failure, and finish reason.
 */
export async function collectBtwAnswer(stream) {
  let deltaText = ''
  let blockText = ''
  let failure
  let finish
  for await (const raw of stream) {
    if (typeof raw !== 'object' || raw === null) continue
    if (raw.type === 'text-delta' && typeof raw.text === 'string') deltaText += raw.text
    if (raw.type === 'block-end' && raw.block?.type === 'text' && typeof raw.block.text === 'string') {
      blockText += raw.block.text
    }
    if (raw.type === 'finish') {
      finish = raw.reason?.kind
      if (raw.reason?.kind === 'error') {
        failure = raw.reason.failure?.message ?? 'The model request failed.'
      }
      if (raw.reason?.kind === 'aborted') {
        failure = raw.reason.failure?.message ?? 'The BTW request was stopped.'
      }
    }
  }
  return { text: blockText === '' ? deltaText : blockText, failure, finish }
}

/**
 * Build the hidden user turn that asks a truncated answer to continue.
 * @returns {{role: 'user', content: {type: 'text', text: string}[]}} continuation instruction.
 */
export function btwContinuationMessage() {
  return {
    role: 'user',
    content: [{
      type: 'text',
      text: 'Continue the previous side answer exactly where it stopped. Do not repeat completed text or restart the answer.',
    }],
  }
}

/**
 * Find the active user prompt and its inclusive surface tail.
 * @param {{surface: {nodes: readonly number[]}, snapshotEvents(from?: number, to?: number): readonly unknown[]}} session live Session.
 * @param {string} messageId durable user message identity.
 * @returns {{targetSeq: number, tailSeq: number, shadowedSeqs: number[], event: any} | undefined} active target.
 */
export function findActiveUserPrompt(session, messageId) {
  const nodes = [...session.surface.nodes]
  for (let index = nodes.length - 1; index >= 0; index--) {
    const seq = nodes[index]
    const event = session.snapshotEvents(seq, seq + 1)[0]
    if (event?.type !== 'user/message' || event.data?.id !== messageId) continue
    if (event.data.source?.kind !== 'user') return undefined
    return {
      targetSeq: seq,
      tailSeq: nodes.at(-1),
      shadowedSeqs: nodes.slice(index),
      event,
    }
  }
  return undefined
}
