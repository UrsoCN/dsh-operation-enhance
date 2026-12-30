/** Pure parsing and request-shaping helpers for the operation-enhance Host plugin. */

const STANDARD_EFFORT_ORDER = ['minimal', 'low', 'medium', 'high', 'xhigh']
const ACTIVE_PROMPT_LIST_SCHEMA_VERSION = 1
const DEFAULT_BTW_HISTORY_MAX_TURNS = 8
const DEFAULT_BTW_HISTORY_MAX_CHARS = 12000
const MAX_BTW_HISTORY_TURNS = 64
const MAX_BTW_HISTORY_CHARS = 200000

/**
 * Validate the small configuration surface read by this bundle.
 * @param {unknown} input raw Loader row configuration.
 * @returns {{btwReasoningEffort: string | null, btwMaxOutputTokens: number | undefined, btwMaxContinuations: number, btwHistoryMaxTurns: number, btwHistoryMaxChars: number}} normalized values.
 */
export function normalizeConfig(input) {
  if (input === undefined) input = {}
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new TypeError('operation-enhance config must be an object')
  }
  const effort = input.btwReasoningEffort === undefined ? 'low' : input.btwReasoningEffort
  if (effort !== null && (typeof effort !== 'string' || effort.trim() === '')) {
    throw new TypeError('operation-enhance config.btwReasoningEffort must be a non-empty string or null')
  }
  const maxTokens = input.btwMaxOutputTokens
  if (maxTokens !== undefined && (!Number.isSafeInteger(maxTokens) || maxTokens <= 0)) {
    throw new TypeError('operation-enhance config.btwMaxOutputTokens must be a positive safe integer')
  }
  const maxContinuations = input.btwMaxContinuations === undefined ? 2 : input.btwMaxContinuations
  if (!Number.isSafeInteger(maxContinuations) || maxContinuations < 0 || maxContinuations > 8) {
    throw new TypeError('operation-enhance config.btwMaxContinuations must be an integer from 0 to 8')
  }
  const historyMaxTurns = input.btwHistoryMaxTurns === undefined
    ? DEFAULT_BTW_HISTORY_MAX_TURNS
    : input.btwHistoryMaxTurns
  if (!Number.isSafeInteger(historyMaxTurns)
    || historyMaxTurns < 0
    || historyMaxTurns > MAX_BTW_HISTORY_TURNS) {
    throw new TypeError(`operation-enhance config.btwHistoryMaxTurns must be an integer from 0 to ${MAX_BTW_HISTORY_TURNS}`)
  }
  const historyMaxChars = input.btwHistoryMaxChars === undefined
    ? DEFAULT_BTW_HISTORY_MAX_CHARS
    : input.btwHistoryMaxChars
  if (!Number.isSafeInteger(historyMaxChars)
    || historyMaxChars < 0
    || historyMaxChars > MAX_BTW_HISTORY_CHARS) {
    throw new TypeError(`operation-enhance config.btwHistoryMaxChars must be an integer from 0 to ${MAX_BTW_HISTORY_CHARS}`)
  }
  return {
    btwReasoningEffort: effort === null ? null : effort.trim(),
    btwMaxOutputTokens: maxTokens,
    btwMaxContinuations: maxContinuations,
    btwHistoryMaxTurns: historyMaxTurns,
    btwHistoryMaxChars: historyMaxChars,
  }
}

/**
 * Parse `/btw [--effort <id>] <question>`.
 * @param {string} rawInput command text after `/btw`.
 * @returns {{question: string, requestedEffort: string | undefined}} parsed request.
 */
export function parseBtwInput(rawInput) {
  let text = rawInput.trim()
  let requestedEffort
  const flag = /^--effort(?:=|\s+)(\S+)(?:\s+|$)/u.exec(text)
  if (flag !== null) {
    requestedEffort = flag[1]
    text = text.slice(flag[0].length).trim()
  }
  return { question: text, requestedEffort }
}

/**
 * Parse the opaque payload sent by the message editor.
 * @param {string} rawInput JSON payload after `/rewind`.
 * @returns {{messageId: string, text: string}} validated editor payload.
 */
export function parseRewindInput(rawInput) {
  let value
  try {
    value = JSON.parse(rawInput.trim())
  } catch {
    throw new TypeError('The edit request is malformed.')
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('The edit request is malformed.')
  }
  if (typeof value.messageId !== 'string' || value.messageId === '') {
    throw new TypeError('The message to edit is missing.')
  }
  if (typeof value.text !== 'string') {
    throw new TypeError('The replacement prompt must be text.')
  }
  return { messageId: value.messageId, text: value.text }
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
 * Replace every text block while preserving images and files carried by the prompt.
 * @param {readonly unknown[]} originalContent durable message content.
 * @param {string} text replacement prompt text.
 * @returns {readonly unknown[]} replacement blocks.
 */
export function buildEditedContent(originalContent, text) {
  if (!Array.isArray(originalContent)) throw new TypeError('The selected message has invalid content.')
  const nonText = originalContent.filter(block => (
    typeof block !== 'object' || block === null || block.type !== 'text'
  ))
  if (text === '') return nonText
  return [{ type: 'text', text }, ...nonText]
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
 * Build a concise catalog label for a forked BTW subagent session.
 * @param {string} question side question.
 * @returns {string} short display label.
 */
export function btwSubagentLabel(question) {
  const singleLine = question.replace(/\s+/gu, ' ').trim()
  const clipped = singleLine.length <= 48 ? singleLine : `${singleLine.slice(0, 47)}…`
  return `BTW: ${clipped}`
}

/**
 * Format the command result for a forked BTW subagent so the Web client can open it in the right sidebar.
 * @param {string} childId forked subagent session id.
 * @param {string} route reasoning effort description.
 * @param {string | undefined} note optional fallback note.
 * @returns {string} human-readable command result containing the child session reference.
 */
export function formatBtwSubagentResult(childId, route, note) {
  const header = `BTW (${route}) [btw-session:${childId}]`
  return note === undefined ? header : `${header}\n\n${note}`
}

/**
 * Extract a forked BTW subagent session id from a command result text.
 * @param {unknown} text command result text.
 * @returns {string | undefined} child session id if present.
 */
export function parseBtwSubagentChildId(text) {
  const match = /\[btw-session:([^\]\s]+)\]/u.exec(String(text ?? ''))
  return match?.[1]
}

/**
 * Extract successful prior BTW exchanges from durable command records on the current branch.
 * Command records are log-only, so these messages never become main-Agent history.
 * @param {readonly any[]} events complete Session event log.
 * @param {{maxTurns?: number, maxChars?: number}} [options] history budget.
 * @returns {{role: 'user' | 'assistant', content: {type: 'text', text: string}[], id?: string, source?: unknown}[]} side-thread messages.
 */
export function btwHistoryMessages(events, options = {}) {
  const maxTurns = options.maxTurns ?? DEFAULT_BTW_HISTORY_MAX_TURNS
  const maxChars = options.maxChars ?? DEFAULT_BTW_HISTORY_MAX_CHARS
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
 * Read operation-enhance revision metadata from a durable user-message source.
 * @param {unknown} source message source.
 * @returns {{schemaVersion: number, targetMessageId: string, rootMessageId: string, version: number} | undefined} valid metadata.
 */
export function editMetadataOf(source) {
  if (typeof source !== 'object' || source === null || Array.isArray(source)) return undefined
  const value = source.operationEnhance
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const schemaVersion = value.schemaVersion === undefined ? 1 : value.schemaVersion
  if (!Number.isSafeInteger(schemaVersion) || schemaVersion < 1) return undefined
  if (typeof value.targetMessageId !== 'string' || value.targetMessageId === '') return undefined
  if (typeof value.rootMessageId !== 'string' || value.rootMessageId === '') return undefined
  if (!Number.isSafeInteger(value.version) || value.version < 2) return undefined
  return {
    schemaVersion,
    targetMessageId: value.targetMessageId,
    rootMessageId: value.rootMessageId,
    version: value.version,
  }
}

/**
 * Build metadata for the next prompt revision while keeping all standard JSON fields.
 * @param {unknown} source source of the currently active prompt.
 * @param {string} targetMessageId identity being replaced.
 * @returns {{schemaVersion: number, targetMessageId: string, rootMessageId: string, version: number}} next metadata.
 */
export function nextEditMetadata(source, targetMessageId) {
  const previous = editMetadataOf(source)
  return {
    schemaVersion: 1,
    targetMessageId,
    rootMessageId: previous?.rootMessageId ?? targetMessageId,
    version: previous === undefined ? 2 : previous.version + 1,
  }
}

/**
 * List active human-authored prompts on the current Session surface.
 * @param {{surface: {nodes: readonly number[]}, snapshotEvents(from?: number, to?: number): readonly any[]}} session live Session.
 * @returns {{schemaVersion: number, prompts: {messageId: string, text: string, hasAttachments: boolean, version?: number, rootMessageId?: string, time: number}[]}} versioned prompt list.
 */
export function listActiveUserPrompts(session) {
  const prompts = []
  for (const seq of session.surface.nodes) {
    const event = session.snapshotEvents(seq, seq + 1)[0]
    if (event?.type !== 'user/message' || event.data?.source?.kind !== 'user') continue
    if (typeof event.data.id !== 'string' || event.data.id === '') continue
    const content = Array.isArray(event.data.content) ? event.data.content : []
    const metadata = editMetadataOf(event.data.source)
    prompts.push({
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
    })
  }
  return { schemaVersion: ACTIVE_PROMPT_LIST_SCHEMA_VERSION, prompts }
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
