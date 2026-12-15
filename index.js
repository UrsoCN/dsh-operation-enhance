/** Host half: durable prompt rewind and context-aware side questions for DSH Web. */

import { randomUUID } from 'node:crypto'
import {
  btwContinuationMessage,
  btwHistoryMessages,
  btwRequestMessage,
  btwSubagentLabel,
  buildEditedContent,
  chooseReasoningEffort,
  collectBtwAnswer,
  findActiveUserPrompt,
  formatBtwSubagentResult,
  nextEditMetadata,
  normalizeConfig,
  parseBtwInput,
  parseRewindInput,
} from './host-logic.js'

export const name = 'operation-enhance'
export const inject = ['commands', 'llm', 'sessions']

const REWIND_USAGE = 'Open a user message in the conversation and choose Edit & resend.'
const BTW_USAGE = 'Usage: /btw [--effort <id>] <question>'
const activeRewinds = new Set()

/**
 * Register the Host commands shared by the Web editor and the `/btw` composer command.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {unknown} rawConfig Loader row configuration.
 */
export function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig)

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
    return { kind: 'error', text: 'Another prompt edit is already in progress for this conversation.' }
  }
  activeRewinds.add(lockKey)
  try {
    if (agent.status === 'running') {
      agent.cancel({ kind: 'user' })
      await agent.whenIdle()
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

    agent.followup({
      id: randomUUID(),
      role: 'user',
      content: [],
      source: { kind: 'user' },
    })
    return {
      kind: 'success',
      text: 'Prompt replaced. Regenerating the conversation from the edited message.',
    }
  } catch (error) {
    return { kind: 'error', text: `Could not edit the prompt: ${messageOf(error)}` }
  } finally {
    activeRewinds.delete(lockKey)
  }
}

/**
 * Answer a side question against the current Session history without waking or steering its Agent.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {{btwReasoningEffort: string | null, btwMaxOutputTokens: number | undefined}} config normalized plugin config.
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
    const subagents = ctx.get('subagents')
    if (typeof subagents?.startActivation === 'function') {
      try {
        const activation = await subagents.startActivation({
          provider: 'fork',
          label: btwSubagentLabel(parsed.question),
          prompt: btwRequestMessage(parsed.question).content,
          parent: invocation.agent,
          signal: invocation.signal,
          delivery: 'caller',
          agentOptions: {
            ...chosen.effort === null ? {} : { reasoningEffort: chosen.effort },
            ...config.btwMaxOutputTokens === undefined ? {} : { maxTokens: config.btwMaxOutputTokens },
          },
        })
        activation.result.catch(() => {})
        return {
          kind: 'success',
          text: formatBtwSubagentResult(activation.childId, route, chosen.note),
        }
      } catch (error) {
        if (invocation.signal.aborted) return { kind: 'error', text: 'BTW was stopped.' }
      }
    }
    const mainHistory = invocation.agent.session.deriveMessages()
    const btwHistory = btwHistoryMessages(invocation.agent.session.snapshotEvents())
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
        toolHistory: invocation.agent.session.toolHistory(),
        sessionId: invocation.agent.id,
        signal: invocation.signal,
        purpose: 'btw',
      }))
      if (answer.failure !== undefined) return { kind: 'error', text: `BTW failed: ${answer.failure}` }
      answerText += answer.text
      finish = answer.finish ?? 'stop'
      if (finish !== 'max-tokens' || continuations >= config.btwMaxContinuations) break
      continuations++
      messages.push({
        id: randomUUID(),
        role: 'assistant',
        source: { kind: 'model', provider: selection.provider, model: selection.model },
        content: [{ type: 'text', text: answer.text }],
      }, btwContinuationMessage())
    }

    if (answerText === '') {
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
