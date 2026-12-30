window.__ModuleLoader__.load({
  id: '@local/dsh-operation-enhance',
  factory(require) {
    const React = require('react')
    const {
      Fragment,
      createElement: h,
      useEffect,
      useMemo,
      useRef,
      useState,
      useSyncExternalStore,
    } = React

    const NS = 'operationEnhance'
    const PROMPT_METADATA_SCHEMA_VERSION = 1
    const PROJECTION_SCHEMA_VERSION = 1
    const zh = {
      'edit.open': '编辑提示词',
      'edit.revision': '修订 {version}',
      'picker.title': '编辑提示词',
      'picker.close': '关闭',
      'picker.empty': '当前会话没有可编辑的用户提示词。',
      'picker.inactiveTarget': '该提示词已不在当前活动 surface 上，请选择其他活动提示词。',
      'picker.list': '当前活动提示词',
      'picker.editor': '提示词内容',
      'picker.placeholder': '编辑提示词…',
      'picker.attachments': '包含附件',
      'picker.attachmentOnly': '该提示词包含附件，可以留空文本。',
      'picker.submit': '重新发送',
      'picker.saving': '正在重发…',
      'picker.failed': '无法重发',
      'picker.warning': '重发会停止当前回复，清空待发送和 steering 消息，并替换该消息之后的上下文。',
      'reply.launcher': '回复助手',
      'reply.title': '回复助手',
      'reply.generate': '生成回复',
      'reply.enhance': '润色提示词',
      'reply.close': '关闭',
      'reply.result': '可编辑草稿',
      'reply.placeholder': '生成或润色后的文本会显示在这里。',
      'reply.emptyDraft': '请先在输入框中写入草稿，再使用润色。',
      'reply.loading': '正在处理…',
      'reply.failed': '回复助手失败',
      'reply.apply': '应用到输入框',
      'reply.applyHint': '应用会替换当前输入框草稿，不会自动发送。',
      'btw.sidebarTitle': 'BTW 旁支问答',
      'btw.open': '打开 BTW 旁支问答',
      'btw.launcher': 'BTW',
      'btw.empty': '还没有 /btw 旁支提问。',
      'btw.thinking': '正在结合当前上下文回答…',
      'btw.failed': '旁支提问失败',
      'btw.editQuestion': '将此问题放回输入框',
      'btw.truncated': '输出仍受 token 上限限制，可能未完整结束。',
      'btw.placeholder': '输入 BTW 问题，或输入 /btw …',
      'btw.send': '发送 BTW 问题',
      'btw.legacyUnavailable': '旧版子会话记录已不可用。',
    }
    const en = {
      'edit.open': 'Edit prompt',
      'edit.revision': 'Revision {version}',
      'picker.title': 'Edit prompt',
      'picker.close': 'Close',
      'picker.empty': 'No editable user prompt is active in this conversation.',
      'picker.inactiveTarget': 'That prompt is no longer on the active surface. Choose another active prompt.',
      'picker.list': 'Active prompts',
      'picker.editor': 'Prompt content',
      'picker.placeholder': 'Edit prompt…',
      'picker.attachments': 'Includes attachments',
      'picker.attachmentOnly': 'This prompt includes attachments, so its text can be empty.',
      'picker.submit': 'Send',
      'picker.saving': 'Sending…',
      'picker.failed': 'Could not resend',
      'picker.warning': 'Resending stops the current response, clears queued and steering messages, and replaces context after that message.',
      'reply.launcher': 'Reply assistant',
      'reply.title': 'Reply assistant',
      'reply.generate': 'Generate reply',
      'reply.enhance': 'Enhance prompt',
      'reply.close': 'Close',
      'reply.result': 'Editable draft',
      'reply.placeholder': 'Generated or enhanced text appears here.',
      'reply.emptyDraft': 'Write a draft in the composer before enhancing.',
      'reply.loading': 'Working…',
      'reply.failed': 'Reply assistant failed',
      'reply.apply': 'Apply to composer',
      'reply.applyHint': 'Applying replaces the current draft. Nothing is sent.',
      'btw.sidebarTitle': 'BTW side questions',
      'btw.open': 'Open BTW side questions',
      'btw.launcher': 'BTW',
      'btw.empty': 'No /btw side questions yet.',
      'btw.thinking': 'Answering from the current context…',
      'btw.failed': 'Side question failed',
      'btw.editQuestion': 'Put this question back in the input',
      'btw.truncated': 'Output may still be incomplete because it reached the token limit.',
      'btw.placeholder': 'Ask a BTW question, or type /btw …',
      'btw.send': 'Send BTW question',
      'btw.legacyUnavailable': 'This legacy child-session record is unavailable.',
    }

    const STYLE = `
      .oe-edited-row { display:flex; flex-direction:column; align-items:flex-end; gap:6px; min-width:0; }
      .oe-user-before { align-self:stretch; min-width:0; }
      .oe-edited-meta { display:flex; align-items:center; justify-content:flex-end; gap:8px; min-height:24px; color:var(--dsw-alias-label-secondary); }
      .oe-revision-badge { border:1px solid var(--dsw-alias-border-l1); border-radius:4px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); font-size:11px; line-height:18px; padding:1px 6px; white-space:nowrap; }
      .oe-text-button { appearance:none; border:0; border-radius:4px; background:transparent; color:var(--dsw-alias-brand-primary); cursor:pointer; font:inherit; font-size:12px; line-height:18px; padding:2px 5px; }
      .oe-text-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
      .oe-text-button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
      .oe-text-button:disabled { color:var(--dsw-alias-label-secondary); cursor:default; opacity:0.55; }
      .oe-tool-button { appearance:none; border:1px solid var(--dsw-alias-border-l2); border-radius:6px; background:transparent; color:var(--dsw-alias-label-primary); cursor:pointer; font:inherit; font-size:12px; line-height:18px; padding:3px 8px; white-space:nowrap; }
      .oe-tool-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
      .oe-tool-button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
      .oe-tool-button:disabled { cursor:default; opacity:0.55; }
      .oe-picker-layer { position:absolute; left:0; right:0; bottom:calc(100% + 10px); z-index:30; display:flex; justify-content:center; pointer-events:none; }
      .oe-picker { box-sizing:border-box; pointer-events:auto; display:flex; flex-direction:column; width:min(680px, calc(100% - 24px)); max-height:min(520px, 70vh); overflow:hidden; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary); box-shadow:0 14px 36px color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); }
      .oe-picker-header { flex:none; display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:1px solid var(--dsw-alias-border-l1); padding:10px 12px; }
      .oe-picker-title { margin:0; font-size:14px; font-weight:600; line-height:20px; }
      .oe-picker-list { flex:1 1 auto; min-height:0; max-height:190px; overflow-y:auto; overscroll-behavior:contain; padding:6px; }
      .oe-picker-item { box-sizing:border-box; display:flex; align-items:center; justify-content:space-between; gap:10px; width:100%; border:1px solid transparent; border-radius:6px; background:transparent; color:inherit; cursor:pointer; font:inherit; padding:7px 8px; text-align:left; }
      .oe-picker-item:hover { background:var(--dsw-alias-bg-layer-1); }
      .oe-picker-item[data-selected] { border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-bg-layer-1); }
      .oe-picker-item:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
      .oe-picker-item-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; line-height:19px; }
      .oe-picker-item-meta { flex:none; display:inline-flex; align-items:center; gap:6px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:18px; }
      .oe-picker-empty { color:var(--dsw-alias-label-secondary); font-size:13px; line-height:20px; padding:14px 12px; }
      .oe-picker-editor { flex:none; display:flex; flex-direction:column; gap:6px; border-top:1px solid var(--dsw-alias-border-l1); padding:10px 12px; }
      .oe-picker-label { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; }
      .oe-picker-textarea { box-sizing:border-box; width:100%; min-height:88px; max-height:180px; resize:vertical; border:1px solid var(--dsw-alias-border-l2); border-radius:6px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; line-height:20px; outline:none; padding:8px 10px; }
      .oe-picker-textarea:focus { border-color:var(--dsw-alias-brand-primary); }
      .oe-picker-textarea::placeholder { color:var(--dsw-alias-label-secondary); }
      .oe-picker-hint { color:var(--dsw-alias-label-secondary); font-size:11px; line-height:17px; }
      .oe-picker-error { color:var(--dsw-alias-state-error-primary); font-size:12px; line-height:18px; white-space:pre-wrap; }
      .oe-picker-footer { flex:none; display:flex; align-items:center; justify-content:space-between; gap:12px; border-top:1px solid var(--dsw-alias-border-l1); padding:9px 12px; }
      .oe-picker-actions { flex:none; display:inline-flex; align-items:center; gap:6px; }
      .oe-sidebar-btw { display:flex; flex-direction:column; height:100%; min-height:0; color:var(--dsw-alias-label-primary); }
      .oe-sidebar-scroll { display:flex; flex:1 1 auto; flex-direction:column; gap:12px; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:14px; }
      .oe-sidebar-empty { color:var(--dsw-alias-label-secondary); font-size:13px; line-height:20px; padding:16px 4px; }
      .oe-sidebar-thread { border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-layer-1); padding:12px; }
      .oe-sidebar-question { margin:0; font-size:14px; font-weight:600; line-height:21px; white-space:pre-wrap; overflow-wrap:anywhere; }
      .oe-sidebar-meta { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:18px; }
      .oe-sidebar-question-actions { display:inline-flex; margin:-6px -6px -6px 0; }
      .oe-sidebar-answer { margin:10px 0 0; font-size:14px; line-height:22px; overflow-wrap:anywhere; }
      .oe-sidebar-answer p { margin:0 0 8px; white-space:pre-wrap; }
      .oe-sidebar-answer p:last-child { margin-bottom:0; }
      .oe-sidebar-running { color:var(--dsw-alias-label-secondary); font-size:13px; line-height:20px; margin-top:8px; }
      .oe-sidebar-error { color:var(--dsw-alias-state-error-primary); font-size:13px; line-height:20px; margin-top:8px; white-space:pre-wrap; }
      .oe-sidebar-legacy { color:var(--dsw-alias-label-secondary); font-size:13px; line-height:20px; margin-top:8px; }
      .oe-sidebar-compose { flex:none; border-top:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); padding:10px 12px 12px; }
      .oe-sidebar-input { box-sizing:border-box; width:100%; min-height:54px; max-height:180px; resize:vertical; border:1px solid var(--dsw-alias-border-l2); border-radius:8px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; line-height:20px; outline:none; padding:8px 10px; }
      .oe-sidebar-input:focus { border-color:var(--dsw-alias-brand-primary); }
      .oe-sidebar-input::placeholder { color:var(--dsw-alias-label-secondary); }
      .oe-sidebar-compose-actions { display:flex; align-items:center; justify-content:flex-end; gap:8px; margin-top:6px; }
      .oe-sidebar-hint { color:var(--dsw-alias-label-secondary); font-size:11px; }
      @media (max-width: 640px) {
        .oe-picker { width:calc(100% - 16px); max-height:min(480px, 68vh); }
        .oe-picker-footer { align-items:flex-start; flex-direction:column; }
      }
    `

    function Styles() {
      return h('style', { 'data-operation-enhance': '' }, STYLE)
    }

    const PROMPT_EDIT_KIND = 'operation-enhance-prompt'
    const BTW_TAB_ID = '@local/dsh-operation-enhance/btw'
    const BTW_TAB_KIND = 'operation-enhance-btw'
    const EMPTY_BTW_SOURCE = {
      getSnapshot: () => undefined,
      subscribe: () => () => {},
    }
    const EMPTY_PROMPTS = []

    function createPickerStore() {
      let state = {
        open: false,
        sessionId: undefined,
        targetMessageId: undefined,
        targetRootMessageId: undefined,
      }
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      return {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        open(sessionId, targetMessageId, targetRootMessageId) {
          const next = { open: true, sessionId, targetMessageId, targetRootMessageId }
          if (state.open === next.open
            && state.sessionId === next.sessionId
            && state.targetMessageId === next.targetMessageId
            && state.targetRootMessageId === next.targetRootMessageId) return
          state = next
          emit()
        },
        close() {
          if (!state.open) return
          state = {
            open: false,
            sessionId: undefined,
            targetMessageId: undefined,
            targetRootMessageId: undefined,
          }
          emit()
        },
      }
    }

    function createReplyAssistantStore() {
      let state = { open: false, sessionId: undefined, nonce: 0 }
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      return {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        open(sessionId) {
          if (state.open && state.sessionId === sessionId) return
          state = { open: true, sessionId, nonce: state.nonce + 1 }
          emit()
        },
        close() {
          if (!state.open) return
          state = { open: false, sessionId: undefined, nonce: state.nonce + 1 }
          emit()
        },
      }
    }

    function replyCommandLine(kind, draft) {
      if (kind === 'generate') return '/reply-generate'
      if (kind === 'enhance') return `/reply-enhance ${draft}`
      throw new Error(`Unknown reply assistant action: ${String(kind)}`)
    }

    function interpretReplyCommandResult(response) {
      if (response?.ok !== true) {
        const error = response?.error
        return {
          ok: false,
          error: error === undefined
            ? 'The command failed.'
            : `${error.message} (${error.code})`,
        }
      }
      const result = response.value?.result
      if (result === undefined) return { ok: false, error: 'The reply command is unavailable.' }
      if (result.kind === 'error') return { ok: false, error: result.text ?? 'The reply command failed.' }
      if (result.kind !== 'success' || typeof result.text !== 'string' || result.text.trim() === '') {
        return { ok: false, error: 'The reply command returned no text.' }
      }
      return { ok: true, text: result.text }
    }

    function isReplyRequestCurrent(replyState, sessionId, nonce) {
      return replyState.open && replyState.sessionId === sessionId && replyState.nonce === nonce
    }

    function applyReplyDraft(inputActions, result) {
      if (inputActions === undefined || typeof inputActions.setDraft !== 'function') return false
      if (typeof result !== 'string' || result.trim() === '') return false
      inputActions.setDraft(result)
      return true
    }

    function initialReplyActionState() {
      return { result: '', loading: false, error: undefined }
    }

    function transitionReplyAction(state, event) {
      if (event?.type === 'reset') return initialReplyActionState()
      if (event?.type === 'start') {
        return { result: '', loading: true, error: undefined }
      }
      if (event?.type === 'edit') {
        return { ...state, result: event.text, error: undefined }
      }
      if (event?.type === 'success') {
        return { result: event.text, loading: false, error: undefined }
      }
      if (event?.type === 'failure') {
        return { result: '', loading: false, error: event.error }
      }
      return state
    }

    function TextButton({ label, onClick, disabled = false, className = 'oe-text-button', ariaLabel }) {
      return h('button', {
        type: 'button',
        className,
        disabled,
        'aria-label': ariaLabel,
        onClick,
      }, label)
    }

    function editMetadataOf(source) {
      if (typeof source !== 'object' || source === null || Array.isArray(source)) return undefined
      const value = source.operationEnhance
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
      if (value.schemaVersion !== PROMPT_METADATA_SCHEMA_VERSION) return undefined
      if (typeof value.targetMessageId !== 'string' || value.targetMessageId === '') return undefined
      if (typeof value.rootMessageId !== 'string' || value.rootMessageId === '') return undefined
      if (!Number.isSafeInteger(value.version) || value.version < 2) return undefined
      return {
        schemaVersion: value.schemaVersion,
        targetMessageId: value.targetMessageId,
        rootMessageId: value.rootMessageId,
        version: value.version,
      }
    }

    const promptEditDefinition = {
      kind: PROMPT_EDIT_KIND,
      target: 'chat',
      match(event) {
        if (event.type !== 'user/message') return null
        if (typeof event.surfaceOp !== 'object' || event.surfaceOp === null
          || event.surfaceOp.op !== 'replace') return null
        if (event.data.source?.kind !== 'user') return null
        if (editMetadataOf(event.data.source) === undefined) return null
        return { id: String(event.data.id), role: 'start' }
      },
      start(_context, match) {
        const event = match.event
        if (event.type !== 'user/message') throw new Error('operation-enhance prompt edit requires user/message')
        if (typeof event.surfaceOp !== 'object' || event.surfaceOp === null
          || event.surfaceOp.op !== 'replace') {
          throw new Error('operation-enhance prompt edit requires a replacement surface operation')
        }
        const metadata = editMetadataOf(event.data.source)
        if (metadata === undefined) throw new Error('operation-enhance prompt edit requires revision metadata')
        return {
          kind: PROMPT_EDIT_KIND,
          messageId: event.data.id,
          seq: event.seq,
          time: event.time,
          content: event.data.content,
          source: event.data.source,
          targetMessageId: metadata.targetMessageId,
          rootMessageId: metadata.rootMessageId,
          version: metadata.version,
        }
      },
      update: state => state,
      buildViewNode(context) {
        if (context.state === undefined) return null
        return {
          key: context.key,
          kind: PROMPT_EDIT_KIND,
          id: context.id,
          target: 'chat',
          anchorSeq: context.state.seq,
          location: context.start?.location ?? context.matches[0]?.location ?? { kind: 'unresolved' },
          visibility: 'visible',
          data: context.state,
        }
      },
    }

    function contentData(content) {
      const texts = []
      const attachments = []
      const extraBlocks = []
      for (const block of Array.isArray(content) ? content : []) {
        if (block?.type === 'text' && typeof block.text === 'string') {
          texts.push(block.text)
        } else if (block?.type === 'image' && block.attachment !== undefined) {
          attachments.push({ type: 'image', image: { attachment: block.attachment } })
        } else if (block?.type === 'file' && block.attachment !== undefined) {
          attachments.push({ type: 'file', file: block.attachment })
        } else {
          extraBlocks.push(block)
        }
      }
      return {
        content: {
          text: texts.join(''),
          attachments,
          extraBlocks,
        },
        facts: {},
      }
    }

    function EditedPromptRow({
      node,
      t,
      renderFactorySlot,
      renderSlotChain,
      loadImage,
      openPicker,
    }) {
      const data = node.data
      const prepared = useMemo(() => contentData(data.content), [data.content])
      const source = typeof renderSlotChain === 'function'
        ? h('div', { className: 'oe-user-before' },
          renderSlotChain('conversation.chat.user.before', {
            source: data.source,
            kind: 'user',
          }, { fallback: null }))
        : null
      return h(Fragment, null,
        source,
        h('div', { className: 'oe-edited-row' },
          h('div', { className: 'oe-edited-meta' },
            h('span', { className: 'oe-revision-badge' }, t('edit.revision', { version: data.version })),
            h(TextButton, {
              label: t('edit.open'),
              onClick: () => { openPicker(data.messageId, data.rootMessageId) },
            })),
          renderFactorySlot('conversation.chat.user.content', {
            content: prepared.content,
            loadImage,
            facts: prepared.facts,
            interactive: true,
          })))
    }

    function selectPickerPrompt(prompts, targetMessageId, targetRootMessageId) {
      if (targetMessageId === undefined && targetRootMessageId === undefined) {
        return { selected: prompts[0], inactive: false }
      }
      const direct = targetMessageId === undefined
        ? undefined
        : prompts.find(prompt => prompt.messageId === targetMessageId)
      const related = targetRootMessageId === undefined
        ? undefined
        : prompts.find(prompt => prompt.rootMessageId === targetRootMessageId)
          ?? prompts.find(prompt => prompt.messageId === targetRootMessageId)
      const selected = direct ?? related
      return { selected, inactive: selected === undefined }
    }

    function PromptPicker({ sessionId, useProjection, pickerStore, rewind, t }) {
      const picker = useSyncExternalStore(pickerStore.subscribe, pickerStore.getSnapshot, pickerStore.getSnapshot)
      const open = picker.open && picker.sessionId === sessionId
      const projectedPrompts = useProjection('operationEnhance', value => value?.prompts)
      const prompts = projectedPrompts ?? EMPTY_PROMPTS
      const projectionReady = projectedPrompts !== undefined
      const selection = selectPickerPrompt(
        prompts,
        picker.targetMessageId,
        picker.targetRootMessageId,
      )
      const [selectedId, setSelectedId] = useState()
      const [draft, setDraft] = useState('')
      const [saving, setSaving] = useState(false)
      const [error, setError] = useState()
      const initialized = useRef()
      const input = useRef(null)

      useEffect(() => {
        if (!open) {
          initialized.current = undefined
          setSelectedId(undefined)
          setDraft('')
          setSaving(false)
          setError(undefined)
          return
        }
        if (!projectionReady) return
        const targetKey = `${picker.targetMessageId ?? ''}\u0000${picker.targetRootMessageId ?? ''}`
        if (initialized.current === targetKey) return
        const nextSelection = selectPickerPrompt(
          prompts,
          picker.targetMessageId,
          picker.targetRootMessageId,
        )
        initialized.current = targetKey
        setSelectedId(nextSelection.selected?.messageId)
        setDraft(nextSelection.selected?.text ?? '')
        setError(undefined)
      }, [open, projectionReady, picker.targetMessageId, picker.targetRootMessageId, prompts])

      useEffect(() => {
        if (!open || selectedId === undefined) return
        input.current?.focus()
      }, [open, selectedId])

      if (!open) return null

      const selected = prompts.find(prompt => prompt.messageId === selectedId)
      const inactiveTarget = projectionReady && selection.inactive && selectedId === undefined
      const canSubmit = selected !== undefined
        && !saving
        && (draft.trim() !== '' || selected.hasAttachments)

      const close = () => { pickerStore.close() }
      const select = prompt => {
        setSelectedId(prompt.messageId)
        setDraft(prompt.text)
        setError(undefined)
      }
      const submit = async () => {
        if (!canSubmit) return
        setSaving(true)
        setError(undefined)
        let failure
        try {
          failure = await rewind(selected.messageId, draft)
        } catch (cause) {
          failure = cause instanceof Error ? cause.message : String(cause)
        }
        if (failure === undefined) pickerStore.close()
        else {
          setError(failure)
          setSaving(false)
        }
      }
      const onKeyDown = event => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        close()
      }

      return h('div', { className: 'oe-picker-layer', onKeyDown },
        h('section', {
          className: 'oe-picker',
          role: 'dialog',
          'aria-modal': 'false',
          'aria-label': t('picker.title'),
        },
          h('div', { className: 'oe-picker-header' },
            h('h2', { className: 'oe-picker-title' }, t('picker.title')),
            h(TextButton, { label: t('picker.close'), onClick: close })),
          prompts.length === 0
            ? inactiveTarget ? null : h('div', { className: 'oe-picker-empty' }, t('picker.empty'))
            : h('div', { className: 'oe-picker-list', 'aria-label': t('picker.list') },
              prompts.map(prompt => h('button', {
                key: prompt.messageId,
                type: 'button',
                className: 'oe-picker-item',
                'data-selected': selectedId === prompt.messageId ? '' : undefined,
                'aria-pressed': selectedId === prompt.messageId,
                onClick: () => { select(prompt) },
              },
                h('span', { className: 'oe-picker-item-text' }, prompt.text.trim() === '' ? t('picker.placeholder') : prompt.text),
                h('span', { className: 'oe-picker-item-meta' },
                  prompt.version === undefined ? null : h('span', { className: 'oe-revision-badge' }, t('edit.revision', { version: prompt.version })),
                  prompt.hasAttachments ? h('span', null, t('picker.attachments')) : null)))),
          inactiveTarget
            ? h('div', { className: 'oe-picker-empty', role: 'status' }, t('picker.inactiveTarget'))
            : null,
          selected === undefined
            ? null
            : h(Fragment, null,
              h('label', { className: 'oe-picker-editor' },
                h('span', { className: 'oe-picker-label' }, t('picker.editor')),
                h('textarea', {
                  ref: input,
                  className: 'oe-picker-textarea',
                  rows: 4,
                  value: draft,
                  disabled: saving,
                  placeholder: t('picker.placeholder'),
                  'aria-label': t('picker.editor'),
                  onChange: event => { setDraft(event.currentTarget.value) },
                }),
                selected.hasAttachments
                  ? h('span', { className: 'oe-picker-hint' }, t('picker.attachmentOnly'))
                  : null,
                error === undefined
                  ? null
                  : h('div', { className: 'oe-picker-error', role: 'alert' }, `${t('picker.failed')}: ${error}`)),
              h('div', { className: 'oe-picker-footer' },
                h('span', { className: 'oe-picker-hint' }, t('picker.warning')),
                h('div', { className: 'oe-picker-actions' },
                  h(TextButton, { label: t('picker.close'), onClick: close, disabled: saving }),
                  h(TextButton, {
                    label: saving ? t('picker.saving') : t('picker.submit'),
                    onClick: () => { void submit() },
                    disabled: !canSubmit,
                  }))))))
    }

    function ReplyAssistantPanel({
      sessionId,
      useInput,
      inputActions,
      replyStore,
      executeReply,
      t,
    }) {
      const reply = useSyncExternalStore(replyStore.subscribe, replyStore.getSnapshot, replyStore.getSnapshot)
      const composerDraft = useInput(input => input?.draft ?? '')
      const open = reply.open && reply.sessionId === sessionId
      const [action, setAction] = useState(initialReplyActionState)
      const result = action.result
      const loading = action.loading
      const error = action.error
      const transition = event => {
        setAction(previous => transitionReplyAction(previous, event))
      }

      useEffect(() => {
        if (!open) return
        setAction(initialReplyActionState())
      }, [open, reply.nonce, sessionId])

      useEffect(() => () => {
        const current = replyStore.getSnapshot()
        if (current.sessionId === sessionId) replyStore.close()
      }, [replyStore, sessionId])

      const run = async kind => {
        if (loading) return
        if (kind === 'enhance' && composerDraft.trim() === '') {
          transition({ type: 'failure', error: t('reply.emptyDraft') })
          return
        }
        const requestNonce = replyStore.getSnapshot().nonce
        const line = replyCommandLine(kind, composerDraft)
        transition({ type: 'start' })
        let outcome
        try {
          outcome = await executeReply(line)
        } catch (cause) {
          outcome = {
            ok: false,
            error: cause instanceof Error ? cause.message : String(cause),
          }
        }
        if (!isReplyRequestCurrent(replyStore.getSnapshot(), sessionId, requestNonce)) return
        if (!outcome.ok) {
          transition({ type: 'failure', error: `${t('reply.failed')}: ${outcome.error}` })
          return
        }
        transition({ type: 'success', text: outcome.text })
      }

      const apply = () => {
        if (loading || result.trim() === '') return
        if (!applyReplyDraft(inputActions, result)) {
          transition({ type: 'failure', error: t('reply.failed') })
          return
        }
        setAction(initialReplyActionState())
        replyStore.close()
      }

      const close = () => {
        setAction(initialReplyActionState())
        replyStore.close()
      }
      const onKeyDown = event => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        close()
      }

      if (!open) return null
      return h('div', { className: 'oe-picker-layer', onKeyDown },
        h('section', {
          className: 'oe-picker',
          role: 'dialog',
          'aria-modal': 'false',
          'aria-label': t('reply.title'),
        },
          h('div', { className: 'oe-picker-header' },
            h('h2', { className: 'oe-picker-title' }, t('reply.title')),
            h(TextButton, { label: t('reply.close'), onClick: close })),
          h('div', { className: 'oe-picker-editor' },
            h('div', { className: 'oe-picker-actions' },
              h(TextButton, {
                label: t('reply.generate'),
                onClick: () => { void run('generate') },
                disabled: loading,
              }),
              h(TextButton, {
                label: t('reply.enhance'),
                onClick: () => { void run('enhance') },
                disabled: loading,
              })),
            loading
              ? h('div', { className: 'oe-picker-hint', role: 'status' }, t('reply.loading'))
              : null,
            error === undefined
              ? null
              : h('div', { className: 'oe-picker-error', role: 'alert' }, error),
            h('label', { className: 'oe-picker-label' }, t('reply.result')),
            h('textarea', {
              className: 'oe-picker-textarea',
              rows: 5,
              value: result,
              disabled: loading,
              placeholder: t('reply.placeholder'),
              'aria-label': t('reply.result'),
              onChange: event => {
                transition({ type: 'edit', text: event.currentTarget.value })
              },
            })),
          h('div', { className: 'oe-picker-footer' },
            h('span', { className: 'oe-picker-hint' }, t('reply.applyHint')),
            h('div', { className: 'oe-picker-actions' },
              h(TextButton, { label: t('reply.close'), onClick: close }),
              h(TextButton, {
                label: t('reply.apply'),
                onClick: apply,
                disabled: loading || result.trim() === '',
              })))))
    }

    function ReplyAssistantLauncher({ open, t }) {
      return h(TextButton, {
        label: t('reply.launcher'),
        ariaLabel: t('reply.title'),
        className: 'oe-tool-button',
        onClick: open,
      })
    }

    function EditLauncher({ open, t }) {
      return h(TextButton, {
        label: t('edit.open'),
        ariaLabel: t('edit.open'),
        className: 'oe-tool-button',
        onClick: open,
      })
    }

    function BtwLauncher({ open, t }) {
      return h(TextButton, {
        label: t('btw.launcher'),
        ariaLabel: t('btw.open'),
        className: 'oe-tool-button',
        onClick: open,
      })
    }

    function BtwCommandAutoOpen({ node, open }) {
      const opened = useRef(false)
      useEffect(() => {
        if (opened.current || node?.data?.outcome !== null) return
        opened.current = true
        open()
      }, [node, open])
      return null
    }

    function btwQuestion(args) {
      let text = String(args ?? '').trim()
      const flag = /^--effort(?:=|\s+)(\S+)(?:\s+|$)/u.exec(text)
      if (flag !== null) text = text.slice(flag[0].length).trim()
      return text
    }

    function btwAnswer(text) {
      return String(text ?? '').replace(/^BTW \([^)]+\)\n\n/u, '')
    }

    function isLegacyBtwResult(text) {
      return /^BTW \([^)\n]+\) \[btw-session:[^\]\s]+\](?:\s|$)/u.test(String(text ?? ''))
    }

    function inlineMarkdown(text) {
      const result = []
      const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/gu
      let offset = 0
      for (const match of text.matchAll(pattern)) {
        if (match.index > offset) result.push(text.slice(offset, match.index))
        const token = match[0]
        if (token.startsWith('**')) result.push(h('strong', { key: match.index }, token.slice(2, -2)))
        else result.push(h('code', { key: match.index }, token.slice(1, -1)))
        offset = match.index + token.length
      }
      if (offset < text.length) result.push(text.slice(offset))
      return result
    }

    function BtwMarkdown({ text }) {
      return h('div', { className: 'oe-sidebar-answer' },
        text.split(/\n{2,}/u).map((paragraph, index) => h('p', { key: index }, inlineMarkdown(paragraph))))
    }

    function BtwSidebarBody({ source, send, t }) {
      const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
      const [draft, setDraft] = useState('')
      const [pending, setPending] = useState()
      const [sending, setSending] = useState(false)
      const [error, setError] = useState()
      const scroll = useRef(null)
      const input = useRef(null)
      const entries = useMemo(() => {
        if (snapshot === undefined) return []
        return [...snapshot.nodes.values()]
          .filter(node => node.kind === 'command' && node.data.name === 'btw')
          .sort((left, right) => left.data.seq - right.data.seq)
      }, [snapshot])
      useEffect(() => {
        const node = scroll.current
        if (node !== null) node.scrollTop = node.scrollHeight
      }, [entries.length, pending, error])
      const submit = async () => {
        const question = draft.trim().replace(/^\/btw(?:\s+|$)/u, '').trim()
        if (question === '' || sending) return
        setSending(true)
        setPending({ question, afterSeq: entries.at(-1)?.data.seq ?? -1 })
        setError(undefined)
        setDraft('')
        let failure
        try {
          failure = await send(question)
        } catch (cause) {
          failure = cause instanceof Error ? cause.message : String(cause)
        }
        setPending(undefined)
        setSending(false)
        if (failure !== undefined) {
          setError(failure)
          setDraft(question)
        }
      }
      const onKeyDown = event => {
        const composing = event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229
        if (event.key !== 'Enter' || event.shiftKey || composing) return
        event.preventDefault()
        void submit()
      }
      const edit = question => {
        setDraft(question)
        setError(undefined)
        window.setTimeout(() => input.current?.focus(), 0)
      }
      const pendingVisible = pending !== undefined && !entries.some(node => (
        node.data.seq > pending.afterSeq && btwQuestion(node.data.args) === pending.question
      ))
      return h('div', { className: 'oe-sidebar-btw' },
        h('div', { className: 'oe-sidebar-scroll', ref: scroll },
          entries.length === 0 && pending === undefined
            ? h('div', { className: 'oe-sidebar-empty' }, t('btw.empty'))
            : entries.map(node => {
              const question = btwQuestion(node.data.args)
              const outcome = node.data.outcome
              const legacy = outcome?.kind === 'success' && isLegacyBtwResult(outcome.text)
              const answer = outcome?.kind === 'success' ? btwAnswer(outcome.text) : ''
              const truncated = answer.includes('[BTW output is still truncated')
              return h('section', {
                className: 'oe-sidebar-thread',
                key: node.key,
              },
                h('div', { className: 'oe-sidebar-meta' },
                  'BTW',
                  h('span', { className: 'oe-sidebar-question-actions' },
                    h(TextButton, {
                      label: t('btw.editQuestion'),
                      onClick: () => { edit(question) },
                    }))),
                h('p', { className: 'oe-sidebar-question' }, question),
                outcome === null
                  ? h('div', { className: 'oe-sidebar-running', role: 'status' }, t('btw.thinking'))
                  : outcome.kind === 'error'
                    ? h('div', { className: 'oe-sidebar-error', role: 'alert' }, outcome.text ?? t('btw.failed'))
                    : legacy
                      ? h('div', { className: 'oe-sidebar-legacy' }, t('btw.legacyUnavailable'))
                      : h(Fragment, null,
                        h(BtwMarkdown, { text: answer }),
                        truncated ? h('div', { className: 'oe-sidebar-error' }, t('btw.truncated')) : null))
            }),
          pendingVisible
            ? h('section', { className: 'oe-sidebar-thread' },
              h('div', { className: 'oe-sidebar-meta' }, 'BTW'),
              h('p', { className: 'oe-sidebar-question' }, pending.question),
              h('div', { className: 'oe-sidebar-running', role: 'status' }, t('btw.thinking')))
            : null),
        h('div', { className: 'oe-sidebar-compose' },
          error === undefined
            ? null
            : h('div', { className: 'oe-sidebar-error', role: 'alert' }, error),
          h('textarea', {
            ref: input,
            className: 'oe-sidebar-input',
            rows: 2,
            value: draft,
            disabled: sending,
            placeholder: t('btw.placeholder'),
            'aria-label': t('btw.placeholder'),
            onChange: event => { setDraft(event.currentTarget.value) },
            onKeyDown,
          }),
          h('div', { className: 'oe-sidebar-compose-actions' },
            h('span', { className: 'oe-sidebar-hint' }, 'Enter'),
            h(TextButton, {
              label: sending ? t('btw.thinking') : t('btw.send'),
              disabled: sending || draft.trim() === '',
              onClick: () => { void submit() },
            }))))
    }

    return {
      inject: ['slots', 'locale'],
      contract: {
        promptMetadataSchemaVersion: PROMPT_METADATA_SCHEMA_VERSION,
        projectionSchemaVersion: PROJECTION_SCHEMA_VERSION,
      },
      pickerSelection: selectPickerPrompt,
      replyAssistant: {
        commandLine: replyCommandLine,
        interpretResult: interpretReplyCommandResult,
        isRequestCurrent: isReplyRequestCurrent,
        applyDraft: applyReplyDraft,
        initialActionState: initialReplyActionState,
        transitionAction: transitionReplyAction,
        createStore: createReplyAssistantStore,
      },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'operation-enhance: dictionaries')
        const pickerStore = createPickerStore()
        const replyStore = createReplyAssistantStore()
        const openPicker = (sessionId, targetMessageId, targetRootMessageId) => {
          replyStore.close()
          pickerStore.open(sessionId, targetMessageId, targetRootMessageId)
        }
        const openReplyAssistant = sessionId => {
          pickerStore.close()
          replyStore.open(sessionId)
        }
        const executeReply = sessionId => async line => {
          const commands = ctx.get('remote.commands')
          if (commands === undefined) return { ok: false, error: 'The command service is unavailable.' }
          try {
            const response = await commands.execute(sessionId, line, [])
            return interpretReplyCommandResult(response)
          } catch (error) {
            return {
              ok: false,
              error: error instanceof Error ? error.message : String(error),
            }
          }
        }
        const uiConversation = ctx.get('uiConversation')
        if (uiConversation !== undefined) {
          ctx.effect(
            () => uiConversation.events.register(promptEditDefinition),
            'operation-enhance: prompt edit conversation definition',
          )
        }
        const rewind = sessionId => async (messageId, text) => {
          const commands = ctx.get('remote.commands')
          if (commands === undefined) return 'The command service is unavailable.'
          const line = `/rewind ${JSON.stringify({ messageId, text })}`
          const result = await commands.execute(sessionId, line, [])
          if (!result.ok) return `${result.error.message} (${result.error.code})`
          if (result.value === undefined) return 'The rewind command is unavailable.'
          return result.value.result.kind === 'error' ? result.value.result.text : undefined
        }
        const tabs = ctx.get('sidebarRightTabs')
        let sidebarReady = tabs !== undefined
        const openBtw = () => {
          if (!sidebarReady) return
          ctx.get('sidebarRight')?.openTab(BTW_TAB_KIND)
        }
        const observeBtwExecuted = (_sessionId, commandName) => {
          if (commandName === 'btw') openBtw()
        }
        if (tabs !== undefined) {
          const t = ctx.locale.bind(NS)
          ctx.effect(() => {
            const disposeTab = tabs.register({
              id: BTW_TAB_ID,
              kind: BTW_TAB_KIND,
              title: () => t('btw.sidebarTitle'),
            })
            const disposeExecuted = ctx.on('command/executed', observeBtwExecuted)
            return () => {
              sidebarReady = false
              disposeExecuted()
              disposeTab()
            }
          }, 'operation-enhance: BTW sidebar tab and command observer')
        } else {
          ctx.inject(['sidebarRightTabs'], scope => {
            const t = ctx.locale.bind(NS)
            scope.effect(() => {
              sidebarReady = true
              const disposeTab = scope.sidebarRightTabs.register({
                id: BTW_TAB_ID,
                kind: BTW_TAB_KIND,
                title: () => t('btw.sidebarTitle'),
              })
              const disposeExecuted = scope.on('command/executed', observeBtwExecuted)
              return () => {
                sidebarReady = false
                disposeExecuted()
                disposeTab()
              }
            }, 'operation-enhance: BTW sidebar tab and command observer')
          })
        }

        ctx.slots.inject('shell.overlay', () => {
          return ctx.slots.register({
            name: 'shell.overlay',
            id: 'operation-enhance.styles',
          }, Styles)
        })

        ctx.slots.inject('conversation.chat.node', () => {
          return ctx.slots.register({
            name: 'conversation.chat.node',
            key: PROMPT_EDIT_KIND,
            locale: NS,
            children: {
              'conversation.chat.user.before': { kind: 'chain', scope: 'session' },
            },
            inject: sessionId => ({
              openPicker: (messageId, rootMessageId) => {
                openPicker(sessionId, messageId, rootMessageId)
              },
            }),
          }, EditedPromptRow)
        })

        ctx.slots.inject('conversation.chat.commandview', () => {
          return [
            ctx.slots.register({
              name: 'conversation.chat.commandview',
              key: 'btw',
              inject: () => ({ open: openBtw }),
            }, BtwCommandAutoOpen),
            ctx.slots.register({
              name: 'conversation.chat.commandview',
              key: 'reply-enhance',
            }, () => null),
            ctx.slots.register({
              name: 'conversation.chat.commandview',
              key: 'reply-generate',
            }, () => null),
            ctx.slots.register({
              name: 'conversation.chat.commandview',
              key: 'rewind',
            }, () => null),
          ]
        })

        ctx.slots.inject('conversation.input.left', () => {
          return [
            ctx.slots.register({
              name: 'conversation.input.left',
              id: 'operation-enhance.edit',
              order: 0,
              locale: NS,
              inject: sessionId => ({
                open: () => { openPicker(sessionId) },
              }),
            }, EditLauncher),
            ctx.slots.register({
              name: 'conversation.input.left',
              id: 'operation-enhance.btw',
              order: 1,
              locale: NS,
              inject: () => ({ open: openBtw }),
            }, BtwLauncher),
            ctx.slots.register({
              name: 'conversation.input.left',
              id: 'operation-enhance.reply',
              order: 2,
              locale: NS,
              inject: sessionId => ({
                open: () => { openReplyAssistant(sessionId) },
              }),
            }, ReplyAssistantLauncher),
          ]
        })

        ctx.slots.inject('conversation.input.overlay', () => {
          return [
            ctx.slots.register({
              name: 'conversation.input.overlay',
              id: 'operation-enhance.prompt-picker',
              order: 0,
              locale: NS,
              inject: sessionId => ({
                sessionId,
                pickerStore,
                rewind: rewind(sessionId),
              }),
            }, PromptPicker),
            ctx.slots.register({
              name: 'conversation.input.overlay',
              id: 'operation-enhance.reply-assistant',
              order: 1,
              locale: NS,
              inject: sessionId => ({
                sessionId,
                replyStore,
                executeReply: executeReply(sessionId),
              }),
            }, ReplyAssistantPanel),
          ]
        })

        ctx.slots.inject('sidebar.right.pane.tab', () => {
          return ctx.slots.register({
            name: 'sidebar.right.pane.tab',
            key: BTW_TAB_ID,
            locale: NS,
            inject: sessionId => {
              const binding = ctx.get('sessions')?.binding(sessionId)
              const conversation = ctx.get('uiConversation')
              const target = binding === undefined || conversation === undefined
                ? undefined
                : conversation.binding(binding).target('chat')
              return {
                source: target ?? EMPTY_BTW_SOURCE,
                send: async question => {
                  const commands = ctx.get('remote.commands')
                  if (commands === undefined) return 'The command service is unavailable.'
                  const result = await commands.execute(sessionId, `/btw ${question}`, [])
                  if (!result.ok) return `${result.error.message} (${result.error.code})`
                  if (result.value === undefined) return 'The BTW command is unavailable.'
                  if (result.value.result.kind === 'error') return result.value.result.text
                  return undefined
                },
              }
            },
          }, BtwSidebarBody)
        })
      },
    }
  },
})
