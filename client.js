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
    const zh = {
      'edit.action': '编辑并重发',
      'edit.title': '编辑这条消息并重新发送',
      'edit.description': '保存后会停止当前回复，清空待发送与 steering 消息，并替换这条消息以及它之后的所有对话。原始日志仍会保留，但不会再进入模型上下文。',
      'edit.cancel': '取消',
      'edit.submit': '保存并重发',
      'edit.saving': '正在重发…',
      'edit.failed': '无法重发这条消息',
      'edit.placeholder': '编辑消息…',
      'edit.copy': '复制',
      'edit.copied': '已复制',
      'edit.time': '消息时间',
      'edit.attachmentsOnly': '这条消息只包含附件，可以留空文本并重发。',
      'btw.title': '旁支提问',
      'btw.thinking': '正在结合当前上下文回答…',
      'btw.failed': '旁支提问失败',
      'btw.question': '问题',
      'btw.copy': '复制回答',
      'btw.copied': '已复制回答',
    }
    const en = {
      'edit.action': 'Edit & resend',
      'edit.title': 'Edit and resend this message',
      'edit.description': 'Saving stops the current response, clears queued and steering messages, and replaces this message and every later exchange in the model context. The original log is retained but will no longer drive the conversation.',
      'edit.cancel': 'Cancel',
      'edit.submit': 'Save & resend',
      'edit.saving': 'Resending…',
      'edit.failed': 'Could not resend this message',
      'edit.placeholder': 'Edit message…',
      'edit.copy': 'Copy',
      'edit.copied': 'Copied',
      'edit.time': 'Message time',
      'edit.attachmentsOnly': 'This message contains only attachments. You can leave the text empty and resend.',
      'btw.title': 'Side question',
      'btw.thinking': 'Answering from the current context…',
      'btw.failed': 'Side question failed',
      'btw.question': 'Question',
      'btw.copy': 'Copy answer',
      'btw.copied': 'Answer copied',
    }

    const STYLE = `
      .oe-user-row { display:flex; flex-direction:column; align-items:flex-end; gap:4px; min-width:0; }
      .oe-user-before { align-self:stretch; min-width:0; }
      .oe-user-actions { display:flex; align-items:center; justify-content:flex-end; gap:4px; min-height:24px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; }
      .oe-user-time { white-space:nowrap; }
      @media (hover: hover) {
        :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering']):has(~ :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'])) .oe-user-actions { opacity:0; transition:opacity 80ms ease; }
        :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering']):has(~ :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'])):hover .oe-user-actions,
        :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering']):has(~ :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'])):focus-within .oe-user-actions { opacity:1; }
      }
      .oe-action { appearance:none; border:0; border-radius:4px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font:inherit; line-height:18px; min-height:28px; min-width:28px; padding:5px 6px; }
      .oe-action:hover { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
      .oe-action:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
      .oe-modal-backdrop { position:fixed; inset:0; z-index:1000; display:flex; align-items:center; justify-content:center; padding:24px; background:color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent); }
      .oe-modal { box-sizing:border-box; width:min(620px, 100%); max-height:min(720px, calc(100vh - 48px)); overflow:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary); box-shadow:0 18px 60px color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent); padding:20px; }
      .oe-modal-title { margin:0 0 8px; font-size:17px; line-height:24px; font-weight:600; }
      .oe-modal-description { margin:0 0 14px; color:var(--dsw-alias-label-secondary); font-size:13px; line-height:20px; }
      .oe-editor { box-sizing:border-box; width:100%; min-height:180px; resize:vertical; border:1px solid var(--dsw-alias-border-l2); border-radius:6px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:14px; line-height:22px; outline:none; padding:10px 12px; }
      .oe-editor:focus { border-color:var(--dsw-alias-brand-primary); box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
      .oe-modal-error { margin:10px 0 0; color:var(--dsw-alias-state-error-primary); font-size:13px; line-height:19px; }
      .oe-modal-hint { margin:8px 0 0; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; }
      .oe-modal-footer { display:flex; justify-content:flex-end; gap:8px; margin-top:16px; }
      .oe-button { appearance:none; border:1px solid var(--dsw-alias-border-l2); border-radius:6px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); cursor:pointer; font:inherit; font-size:13px; line-height:20px; min-height:34px; padding:6px 12px; }
      .oe-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
      .oe-button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
      .oe-button-primary { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); }
      .oe-button:disabled { cursor:default; opacity:0.55; }
      .oe-visually-hidden { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
      .oe-btw { margin:8px 0; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); padding:12px 14px; }
      .oe-btw-head { display:flex; align-items:center; gap:8px; min-width:0; }
      .oe-btw-title { font-size:13px; line-height:20px; font-weight:600; }
      .oe-btw-badge { border:1px solid var(--dsw-alias-border-l2); border-radius:999px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:18px; padding:0 7px; }
      .oe-btw-state { margin-left:auto; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; }
      .oe-btw-question-label { margin-top:10px; color:var(--dsw-alias-label-secondary); font-size:11px; font-weight:600; line-height:16px; text-transform:uppercase; }
      .oe-btw-question { margin:8px 0 0; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; white-space:pre-wrap; overflow-wrap:anywhere; }
      .oe-btw-answer { margin:10px 0 0; font-size:14px; line-height:22px; white-space:pre-wrap; overflow-wrap:anywhere; }
      .oe-btw-answer[data-error] { color:var(--dsw-alias-state-error-primary); }
      .oe-btw-actions { display:flex; justify-content:flex-end; margin-top:8px; }
      @media (max-width: 640px) {
        .oe-modal-backdrop { align-items:flex-end; padding:0; }
        .oe-modal { width:100%; max-height:90vh; border-radius:8px 8px 0 0; padding:16px; }
      }
    `

    function Styles() {
      return h('style', { 'data-operation-enhance': '' }, STYLE)
    }

    function createEditorStore() {
      let state = { request: null, status: 'idle', error: undefined }
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      return {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        open(sessionId, node) {
          const text = textOf(node.data.content)
          state = {
            request: {
              sessionId,
              messageId: node.data.messageId,
              text,
              hasAttachments: node.data.content.some(block => block?.type === 'image' || block?.type === 'file'),
            },
            status: 'idle',
            error: undefined,
          }
          emit()
        },
        setText(text) {
          if (state.request === null) return
          state = { ...state, request: { ...state.request, text }, error: undefined }
          emit()
        },
        setSaving() {
          state = { ...state, status: 'saving', error: undefined }
          emit()
        },
        fail(error) {
          state = { ...state, status: 'idle', error }
          emit()
        },
        close() {
          state = { request: null, status: 'idle', error: undefined }
          emit()
        },
      }
    }

    function textOf(content) {
      if (!Array.isArray(content)) return ''
      return content
        .filter(block => block?.type === 'text' && typeof block.text === 'string')
        .map(block => block.text)
        .join('')
    }

    function contentData(content, referenceLabels, skillNames) {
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
      const facts = {
        ...(referenceLabels === undefined ? {} : { sessionLabels: referenceLabels }),
        ...(skillNames === undefined ? {} : { skillNames }),
      }
      return {
        content: {
          text: texts.join(''),
          attachments,
          extraBlocks,
          ...(referenceLabels === undefined ? {} : { referenceLabels }),
        },
        facts,
      }
    }

    function messageClock(time) {
      const date = new Date(time)
      const now = new Date()
      const clock = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      return date.toDateString() === now.toDateString()
        ? clock
        : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${clock}`
    }

    function UserNodeView({
      node,
      t,
      renderFactorySlot,
      renderSlotChain,
      loadImage,
      openEditor,
    }) {
      const [copied, setCopied] = useState(false)
      const copiedTimer = useRef(null)
      const data = node.data
      const prepared = useMemo(
        () => contentData(data.content, data.referenceLabels, data.skillNames),
        [data.content, data.referenceLabels, data.skillNames],
      )
      useEffect(() => () => { clearTimeout(copiedTimer.current) }, [])
      const text = prepared.content.text
      const canEdit = typeof data.messageId === 'string' && data.source?.kind === 'user'
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          clearTimeout(copiedTimer.current)
          copiedTimer.current = window.setTimeout(() => { setCopied(false) }, 1600)
        } catch {
          setCopied(false)
        }
      }
      const time = messageClock(data.time)
      return h(Fragment, null,
        h('div', {
          className: 'oe-user-row',
          'data-chat-steering-batch': node.kind === 'steering' && data.batchStart === true ? 'start' : undefined,
        },
          typeof renderSlotChain === 'function' && h('div', { className: 'oe-user-before' },
            renderSlotChain('conversation.chat.user.before', {
              source: data.source,
              kind: node.kind,
            }, { fallback: null })),
          renderFactorySlot('conversation.chat.user.content', {
            content: prepared.content,
            loadImage,
            facts: prepared.facts,
            interactive: true,
          }),
          h('div', { className: 'oe-user-actions' },
            h('time', {
              className: 'oe-user-time',
              dateTime: new Date(data.time).toISOString(),
              title: t('edit.time'),
            }, time),
            h('button', {
              type: 'button',
              className: 'oe-action',
              onClick: copy,
              'aria-label': copied ? t('edit.copied') : t('edit.copy'),
            }, copied ? t('edit.copied') : t('edit.copy')),
            canEdit && h('button', {
              type: 'button',
              className: 'oe-action',
              onClick: () => { openEditor(node) },
            }, t('edit.action'))))
      )
    }

    function EditDialog({ t, store, submit, close }) {
      const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
      const input = useRef(null)
      const dialog = useRef(null)
      const request = state.request
      const open = request !== null
      useEffect(() => {
        if (!open) return
        const active = document.activeElement
        const frame = requestAnimationFrame(() => {
          input.current?.focus()
          input.current?.setSelectionRange(input.current.value.length, input.current.value.length)
        })
        return () => {
          cancelAnimationFrame(frame)
          if (active instanceof HTMLElement && active.isConnected) active.focus()
          else document.querySelector('[contenteditable="true"]')?.focus()
        }
      }, [open, request?.messageId])
      useEffect(() => {
        if (!open) return
        const keydown = event => {
          if (event.key === 'Escape' && state.status !== 'saving') {
            event.preventDefault()
            close()
          }
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && state.status !== 'saving') {
            event.preventDefault()
            void save()
          }
          if (event.key === 'Tab') {
            const focusable = [...(dialog.current?.querySelectorAll(
              'button:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
            ) ?? [])]
            if (focusable.length === 0) return
            const first = focusable[0]
            const last = focusable.at(-1)
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault()
              last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault()
              first.focus()
            }
          }
        }
        window.addEventListener('keydown', keydown)
        return () => { window.removeEventListener('keydown', keydown) }
      })
      if (request === null) return null
      const canSubmit = state.status !== 'saving'
        && (request.text.trim().length > 0 || request.hasAttachments)
      const save = async () => {
        if (!canSubmit) return
        store.setSaving()
        let failure
        try {
          failure = await submit(request.sessionId, request.messageId, request.text)
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error)
        }
        if (failure === undefined) close()
        else store.fail(failure)
      }
      return h(Fragment, null,
        h('div', {
          className: 'oe-modal-backdrop',
          role: 'presentation',
          onMouseDown: event => {
            if (event.target === event.currentTarget && state.status !== 'saving') close()
          },
        }, h('section', {
          ref: dialog,
          className: 'oe-modal',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'oe-edit-title',
          'aria-describedby': 'oe-edit-description',
        },
        h('h2', { id: 'oe-edit-title', className: 'oe-modal-title' }, t('edit.title')),
        h('p', { id: 'oe-edit-description', className: 'oe-modal-description' }, t('edit.description')),
        h('label', { htmlFor: 'oe-edit-prompt', className: 'oe-visually-hidden' }, t('edit.placeholder')),
        h('textarea', {
          id: 'oe-edit-prompt',
          ref: input,
          className: 'oe-editor',
          value: request.text,
          disabled: state.status === 'saving',
          placeholder: t('edit.placeholder'),
          onChange: event => { store.setText(event.target.value) },
        }),
        request.text.length === 0 && request.hasAttachments
          ? h('p', { className: 'oe-modal-hint' }, t('edit.attachmentsOnly'))
          : null,
        state.error === undefined
          ? null
          : h('p', { className: 'oe-modal-error', role: 'alert' }, `${t('edit.failed')}: ${state.error}`),
        h('div', { className: 'oe-modal-footer' },
          h('button', {
            type: 'button',
            className: 'oe-button',
            disabled: state.status === 'saving',
            onClick: close,
          }, t('edit.cancel')),
          h('button', {
            type: 'button',
            className: 'oe-button oe-button-primary',
            disabled: !canSubmit,
            onClick: () => { void save() },
          }, state.status === 'saving' ? t('edit.saving') : t('edit.submit'))))))
    }

    function BtwCommandView({ node, t }) {
      const [copied, setCopied] = useState(false)
      const copiedTimer = useRef(null)
      const outcome = node.outcome
      const successText = outcome?.kind === 'success' ? outcome.text ?? '' : ''
      const prefix = /^BTW \(([^)]+)\)\n\n/u.exec(successText)
      const answer = prefix === null ? successText : successText.slice(prefix[0].length)
      const error = outcome?.kind === 'error'
      const state = outcome === null ? t('btw.thinking') : error ? t('btw.failed') : undefined
      const copyText = error ? outcome.text ?? '' : answer
      useEffect(() => () => { clearTimeout(copiedTimer.current) }, [])
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(copyText)
          setCopied(true)
          clearTimeout(copiedTimer.current)
          copiedTimer.current = window.setTimeout(() => { setCopied(false) }, 1600)
        } catch {
          setCopied(false)
        }
      }
      return h(Fragment, null,
        h('section', { className: 'oe-btw', 'aria-label': t('btw.title') },
          h('div', { className: 'oe-btw-head' },
            h('span', { className: 'oe-btw-title' }, 'BTW'),
            prefix === null ? null : h('span', { className: 'oe-btw-badge' }, prefix[1]),
            state === undefined ? null : h('span', { className: 'oe-btw-state', role: 'status' }, state)),
          node.args === null || node.args.trim() === ''
            ? null
            : h(Fragment, null,
              h('div', { className: 'oe-btw-question-label' }, t('btw.question')),
              h('p', { className: 'oe-btw-question' }, node.args.trim())),
          outcome === null
            ? null
            : h('p', {
              className: 'oe-btw-answer',
              'data-error': error || undefined,
            }, copyText),
          outcome?.kind === 'success'
            ? h('div', { className: 'oe-btw-actions' },
              h('button', {
                type: 'button',
                className: 'oe-action',
                onClick: copy,
                'aria-label': copied ? t('btw.copied') : t('btw.copy'),
              }, copied ? t('btw.copied') : t('btw.copy')))
            : null))
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.commands'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'operation-enhance: dictionaries')
        const store = createEditorStore()

        ctx.slots.inject('shell.overlay', () => {
          return ctx.slots.register({
            name: 'shell.overlay',
            id: 'operation-enhance.styles',
          }, Styles)
        })

        ctx.slots.inject('conversation.chat.node', () => {
          return [
            ctx.slots.register({
              name: 'conversation.chat.node',
              key: 'user',
              locale: NS,
              children: {
                'conversation.chat.user.before': { kind: 'chain', scope: 'session' },
              },
              inject: sessionId => ({
                openEditor: node => { store.open(sessionId, node) },
              }),
            }, UserNodeView),
            ctx.slots.register({
              name: 'conversation.chat.node',
              key: 'steering',
              locale: NS,
              inject: sessionId => ({
                openEditor: node => { store.open(sessionId, node) },
                renderSlotChain: () => null,
              }),
            }, UserNodeView),
          ]
        })

        ctx.slots.inject('conversation.chat.commandview', () => {
          return ctx.slots.register({
            name: 'conversation.chat.commandview',
            key: 'btw',
            locale: NS,
          }, BtwCommandView)
        })

        ctx.slots.inject('shell.overlay', () => {
          return ctx.slots.register({
            name: 'shell.overlay',
            id: 'operation-enhance.edit-dialog',
            locale: NS,
            inject: () => ({
              store,
              close: () => { store.close() },
              submit: async (sessionId, messageId, text) => {
                const line = `/rewind ${JSON.stringify({ messageId, text })}`
                const result = await ctx.remote.commands.execute(sessionId, line, [])
                if (!result.ok) return `${result.error.message} (${result.error.code})`
                if (result.value === undefined) return 'The rewind command is unavailable.'
                return result.value.result.kind === 'error' ? result.value.result.text : undefined
              },
            }),
          }, EditDialog)
        })
      },
    }
  },
})
