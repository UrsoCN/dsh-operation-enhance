/** Host half: durable prompt rewind and context-aware side questions for DSH Web. */

import { randomUUID } from 'node:crypto'
import Schema from '@deepseek-ai/schemastery'
import {
  CONFIG_DEFAULTS,
  CONFIG_KEYS,
  CONFIG_LIMITS,
  buildEditedContent,
  nextEditMetadata,
  parseBtwInput,
  parseRewindInput,
} from './contract.js'
import {
  btwContinuationMessage,
  btwHistoryMessages,
  btwRequestMessage,
  chooseReasoningEffort,
  collectBtwAnswer,
  createWakeMessage,
  findActiveUserPrompt,
  normalizeConfig,
  removeWakeMessages,
} from './host-logic.js'
import { operationEnhanceProjection } from './projection.js'

export const name = 'operation-enhance'
export const inject = ['commands', 'llm', 'sessions', 'sessionProjections']

const configObjectSchema = Schema.object({
  btwReasoningEffort: Schema.union([
    Schema.string().min(1).pattern(/\S/u),
    Schema.const(null),
  ]).required(false),
  btwMaxOutputTokens: Schema.number()
    .step(1)
    .min(CONFIG_LIMITS.btwMaxOutputTokens.min)
    .max(CONFIG_LIMITS.btwMaxOutputTokens.max)
    .required(false),
  btwMaxContinuations: Schema.number()
    .step(1)
    .min(CONFIG_LIMITS.btwMaxContinuations.min)
    .max(CONFIG_LIMITS.btwMaxContinuations.max)
    .required(false),
  btwHistoryMaxTurns: Schema.number()
    .step(1)
    .min(CONFIG_LIMITS.btwHistoryMaxTurns.min)
    .max(CONFIG_LIMITS.btwHistoryMaxTurns.max)
    .required(false),
  btwHistoryMaxChars: Schema.number()
    .step(1)
    .min(CONFIG_LIMITS.btwHistoryMaxChars.min)
    .max(CONFIG_LIMITS.btwHistoryMaxChars.max)
    .required(false),
})

/** Loader schema for all supported plugin configuration fields. */
export const Config = Schema.transform(configObjectSchema, value => {
  const unknown = Object.keys(value).filter(key => !CONFIG_KEYS.includes(key))
  if (unknown.length > 0) {
    throw new TypeError(`Unknown operation-enhance config key${unknown.length === 1 ? '' : 's'}: ${unknown.join(', ')}`)
  }
  const numericNull = [
    'btwMaxOutputTokens',
    'btwMaxContinuations',
    'btwHistoryMaxTurns',
    'btwHistoryMaxChars',
  ].find(key => value[key] === null)
  if (numericNull !== undefined) {
    throw new TypeError(`operation-enhance config.${numericNull} cannot be null`)
  }
  const effort = value.btwReasoningEffort === undefined
    ? CONFIG_DEFAULTS.btwReasoningEffort
    : value.btwReasoningEffort
  return {
    btwReasoningEffort: effort === null ? null : effort.trim(),
    btwMaxOutputTokens: value.btwMaxOutputTokens,
    btwMaxContinuations: value.btwMaxContinuations === undefined
      ? CONFIG_LIMITS.btwMaxContinuations.default
      : value.btwMaxContinuations,
    btwHistoryMaxTurns: value.btwHistoryMaxTurns === undefined
      ? CONFIG_LIMITS.btwHistoryMaxTurns.default
      : value.btwHistoryMaxTurns,
    btwHistoryMaxChars: value.btwHistoryMaxChars === undefined
      ? CONFIG_LIMITS.btwHistoryMaxChars.default
      : value.btwHistoryMaxChars,
  }
}).default({})

const REWIND_USAGE = 'Open a user message in the conversation and choose Edit & resend.'
const BTW_USAGE = 'Usage: /btw [--effort <id>] <question>'
const REWIND_IDLE_TIMEOUT_MS = 10_000
const ACTIVE_REWIND_LOCKED = 'Another prompt edit is already in progress for this conversation.'
const EDIT_CANCELLED = 'Prompt edit was cancelled.'
const activeRewinds = new Set()

/**
 * Register the Host commands shared by the Web editor and the `/btw` composer command.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {unknown} rawConfig Loader row configuration.
 */
export async function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig)

  await ctx.sessionProjections.register(operationEnhanceProjection)
  ctx.on('agent/pre-step', async (_payload, next) => removeWakeMessages(await next()))

  ctx.effect(() => ctx.commands.register({
    name: 'rewind',
    description: 'Edit a user message and regenerate the conversation from that point',
    recordInput: false,
    handler: invocation => rewindPrompt(ctx, invocation),
  }), 'operation-enhance: rewind command')

  ctx.effect(() => ctx.commands.register({
    name: 'btw',
    description: 'Ask a side question with the current context and independent reasoning effort',
    input: { hint: '[--effort <id>] <question>' },
    handler: invocation => askBtw(ctx, config, invocation),
  }), 'operation-enhance: btw command')
}

class RewindWaitError extends Error {
  constructor(message) {
    super(message)
    this.name = 'RewindWaitError'
  }
}

/**
 * Wait for an Agent to become quiescent, honoring cancellation and a bounded wait.
 * @param {{whenIdle(): Promise<void>}} agent live Agent.
 * @param {AbortSignal | undefined} signal command cancellation signal.
 * @param {number} [timeoutMs] idle wait timeout.
 * @returns {Promise<void>} resolves when idle.
 */
export function waitForAgentIdle(agent, signal, timeoutMs = REWIND_IDLE_TIMEOUT_MS) {
  if (signal?.aborted) return Promise.reject(new RewindWaitError(EDIT_CANCELLED))
  return new Promise((resolve, reject) => {
    let settled = false
    let timer
    const onAbort = () => finish(new RewindWaitError(EDIT_CANCELLED))
    const cleanup = () => {
      if (timer !== undefined) clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
    const finish = error => {
      if (settled) return
      settled = true
      cleanup()
      if (error === undefined) resolve()
      else reject(error)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    timer = setTimeout(() => {
      finish(new RewindWaitError('Timed out waiting for the conversation to become idle.'))
    }, timeoutMs)
    Promise.resolve()
      .then(() => agent.whenIdle())
      .then(() => { finish() }, error => { finish(error) })
  })
}

/**
 * Replace one active user prompt and every later surface node, then start a fresh turn.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {import('@deepseek-ai/dsh-commands').CommandInvocation} invocation command invocation.
 * @returns {Promise<import('@deepseek-ai/dsh-commands').CommandResult>} command outcome.
 */
async function rewindPrompt(ctx, invocation) {
  let request
  try {
    request = parseRewindInput(invocation.rawInput)
  } catch (error) {
    return { kind: 'error', text: `${messageOf(error)}\n${REWIND_USAGE}` }
  }

  const agent = invocation.agent
  const session = agent.session
  const lockKey = agent.id ?? session
  if (activeRewinds.has(lockKey)) {
    return { kind: 'error', text: ACTIVE_REWIND_LOCKED }
  }
  activeRewinds.add(lockKey)
  try {
    if (invocation.signal.aborted) return { kind: 'error', text: EDIT_CANCELLED }
    if (agent.status === 'running') agent.cancel({ kind: 'user' })
    await waitForAgentIdle(agent, invocation.signal)
    if (invocation.signal.aborted) return { kind: 'error', text: EDIT_CANCELLED }

    return await agent.runMaintenance(async maintenanceSignal => {
      if (invocation.signal.aborted || maintenanceSignal.aborted) {
        return { kind: 'error', text: EDIT_CANCELLED }
      }
      const target = findActiveUserPrompt(session, request.messageId)
      if (target === undefined) {
        return {
          kind: 'error',
          text: 'That message is no longer an active user prompt. Open the conversation and choose another message to edit.',
        }
      }

      const content = buildEditedContent(target.event.data.content, request.text)
      const hasAttachments = target.event.data.content.some(block => (
        typeof block === 'object' && block !== null && (block.type === 'image' || block.type === 'file')
      ))
      if (request.text.trim() === '' && !hasAttachments) {
        return { kind: 'error', text: 'A prompt needs text or at least one attachment.' }
      }

      agent.inbox.clear()
      session.append('user/message', {
        id: randomUUID(),
        role: 'user',
        content,
        source: {
          ...target.event.data.source,
          operationEnhance: nextEditMetadata(target.event.data.source, request.messageId),
        },
      }, {
        surfaceOp: { op: 'replace', startSeq: target.targetSeq, endSeq: target.tailSeq },
        sourceEventSeqs: target.shadowedSeqs,
      })
      await ctx.sessions.flush(session)

      agent.followup(createWakeMessage(randomUUID()))
      return {
        kind: 'success',
        text: 'Prompt replaced. Regenerating the conversation from the edited message.',
      }
    })
  } catch (error) {
    if (error instanceof RewindWaitError) return { kind: 'error', text: error.message }
    return { kind: 'error', text: `Could not edit the prompt: ${messageOf(error)}` }
  } finally {
    activeRewinds.delete(lockKey)
  }
}

/**
 * Answer a side question against the current Session history without waking or steering its Agent.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {ReturnType<typeof normalizeConfig>} config normalized plugin config.
 * @param {import('@deepseek-ai/dsh-commands').CommandInvocation} invocation command invocation.
 * @returns {Promise<import('@deepseek-ai/dsh-commands').CommandResult>} answer or failure.
 */
async function askBtw(ctx, config, invocation) {
  const parsed = parseBtwInput(invocation.rawInput)
  if (parsed.question === '') return { kind: 'error', text: BTW_USAGE }

  const selection = invocation.agent.model.current()
  if (selection === undefined) {
    return { kind: 'error', text: 'Choose a model for this conversation before using /btw.' }
  }

  try {
    const info = await ctx.llm.resolveModelInfo(
      selection.provider,
      selection.model,
      invocation.signal,
    )
    const requested = parsed.requestedEffort ?? config.btwReasoningEffort
    const chosen = chooseReasoningEffort(info.reasoning?.efforts, requested)
    const route = chosen.effort === null ? 'default reasoning' : `${chosen.effort} reasoning`
    const mainHistory = invocation.agent.session.deriveMessages()
    const btwHistory = btwHistoryMessages(invocation.agent.session.snapshotEvents(), {
      maxTurns: config.btwHistoryMaxTurns,
      maxChars: config.btwHistoryMaxChars,
    })
    const messages = [...mainHistory, ...btwHistory, btwRequestMessage(parsed.question)]
    let answerText = ''
    let finish = 'stop'
    let continuations = 0
    while (true) {
      const answer = await collectBtwAnswer(ctx.llm.stream({
        provider: selection.provider,
        model: selection.model,
        ...chosen.effort === null ? {} : { reasoningEffort: chosen.effort },
        ...config.btwMaxOutputTokens === undefined ? {} : { maxTokens: config.btwMaxOutputTokens },
        messages,
        sessionId: invocation.agent.id,
        signal: invocation.signal,
        purpose: 'btw',
      }))
      if (answer.failure !== undefined) return { kind: 'error', text: `BTW failed: ${answer.failure}` }
      answerText += answer.text
      finish = answer.finish ?? 'stop'
      if (finish !== 'max-tokens' || answer.text === '' || continuations >= config.btwMaxContinuations) break
      continuations++
      messages.push({
        id: randomUUID(),
        role: 'assistant',
        source: { kind: 'model', provider: selection.provider, model: selection.model },
        content: [{ type: 'text', text: answer.text }],
      }, btwContinuationMessage())
    }

    if (answerText.trim() === '') {
      return { kind: 'error', text: 'BTW returned no text answer.' }
    }
    const truncated = finish === 'max-tokens'
      ? `\n\n[BTW output is still truncated after ${continuations} continuation${continuations === 1 ? '' : 's'}.]`
      : ''
    const prefix = `BTW (${route})`
    return {
      kind: 'success',
      text: chosen.note === undefined
        ? `${prefix}\n\n${answerText}${truncated}`
        : `${prefix}\n\n${chosen.note}\n\n${answerText}${truncated}`,
    }
  } catch (error) {
    if (invocation.signal.aborted) return { kind: 'error', text: 'BTW was stopped.' }
    return { kind: 'error', text: `BTW failed: ${messageOf(error)}` }
  }
}

/** Convert arbitrary errors to a bounded one-line command message. */
function messageOf(error) {
  const message = error instanceof Error ? error.message : String(error)
  return message.length <= 800 ? message : `${message.slice(0, 799)}…`
}
