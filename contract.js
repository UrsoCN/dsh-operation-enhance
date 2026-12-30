/** Shared Host contract for prompt metadata, commands, and plugin config. */

export const PROMPT_METADATA_SCHEMA_VERSION = 1
export const PROJECTION_SCHEMA_VERSION = 1

/** Every supported Config key, shared by Loader schema and runtime normalization. */
export const CONFIG_KEYS = Object.freeze([
  'btwReasoningEffort',
  'btwMaxOutputTokens',
  'btwMaxContinuations',
  'btwHistoryMaxTurns',
  'btwHistoryMaxChars',
])

/** Defaults shared by the Loader schema and runtime normalization. */
export const CONFIG_DEFAULTS = Object.freeze({
  btwReasoningEffort: 'low',
  btwMaxContinuations: 2,
  btwHistoryMaxTurns: 8,
  btwHistoryMaxChars: 12000,
})

/** Numeric bounds and defaults shared by the Loader schema and runtime normalization. */
export const CONFIG_LIMITS = Object.freeze({
  btwMaxOutputTokens: Object.freeze({ min: 1, max: Number.MAX_SAFE_INTEGER }),
  btwMaxContinuations: Object.freeze({ min: 0, max: 8, default: CONFIG_DEFAULTS.btwMaxContinuations }),
  btwHistoryMaxTurns: Object.freeze({ min: 0, max: 64, default: CONFIG_DEFAULTS.btwHistoryMaxTurns }),
  btwHistoryMaxChars: Object.freeze({ min: 0, max: 200000, default: CONFIG_DEFAULTS.btwHistoryMaxChars }),
})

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
 * Read operation-enhance revision metadata from a durable user-message source.
 * @param {unknown} source message source.
 * @returns {{schemaVersion: number, targetMessageId: string, rootMessageId: string, version: number} | undefined} valid metadata.
 */
export function editMetadataOf(source) {
  if (typeof source !== 'object' || source === null || Array.isArray(source)) return undefined
  const value = source.operationEnhance
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const schemaVersion = value.schemaVersion === undefined
    ? PROMPT_METADATA_SCHEMA_VERSION
    : value.schemaVersion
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
    schemaVersion: PROMPT_METADATA_SCHEMA_VERSION,
    targetMessageId,
    rootMessageId: previous?.rootMessageId ?? targetMessageId,
    version: previous === undefined ? 2 : previous.version + 1,
  }
}
