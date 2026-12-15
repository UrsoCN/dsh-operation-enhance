window.__ModuleLoader__.load({
  id: '@local/dsh-operation-enhance',
  factory(require) {
    const React = require('react')
    const {
      Fragment,
      createElement: h,
      useEffect,
      useLayoutEffect,
      useMemo,
      useRef,
      useState,
      useSyncExternalStore,
    } = React

    const NS = 'operationEnhance'
    const zh = {
      'edit.action': '编辑并重发',
      'edit.copy': '复制',
      'edit.copied': '已复制',
      'edit.cancel': '取消',
      'edit.save': '重新发送',
      'edit.saving': '正在重发…',
      'edit.failed': '无法重发这条消息',
      'edit.placeholder': '编辑消息…',
      'edit.warning': '重发会停止当前回复，并清空待发送和 steering 消息。',
      'edit.attachmentsOnly': '可以留空文本并重发原有附件。',
      'edit.version': '提示词版本',
      'edit.previousVersion': '上一个版本',
      'edit.nextVersion': '下一个版本',
      'btw.title': '旁支提问',
      'btw.thinking': '正在结合当前上下文回答…',
      'btw.failed': '旁支提问失败',
      'btw.question': '问题',
      'btw.copy': '复制回答',
      'btw.copied': '已复制回答',
    }
    const en = {
      'edit.action': 'Edit & resend',
      'edit.copy': 'Copy',
      'edit.copied': 'Copied',
      'edit.cancel': 'Cancel',
      'edit.save': 'Send',
      'edit.saving': 'Sending…',
      'edit.failed': 'Could not resend this message',
      'edit.placeholder': 'Edit message…',
      'edit.warning': 'Resending stops the current response and clears queued and steering messages.',
      'edit.attachmentsOnly': 'The existing attachments can be resent with no text.',
      'edit.version': 'Prompt version',
      'edit.previousVersion': 'Previous version',
      'edit.nextVersion': 'Next version',
      'btw.title': 'Side question',
      'btw.thinking': 'Answering from the current context…',
      'btw.failed': 'Side question failed',
      'btw.question': 'Question',
      'btw.copy': 'Copy answer',
      'btw.copied': 'Answer copied',
    }

    const STYLE = `
      .oe-user-row { display:flex; flex-direction:column; align-items:flex-end; gap:6px; min-width:0; }
      .oe-user-before { align-self:stretch; min-width:0; }
      .oe-user-actions { display:flex; align-items:center; justify-content:flex-end; gap:8px; min-height:28px; color:var(--dsw-alias-label-secondary); }
      .oe-user-time { padding-right:12px; color:var(--dsw-alias-label-secondary); font-size:var(--dsh-content-font-size-secondary, 13px); line-height:calc(24px + var(--dsh-content-font-delta, 0px)); white-space:nowrap; }
      @media (hover: hover) {
        :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering']):has(~ :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'])) .oe-user-actions { opacity:0; transition:opacity 80ms ease; }
        :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering']):has(~ :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'])):hover .oe-user-actions,
        :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering']):has(~ :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'])):focus-within .oe-user-actions { opacity:1; }
      }
      .oe-icon-anchor { position:relative; display:inline-flex; }
      .oe-icon-button { display:inline-flex; align-items:center; justify-content:center; width:calc(28px + var(--dsh-content-font-delta, 0px)); height:calc(28px + var(--dsh-content-font-delta, 0px)); padding:6px; border:0; border-radius:4px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
      .oe-icon-button svg { width:calc(15px + var(--dsh-content-font-delta, 0px)); height:calc(15px + var(--dsh-content-font-delta, 0px)); }
      .oe-icon-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
      .oe-icon-button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
      .oe-icon-button:disabled { opacity:0.5; cursor:default; }
      .oe-tooltip { position:absolute; right:0; top:calc(100% + 6px); z-index:20; width:max-content; max-width:240px; border:1px solid var(--dsw-alias-border-l1); border-radius:6px; background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary); box-shadow:0 6px 20px color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); font-size:12px; line-height:18px; opacity:0; padding:5px 8px; pointer-events:none; transform:translateY(-2px); transition:opacity 80ms ease, transform 80ms ease; }
      .oe-icon-anchor:hover .oe-tooltip, .oe-icon-anchor:focus-within .oe-tooltip { opacity:1; transform:translateY(0); }
      .oe-inline-stack { display:flex; flex-direction:column; align-items:flex-end; gap:8px; min-width:0; width:min(calc(var(--dsh-chat-content-width, 748px) * 0.702), 82%); }
      .oe-inline-bubble { box-sizing:border-box; width:100%; border:1px solid var(--dsw-alias-border-l1); border-radius:18px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); padding:12px 14px 10px; }
      .oe-inline-input { box-sizing:border-box; width:100%; min-height:48px; max-height:240px; resize:none; overflow:auto; border:0; outline:none; background:transparent; color:inherit; font:inherit; font-size:var(--dsh-content-font-size, 15px); line-height:22px; padding:0; }
      .oe-inline-input::placeholder { color:var(--dsw-alias-label-secondary); }
      .oe-inline-footer { display:flex; align-items:center; justify-content:flex-end; gap:8px; margin-top:10px; }
      .oe-inline-error { color:var(--dsw-alias-state-error-primary); font-size:12px; line-height:18px; margin-top:8px; }
      .oe-inline-warning { color:var(--dsw-alias-label-secondary); font-size:11px; line-height:17px; margin:6px 2px 0; text-align:right; }
      .oe-inline-button { appearance:none; min-height:32px; border:1px solid var(--dsw-alias-border-l2); border-radius:999px; background:transparent; color:var(--dsw-alias-label-primary); cursor:pointer; font:inherit; font-size:13px; line-height:20px; padding:5px 14px; }
      .oe-inline-button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-1); }
      .oe-inline-button[data-primary] { border-color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, var(--dsw-alias-bg-layer-1)); }
      .oe-inline-button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
      .oe-inline-button:disabled { cursor:default; opacity:0.5; }
      .oe-version { display:inline-flex; align-items:center; gap:1px; color:var(--dsw-alias-label-secondary); }
      .oe-version-label { min-width:40px; font-size:12px; line-height:18px; text-align:center; white-space:nowrap; }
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
        .oe-inline-stack { width:100%; }
      }
    `

    function Styles() {
      return h('style', { 'data-operation-enhance': '' }, STYLE)
    }

    function ProductIcon({ id, size = 16 }) {
      return h('svg', {
        width: size,
        height: size,
        'data-icon': id,
        'aria-hidden': 'true',
      }, h('use', { href: `#dsw-icon-${id}` }))
    }

    function IconButton({ label, onClick, disabled = false, buttonRef, children }) {
      return h('span', { className: 'oe-icon-anchor' },
        h('button', {
          ref: buttonRef,
          type: 'button',
          className: 'oe-icon-button',
          disabled,
          'aria-label': label,
          onClick,
        }, children),
        h('span', { className: 'oe-tooltip', 'aria-hidden': 'true' }, label))
    }

    function startOfLocalDay(ms) {
      const date = new Date(ms)
      date.setHours(0, 0, 0, 0)
      return date.getTime()
    }

    function msUntilNextLocalMidnight(ms) {
      const next = new Date(ms)
      next.setHours(24, 0, 0, 0)
      return Math.max(next.getTime() - ms, 1)
    }

    function useCalendarDay() {
      const [day, setDay] = useState(() => startOfLocalDay(Date.now()))
      useEffect(() => {
        let timer
        const arm = () => {
          const now = Date.now()
          setDay(startOfLocalDay(now))
          timer = window.setTimeout(arm, msUntilNextLocalMidnight(now))
        }
        timer = window.setTimeout(arm, msUntilNextLocalMidnight(Date.now()))
        return () => { window.clearTimeout(timer) }
      }, [])
      return day
    }

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    function formatMessageClock(time, t, now) {
      const date = new Date(time)
      const reference = new Date(now)
      const clock = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
      if (
        date.getFullYear() === reference.getFullYear()
        && date.getMonth() === reference.getMonth()
        && date.getDate() === reference.getDate()
      ) return clock
      const values = { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() }
      const day = date.getFullYear() === reference.getFullYear()
        ? t('clock.md', values)
        : t('clock.ymd', values)
      return `${day} ${clock}`
    }

    const PROMPT_EDIT_KIND = 'operation-enhance-prompt'

    function contextKey(kind, id) {
      return `${kind.length}:${kind}${id}`
    }

    function editMetadataOf(source) {
      if (typeof source !== 'object' || source === null || Array.isArray(source)) return undefined
      const value = source.operationEnhance
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
      if (typeof value.targetMessageId !== 'string' || value.targetMessageId === '') return undefined
      if (typeof value.rootMessageId !== 'string' || value.rootMessageId === '') return undefined
      if (!Number.isSafeInteger(value.version) || value.version < 2) return undefined
      return {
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
        return { id: String(event.data.id), role: 'start' }
      },
      start(_context, match) {
        const event = match.event
        if (event.type !== 'user/message') throw new Error('operation-enhance prompt edit requires user/message')
        if (typeof event.surfaceOp !== 'object' || event.surfaceOp === null) {
          throw new Error('operation-enhance prompt edit requires a replacement surface operation')
        }
        const metadata = editMetadataOf(event.data.source)
        return {
          kind: PROMPT_EDIT_KIND,
          messageId: event.data.id,
          seq: event.seq,
          time: event.time,
          content: event.data.content,
          source: event.data.source,
          editTargetSeq: event.surfaceOp.startSeq,
          editTargetMessageId: metadata?.targetMessageId,
          editRootMessageId: metadata?.rootMessageId,
          editVersion: metadata?.version,
        }
      },
      update: state => state,
      buildViewNode(context) {
        const state = context.state
        if (state === undefined) return null
        return {
          key: context.key,
          kind: PROMPT_EDIT_KIND,
          id: context.id,
          target: 'chat',
          anchorSeq: state.seq,
          location: context.start?.location ?? context.matches[0]?.location ?? { kind: 'unresolved' },
          visibility: 'visible',
          data: state,
        }
      },
    }

    function createVersionStore() {
      let state = {}
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      return {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        observe(root, max) {
          const current = state[root]
          if (current !== undefined && current.maxSeen >= max) return
          state = {
            ...state,
            [root]: {
              selected: max,
              maxSeen: max,
            },
          }
          emit()
        },
        select(root, version) {
          const current = state[root]
          if (current === undefined || current.selected === version) return
          state = { ...state, [root]: { ...current, selected: version } }
          emit()
        },
      }
    }

    function useEditChain(useChat, current) {
      const signature = useChat(snapshot => {
        const edits = new Map()
        for (const node of snapshot?.nodes.values() ?? []) {
          if (node.kind === PROMPT_EDIT_KIND) edits.set(node.data.seq, node.data)
        }
        const chainOf = edit => {
          const chain = [edit]
          const visited = new Set(chain.map(item => item.seq))
          let cursor = edit
          while (edits.has(cursor.editTargetSeq) && !visited.has(cursor.editTargetSeq)) {
            cursor = edits.get(cursor.editTargetSeq)
            visited.add(cursor.seq)
            chain.push(cursor)
          }
          return { rootSeq: cursor.editTargetSeq, chain }
        }
        let rootSeq
        let ownVersion = 1
        if (current.isEdit) {
          const inspected = chainOf(current)
          rootSeq = inspected.rootSeq
          ownVersion = inspected.chain.length + 1
        } else {
          rootSeq = current.seq
        }
        let max = 1
        let activeMessageId = current.messageId
        for (const edit of edits.values()) {
          const inspected = chainOf(edit)
          if (inspected.rootSeq !== rootSeq) continue
          const version = inspected.chain.length + 1
          if (version > max) {
            max = version
            activeMessageId = edit.messageId
          }
        }
        return `${rootSeq}\u0000${ownVersion}\u0000${max}\u0000${activeMessageId}`
      })
      const [rootSeq, ownVersion, max, activeMessageId] = signature.split('\u0000')
      return {
        root: `seq:${rootSeq}`,
        ownVersion: Number(ownVersion),
        max: Number(max),
        activeMessageId,
      }
    }

    function editMarker(root, version) {
      return h('span', {
        'data-oe-edit-root': root,
        'data-oe-edit-version': String(version),
        hidden: true,
      })
    }

    function wrapperSelector(root, version) {
      return `[data-chat-flow-key]:has(> [data-oe-edit-root=${JSON.stringify(root)}][data-oe-edit-version=${JSON.stringify(String(version))}])`
    }

    function editVisibilityCss(root, max, selected) {
      if (max < 2) return ''
      const first = wrapperSelector(root, 1)
      const current = wrapperSelector(root, selected)
      const next = selected < max ? wrapperSelector(root, selected + 1) : undefined
      let css = ''
      if (selected > 1) {
        css += `${first}{display:none!important;}`
        css += `${first}~*:has(~${current}){display:none!important;}`
      }
      if (next !== undefined) css += `${next},${next}~*{display:none!important;}`
      return css
    }

    function VersionSwitcher({ root, max, selected, store, t }) {
      if (max < 2) return null
      return h('span', { className: 'oe-version', role: 'group', 'aria-label': t('edit.version') },
        h(IconButton, {
          label: t('edit.previousVersion'),
          disabled: selected <= 1,
          onClick: () => { store.select(root, selected - 1) },
        }, h(ProductIcon, { id: 'chevron-left-outline-regular', size: 14 })),
        h('span', { className: 'oe-version-label', 'aria-live': 'polite' }, `${selected} / ${max}`),
        h(IconButton, {
          label: t('edit.nextVersion'),
          disabled: selected >= max,
          onClick: () => { store.select(root, selected + 1) },
        }, h(ProductIcon, { id: 'chevron-right-outline-regular', size: 14 })))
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

    function attachmentsOnly(content, referenceLabels, skillNames) {
      return contentData(
        Array.isArray(content) ? content.filter(block => block?.type !== 'text') : [],
        referenceLabels,
        skillNames,
      )
    }

    function UserNodeView({
      node,
      t,
      renderFactorySlot,
      renderSlotChain,
      loadImage,
      rewind,
      formatClock,
      useChat,
      versionStore,
    }) {
      const data = node.data
      const chain = useEditChain(useChat, {
        seq: data.seq,
        isEdit: node.kind === PROMPT_EDIT_KIND,
        messageId: data.messageId ?? String(data.seq),
      })
      const root = chain.root
      const ownVersion = chain.ownVersion
      const versionState = useSyncExternalStore(
        versionStore.subscribe,
        versionStore.getSnapshot,
        versionStore.getSnapshot,
      )
      const selectedVersion = versionState[root]?.selected ?? chain.max
      const [editing, setEditing] = useState(false)
      const [draft, setDraft] = useState('')
      const [saving, setSaving] = useState(false)
      const [error, setError] = useState()
      const [copied, setCopied] = useState(false)
      const input = useRef(null)
      const editButton = useRef(null)
      const copiedTimer = useRef(null)
      const day = useCalendarDay()
      const prepared = useMemo(
        () => contentData(data.content, data.referenceLabels, data.skillNames),
        [data.content, data.referenceLabels, data.skillNames],
      )
      const preserved = useMemo(
        () => attachmentsOnly(data.content, data.referenceLabels, data.skillNames),
        [data.content, data.referenceLabels, data.skillNames],
      )
      const text = prepared.content.text
      const canEdit = typeof data.messageId === 'string' && data.source?.kind === 'user'
      const hasPreservedContent = preserved.content.attachments.length > 0
        || preserved.content.extraBlocks.length > 0
        || (data.referenceLabels?.length ?? 0) > 0
      const canSubmit = !saving && (draft.trim().length > 0 || prepared.content.attachments.length > 0)

      useEffect(() => {
        if (root !== '') versionStore.observe(root, chain.max)
      }, [chain.max, root, versionStore])
      useEffect(() => () => { window.clearTimeout(copiedTimer.current) }, [])
      useLayoutEffect(() => {
        if (!editing) return
        const node = input.current
        if (node === null) return
        node.style.height = 'auto'
        node.style.height = `${Math.min(node.scrollHeight, 240)}px`
      }, [editing, draft])
      useLayoutEffect(() => {
        if (!editing) return
        const node = input.current
        if (node === null) return
        node.focus()
        node.setSelectionRange(node.value.length, node.value.length)
      }, [editing])

      const copy = async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          window.clearTimeout(copiedTimer.current)
          copiedTimer.current = window.setTimeout(() => { setCopied(false) }, 1600)
        } catch {
          setCopied(false)
        }
      }

      const beginEdit = () => {
        setDraft(text)
        setError(undefined)
        setEditing(true)
      }

      const cancelEdit = () => {
        if (saving) return
        setEditing(false)
        setError(undefined)
        window.setTimeout(() => { editButton.current?.focus() }, 0)
      }

      const submitEdit = async () => {
        if (!canSubmit) return
        setSaving(true)
        setError(undefined)
        let failure
        try {
          failure = await rewind(chain.activeMessageId, draft)
        } catch (cause) {
          failure = cause instanceof Error ? cause.message : String(cause)
        }
        if (failure === undefined) setEditing(false)
        else {
          setError(failure)
          setSaving(false)
        }
      }

      const onEditorKeyDown = event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          cancelEdit()
          return
        }
        const composing = event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229
        if (event.key !== 'Enter' || event.shiftKey || composing) return
        event.preventDefault()
        void submitEdit()
      }

      const versionUi = chain.max < 2
        ? null
        : h(Fragment, null,
          h('style', { 'data-operation-enhance-version': root },
            editVisibilityCss(root, chain.max, selectedVersion)),
          editMarker(root, ownVersion))
      if (selectedVersion !== ownVersion) return versionUi
      const switcher = h(VersionSwitcher, {
        root,
        max: chain.max,
        selected: selectedVersion,
        store: versionStore,
        t,
      })

      const source = typeof renderSlotChain === 'function' && h('div', { className: 'oe-user-before' },
        renderSlotChain('conversation.chat.user.before', {
          source: data.source,
          kind: node.kind,
        }, { fallback: null }))

      if (editing) {
        return h(Fragment, null,
          versionUi,
          h('div', {
            className: 'oe-user-row',
            'data-chat-steering-batch': node.kind === 'steering' && data.batchStart === true ? 'start' : undefined,
          },
          source,
          hasPreservedContent
            ? renderFactorySlot('conversation.chat.user.content', {
              content: preserved.content,
              loadImage,
              facts: preserved.facts,
              interactive: false,
            })
            : null,
          h('div', { className: 'oe-inline-stack' },
            h('div', { className: 'oe-inline-bubble' },
              h('label', { htmlFor: `oe-inline-${data.messageId}`, className: 'oe-visually-hidden' }, t('edit.placeholder')),
              h('textarea', {
                id: `oe-inline-${data.messageId}`,
                ref: input,
                className: 'oe-inline-input',
                rows: 1,
                value: draft,
                disabled: saving,
                placeholder: t('edit.placeholder'),
                'aria-label': t('edit.placeholder'),
                onChange: event => { setDraft(event.currentTarget.value) },
                onKeyDown: onEditorKeyDown,
              }),
              h('div', { className: 'oe-inline-footer' },
                h('button', {
                  type: 'button',
                  className: 'oe-inline-button',
                  disabled: saving,
                  onClick: cancelEdit,
                }, t('edit.cancel')),
                h('button', {
                  type: 'button',
                  className: 'oe-inline-button',
                  'data-primary': '',
                  disabled: !canSubmit,
                  onClick: () => { void submitEdit() },
                }, saving ? t('edit.saving') : t('edit.save')))),
            error === undefined
              ? null
              : h('div', { className: 'oe-inline-error', role: 'alert' }, `${t('edit.failed')}: ${error}`),
            draft.trim() === '' && prepared.content.attachments.length > 0
              ? h('div', { className: 'oe-inline-warning' }, t('edit.attachmentsOnly'))
              : null,
            h('div', { className: 'oe-inline-warning' }, t('edit.warning')))))
      }

      return h(Fragment, null,
        versionUi,
        h('div', {
          className: 'oe-user-row',
          'data-chat-steering-batch': node.kind === 'steering' && data.batchStart === true ? 'start' : undefined,
        },
        source,
        renderFactorySlot('conversation.chat.user.content', {
          content: prepared.content,
          loadImage,
          facts: prepared.facts,
          interactive: true,
        }),
        h('div', { className: 'oe-user-actions', 'data-clock': 'start' },
          h('time', {
            className: 'oe-user-time',
            dateTime: new Date(data.time).toISOString(),
          }, formatClock(data.time, day)),
          h(IconButton, {
            label: copied ? t('edit.copied') : t('edit.copy'),
            onClick: copy,
          }, h(ProductIcon, { id: copied ? 'check-outline-regular' : 'copy-outline-regular' })),
          canEdit
            ? h(IconButton, {
              label: t('edit.action'),
              onClick: beginEdit,
              buttonRef: editButton,
            }, h(ProductIcon, { id: 'edit-outline-regular' }))
            : null,
          switcher)))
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
      useEffect(() => () => { window.clearTimeout(copiedTimer.current) }, [])
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(copyText)
          setCopied(true)
          window.clearTimeout(copiedTimer.current)
          copiedTimer.current = window.setTimeout(() => { setCopied(false) }, 1600)
        } catch {
          setCopied(false)
        }
      }
      return h('section', { className: 'oe-btw', 'aria-label': t('btw.title') },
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
            h(IconButton, {
              label: copied ? t('btw.copied') : t('btw.copy'),
              onClick: copy,
            }, h(ProductIcon, { id: copied ? 'check-outline-regular' : 'copy-outline-regular' })))
          : null)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'operation-enhance: dictionaries')
        const chatT = ctx.locale.bind('chat')
        const versionStore = createVersionStore()
        const uiConversation = ctx.get('uiConversation')
        if (uiConversation !== undefined) {
          ctx.effect(
            () => uiConversation.events.register(promptEditDefinition),
            'operation-enhance: prompt edit conversation definition',
          )
        }
        const rewind = sessionId => async (messageId, text) => {
          const commands = ctx.get('remote')?.commands
          if (commands === undefined) return 'The command service is unavailable.'
          const line = `/rewind ${JSON.stringify({ messageId, text })}`
          const result = await commands.execute(sessionId, line, [])
          if (!result.ok) return `${result.error.message} (${result.error.code})`
          if (result.value === undefined) return 'The rewind command is unavailable.'
          return result.value.result.kind === 'error' ? result.value.result.text : undefined
        }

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
              priority: -1,
              locale: NS,
              children: {
                'conversation.chat.user.before': { kind: 'chain', scope: 'session' },
              },
              inject: sessionId => ({
                rewind: rewind(sessionId),
                formatClock: (time, day) => formatMessageClock(time, chatT, day),
                versionStore,
              }),
            }, UserNodeView),
            ctx.slots.register({
              name: 'conversation.chat.node',
              key: 'steering',
              priority: -1,
              locale: NS,
              inject: sessionId => ({
                rewind: rewind(sessionId),
                formatClock: (time, day) => formatMessageClock(time, chatT, day),
                renderSlotChain: () => null,
                versionStore,
              }),
            }, UserNodeView),
            ctx.slots.register({
              name: 'conversation.chat.node',
              key: PROMPT_EDIT_KIND,
              locale: NS,
              children: {
                'conversation.chat.user.before': { kind: 'chain', scope: 'session' },
              },
              inject: sessionId => ({
                rewind: rewind(sessionId),
                formatClock: (time, day) => formatMessageClock(time, chatT, day),
                versionStore,
              }),
            }, UserNodeView),
          ]
        })

        ctx.slots.inject('conversation.chat.commandview', () => {
          return [
            ctx.slots.register({
              name: 'conversation.chat.commandview',
              key: 'btw',
              locale: NS,
            }, BtwCommandView),
            ctx.slots.register({
              name: 'conversation.chat.commandview',
              key: 'rewind',
            }, () => null),
          ]
        })
      },
    }
  },
})
