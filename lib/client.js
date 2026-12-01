window.__ModuleLoader__.load({
  id: "dsh-codex-sidebar",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
const React = require('react')

const inject = ['slots', 'remote', 'timer', 'sessions', 'workspaces', 'uiWorkspace', 'uiSession', 'remoteAccess', 'contextMenus']

function apply(ctx) {
  const mounted = ctx.remote.$mount(SIDEBAR_REMOTE)
  ctx.effect(() => () => { void mounted.then((release) => release()).catch(() => {}) }, 'codex-sidebar: remote')
  mountCodexSidebar(ctx, async (method, ...args) => {
    await mounted
    const remote = ctx.get('remote.codexSidebar') ?? ctx.remote.namespaces?.get('codexSidebar')?.service
    if (!remote) throw new Error('Codex sidebar service is unavailable')
    const result = await remote[method](...args)
    if (result?.ok === false) throw new Error(result.error?.message || 'Codex sync failed')
    return result?.value ?? result
  })
}

exports.apply = apply
exports.inject = inject

function mountCodexSidebar(ctx, call) {
const { createPortal } = require('react-dom')
const {
  Button, IconFolderCloseRegular, IconFolderOpenRegular, IconLoadingOutlineRegular, IconPinFillRegular, IconPinOutlineRegular,
  IconProjectAddOutlineRegular, IconRefreshOutlineRegular, IconTriangleRightFillRegular, Modal, StateDot, Toast, Tooltip,
} = require('@deepseek-ai/dsh-client-ui-primitives')
const h = React.createElement
const anchorSelector = '[data-sidebar-scrollport] [data-sidebar-workspace-header]'
const style = `
  .dsh-local-sessions { margin: 2px 0 8px; min-width: 0; }
  .dsh-local-sessions-group { margin: 0 12px 6px; }
  .dsh-local-sessions-heading, .dsh-local-sessions-more {
    border: 0; background: transparent; color: var(--dsw-alias-label-secondary);
    font: inherit; font-size: 12px; cursor: pointer;
    padding: 5px 8px; text-align: start; border-radius: 6px;
  }
  .dsh-local-sessions-heading { width: 100%; display: flex; align-items: center; gap: 6px; }
  .dsh-local-sessions-chevron {
    margin-inline-start: auto; flex: none; color: var(--dsw-alias-label-caption);
    transition: transform .15s var(--ds-ease-in-out);
  }
  .dsh-local-sessions-heading[aria-expanded="true"] .dsh-local-sessions-chevron { transform: rotate(90deg); }
  .dsh-local-sessions-list { list-style: none; margin: 1px 0 0; padding: 0; }
  .dsh-local-sessions-row { display: flex; align-items: center; gap: 2px; border-radius: 8px; min-width: 0; }
  .dsh-local-sessions-row:is(:hover,:focus-within), .dsh-local-sessions-row[data-current="true"],
  .dsh-local-sessions-heading:hover, .dsh-local-sessions-more:hover {
    background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb,currentColor 7%,transparent));
  }
  .dsh-local-sessions-open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; text-align: start; }
  .dsh-local-sessions-state { flex: none; display: inline-flex; }
  .dsh-local-sessions-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dsh-local-sessions-sr-only {
    position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
  }
  .dsh-local-sessions-open, .dsh-local-sessions-pin {
    border: 0; background: transparent; font: inherit; color: var(--dsw-alias-label-primary);
    font-size: 13px; padding: 6px 8px; cursor: pointer; border-radius: 6px;
  }
  .dsh-local-sessions-pin { opacity: 0; flex: none; display: grid; place-items: center; }
  .dsh-local-sessions-row:is(:hover,:focus-within) .dsh-local-sessions-pin,
  .dsh-local-sessions-pin[aria-pressed="true"] { opacity: 1; }
  @media (hover: none) { .dsh-local-sessions-pin { opacity: 1; } }
  .dsh-local-sessions button:focus-visible, .dsh-codex-sync:focus-visible {
    outline: 2px solid var(--dsw-alias-brand-primary, Highlight); outline-offset: -2px;
  }
  .dsh-local-sessions-empty, .dsh-local-sessions-status {
    margin: 1px 8px 4px; color: var(--dsw-alias-label-secondary); font-size: 12px;
  }
  :has(> [data-dsh-codex-footer]) {
    position: relative; box-sizing: border-box; padding-inline-end: 36px;
  }
  [data-dsh-codex-footer] {
    position: absolute; inset-inline-end: 8px; inset-block-start: 50%;
    transform: translateY(-50%); display: flex; z-index: 1;
  }
  .dsh-codex-sync {
    display: grid; place-items: center; width: 28px; height: 28px; padding: 0;
    border: 0; border-radius: 6px; background: transparent;
    color: var(--dsw-alias-label-secondary); cursor: pointer;
  }
  @media (hover: hover) {
    .dsh-codex-sync { opacity: 0; pointer-events: none; }
    :hover:has(> [data-dsh-codex-footer]) .dsh-codex-sync,
    .dsh-codex-sync:focus-visible,
    .dsh-codex-sync[aria-busy="true"] { opacity: 1; pointer-events: auto; }
  }
  .dsh-codex-sync:not([aria-disabled="true"]):hover {
    background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb,currentColor 7%,transparent));
    color: var(--dsw-alias-label-primary);
  }
  .dsh-codex-sync[aria-disabled="true"] { cursor: progress; }
  .dsh-codex-sync[aria-busy="true"] .dsh-codex-sync-icon {
    animation: dsh-codex-sync-spin 800ms linear infinite;
  }
  @keyframes dsh-codex-sync-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .dsh-local-sessions-chevron { transition: none; }
    .dsh-codex-sync[aria-busy="true"] .dsh-codex-sync-icon { animation: none; }
  }
  button[data-turn-process][data-dsh-codex-timing] > span:first-child { display: none; }
  button[data-turn-process][data-dsh-codex-timing]::before { content: attr(data-dsh-codex-timing); }
`

function useAnchors() {
  const [target, setTarget] = React.useState(null)
  const [footerTarget, setFooterTarget] = React.useState(null)
  React.useLayoutEffect(() => {
    const portal = document.createElement('div')
    const footer = document.createElement('div')
    footer.setAttribute('data-dsh-codex-footer', '')
    function locate() {
      const header = document.querySelector(anchorSelector)
      if (header?.parentElement) {
        if (header.previousElementSibling !== portal) header.before(portal)
        setTarget(portal)
      } else if (portal.isConnected) {
        portal.remove()
        setTarget(null)
      }
      const account = header && document.querySelector('[data-slot="sidebar.settings"]')
      if (account?.parentElement) {
        if (account.nextElementSibling !== footer) account.after(footer)
        setFooterTarget(footer)
      } else if (footer.isConnected) {
        footer.remove()
        setFooterTarget(null)
      }
    }
    locate()
    const observer = new MutationObserver(locate)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sidebar-scrollport'] })
    return () => { observer.disconnect(); portal.remove(); footer.remove() }
  }, [])
  return { target, footerTarget }
}

function useSnapshot(source) {
  return React.useSyncExternalStore(
    React.useCallback((listener) => source.subscribe(listener), [source]),
    React.useCallback(() => source.getSnapshot(), [source]),
  )
}

function createUnreadState() {
  const key = 'dsh-codex-sidebar:unread'
  const listeners = new Set()
  function read() {
    try {
      const ids = JSON.parse(localStorage.getItem(key) || '[]')
      return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [])
    } catch {
      return new Set()
    }
  }
  let unread = read()
  function update(next) {
    if (next.size === unread.size && [...next].every((id) => unread.has(id))) return
    unread = next
    for (const listener of listeners) listener()
  }
  ctx.effect(() => {
    const refresh = (event) => { if (event.key === key || event.key === null) update(read()) }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, 'codex-sidebar: unread storage')
  return {
    getSnapshot: () => unread,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(id, value) {
      const next = read()
      if (value) next.add(id)
      else next.delete(id)
      localStorage.setItem(key, JSON.stringify([...next]))
      update(next)
    },
  }
}

function activeSessionId(ui, list) {
  return ui?.sessionId ?? ui?.binding?.sessionId ??
    list.ids.find((id) => (list.byId[id]?.retainedBy?.mainView ?? 0) > 0)
}

function UnreadDot({ sessionId, unread, locale }) {
  if (!useSnapshot(unread).has(sessionId)) return null
  return h(React.Fragment, null,
    h(StateDot, { state: 'done' }),
    h('span', { className: 'dsh-local-sessions-sr-only' }, locale().startsWith('zh') ? '未读' : 'Unread'))
}

function useExpanded(id) {
  const key = 'dsh-codex-sidebar:' + id
  const [expanded, setExpanded] = React.useState(() => localStorage.getItem(key) !== 'closed')
  return [expanded, () => {
    const next = !expanded
    setExpanded(next)
    localStorage.setItem(key, next ? 'open' : 'closed')
  }]
}

function Section({ id, label, children }) {
  const [expanded, toggle] = useExpanded(id)
  const panelId = React.useId()
  return h('section', { className: 'dsh-local-sessions-group', 'aria-label': label },
    h('button', {
      className: 'dsh-local-sessions-heading', type: 'button', onClick: toggle,
      'aria-expanded': expanded, 'aria-controls': panelId,
    }, h('span', null, label),
    h(IconTriangleRightFillRegular, { className: 'dsh-local-sessions-chevron', 'aria-hidden': true })),
    h('div', { id: panelId, hidden: !expanded }, expanded ? children : null))
}

function dateValue(value) {
  return typeof value === 'number' ? value : Date.parse(value || '') || 0
}

function importedTurnLabel(ms, zh) {
  if (ms === null) return zh ? '已完成' : 'Completed'
  const seconds = Math.floor(ms / 1000)
  if (!seconds) return zh ? '已完成，不到 1 秒' : 'Completed in <1s'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const remaining = seconds % 60
  const parts = [
    hours && (zh ? hours + ' 小时' : hours + 'h'),
    minutes && (zh ? minutes + ' 分' : minutes + 'm'),
    remaining && (zh ? remaining + ' 秒' : remaining + 's'),
  ].filter(Boolean).join(' ')
  return (zh ? '已完成，用时 ' : 'Completed in ') + parts
}

function useImportedTurnLabels(sessionId, zh) {
  React.useEffect(() => {
    if (typeof sessionId !== 'string' || !sessionId.startsWith('session-cx')) return
    let current = true
    let observer
    const attribute = 'data-dsh-codex-timing'
    const changed = new Map()
    function reset(button) {
      const original = changed.get(button)
      button.removeAttribute(attribute)
      if (original === null) button.removeAttribute('aria-label')
      else button.setAttribute('aria-label', original)
      changed.delete(button)
    }
    void call('getImportedTurnTiming', { sessionId }).then(({ turns }) => {
      if (!current || !Object.keys(turns).length) return
      function refresh() {
        for (const button of changed.keys()) if (!button.isConnected) reset(button)
        for (const button of document.querySelectorAll('button[data-turn-process]')) {
          const turn = button.getAttribute('data-turn-process')
          if (!Object.hasOwn(turns, turn)) {
            if (changed.has(button)) reset(button)
            continue
          }
          const label = importedTurnLabel(turns[turn], zh)
          if (!changed.has(button)) changed.set(button, button.getAttribute('aria-label'))
          if (button.getAttribute(attribute) !== label) button.setAttribute(attribute, label)
          if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label)
        }
      }
      refresh()
      observer = new MutationObserver(refresh)
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-turn-process'] })
    }).catch(() => {})
    return () => {
      current = false
      observer?.disconnect()
      for (const button of changed.keys()) reset(button)
    }
  }, [sessionId, zh])
}

function attachmentRules(parents, visible, pinned, archived) {
  const selectors = []
  for (const [child, parent] of Object.entries(parents || {})) {
    if (!/^session-cx[\w-]+$/.test(child) || !visible[parent] ||
        pinned.has(child) || archived.has(child) || archived.has(parent)) continue
    selectors.push('[data-sidebar-scrollport] [role="tree"] [data-row-key="session:' + child + '"]')
  }
  return selectors.length ? selectors.join(',\n') + ' { display: none; }' : ''
}

async function locateWorkspace(sessionId, workspaces, view) {
  const { items } = workspaces.list.getSnapshot()
  const workspace = items.find((item) => item.sessionIds.includes(sessionId))
  const key = workspace?.workspaceId ?? ''
  const selector = '[data-sidebar-scrollport] [data-sidebar-list-area]'
  const rowSelector = '[data-row-key="' + CSS.escape('workspace:' + key) + '"]'
  const normalize = (path) => (/^[a-z]:[/\\]/i.test(path) || path.startsWith('\\\\')
    ? path.replaceAll('\\', '/') : path).replace(/\/+$/, '')
  if (workspace) {
    const path = normalize(workspace.path)
    for (const item of items) {
      if (path.startsWith(normalize(item.path) + '/')) view.setGroupExpanded(item.workspaceId, true)
    }
  }
  view.setGroupExpanded(key, true)

  const search = document.querySelector(anchorSelector + ' input[type="text"]')
  if (search?.value) search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

  async function findRow() {
    for (let attempt = 0; attempt < 12; attempt++) {
      const row = document.querySelector(selector + ' ' + rowSelector)
      if (row?.getAttribute('aria-expanded') === 'true') return row
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
  }

  let row = await findRow()
  // A flat list has no workspace rows. An archived-only filter may hide this one.
  if (!row && !document.querySelector(selector + ' [data-row-key^="workspace:"]')) {
    view.setGroupBy('workspace')
    row = await findRow()
  }
  if (!row) {
    view.setArchivedFilter('default')
    row = await findRow()
  }
  if (!row) throw new Error('Workspace row is unavailable')
  row.scrollIntoView({ block: 'center' })
  row.focus({ preventScroll: true })
}

function Row({ id, title, isPinned, active, state, manuallyUnread, access, contextMenus, zh, disabled, onOpen, onPin }) {
  const pinAction = isPinned ? 'workspace/unpinSession' : 'workspace/pinSession'
  const permission = React.useMemo(() => access.source('session', id, pinAction), [access, id, pinAction])
  const canPin = useSnapshot(permission)
  const pinLabel = zh ? (isPinned ? '取消置顶' : '置顶会话') : (isPinned ? 'Unpin session' : 'Pin session')
  const stateLabel = state === 'ongoing' ? (zh ? '进行中' : 'Running') :
    manuallyUnread ? (zh ? '未读' : 'Unread') : (zh ? '已完成' : 'Completed')
  function showMenu(event) {
    if (event.defaultPrevented) return
    const button = event.currentTarget.querySelector('.dsh-local-sessions-open')
    const rect = event.clientX || event.clientY ? null : button.getBoundingClientRect()
    event.preventDefault()
    event.stopPropagation()
    button.focus({ preventScroll: true })
    contextMenus.open({ kind: 'session', value: { sessionId: id, displayTitle: title } },
      { x: rect?.left ?? event.clientX, y: rect?.bottom ?? event.clientY })
  }

  return h('li', { className: 'dsh-local-sessions-row', 'data-current': active, onContextMenu: showMenu },
    h('button', { className: 'dsh-local-sessions-open', type: 'button', title,
      'aria-haspopup': 'menu',
      onKeyDown: (event) => {
        if (!event.repeat && !event.nativeEvent.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey &&
            (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) showMenu(event)
      },
      'aria-current': active ? 'page' : undefined, 'aria-busy': state === 'ongoing' || undefined,
      'aria-description': state ? stateLabel : undefined, onClick: () => onOpen(id) },
    state && h('span', { className: 'dsh-local-sessions-state', title: stateLabel, 'aria-hidden': true },
      h(StateDot, { state })),
    h('span', { className: 'dsh-local-sessions-title' }, title)),
    canPin && h('button', { type: 'button', className: 'dsh-local-sessions-pin', title: pinLabel,
      'aria-label': pinLabel + ' · ' + title, 'aria-pressed': isPinned, disabled,
      onClick: () => void onPin(id, isPinned) },
    h(isPinned ? IconPinFillRegular : IconPinOutlineRegular, { size: 14, 'aria-hidden': true })))
}

function WorkspaceDialog({ sessionId, workspaces, move, zh, close, renderFactorySlot }) {
  const [destination, setDestination] = React.useState('')
  const [pickerOpen, setPickerOpen] = React.useState(false)
  const pickerAnchor = React.useRef(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState('')
  const label = zh ? '目标工作区' : 'Destination workspace'
  const chosen = workspaces.find((workspace) => workspace.workspaceId === destination)
  const canMove = chosen && !chosen.sessionIds.includes(sessionId)

  async function moveSession() {
    if (submitting || !canMove) return
    setSubmitting(true)
    setError('')
    try {
      await move(sessionId, destination)
      close()
    } catch {
      setError(zh ? '更换工作区未完成，请确认目录可用、会话已停止后重试。' :
        'The move did not finish. Check that the directory exists and the session is idle, then retry.')
    } finally {
      setSubmitting(false)
    }
  }

  return h(Modal, {
    open: true, title: zh ? '更换工作区' : 'Move to workspace',
    closeLabel: zh ? '关闭' : 'Close', onClose: () => { if (!submitting) close() },
    footer: h(React.Fragment, null,
      h(Button, { variant: 'outline', onClick: close, disabled: submitting }, zh ? '取消' : 'Cancel'),
      h(Button, { variant: 'primary', disabled: !canMove || submitting, onClick: () => void moveSession() },
        submitting ? (zh ? '正在移动' : 'Moving') : (zh ? '移动' : 'Move'))),
  },
  h('p', null, zh ? '会话会移到所选工作区，后续命令在该目录运行。聊天历史和 Session ID 会保留。' :
    'Move this session and run future commands in the selected directory. Its history and Session ID are preserved.'),
  h('p', null, h('span', { ref: pickerAnchor },
    h(Button, {
      variant: 'outline', disabled: submitting, icon: h(IconFolderCloseRegular, { size: 16 }),
      title: chosen?.path, 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': pickerOpen,
      'data-modal-autofocus': true, onClick: () => setPickerOpen((open) => !open),
    }, chosen?.title || (zh ? '选择工作区' : 'Select a workspace')))),
  renderFactorySlot('workspace.picker', {
    open: pickerOpen, anchorRef: pickerAnchor, selectedId: chosen?.workspaceId,
    onPick: (workspaceId) => { setDestination(workspaceId); setPickerOpen(false); setError('') },
    onClose: () => setPickerOpen(false),
  }),
  error && h('p', { role: 'alert' }, error))
}

function Sidebar({ sessions, workspaces, navigation, locale, sessionUi, access, contextMenus, unread, renderFactorySlot }) {
  const { target, footerTarget } = useAnchors()
  const list = useSnapshot(sessions.list)
  const workspace = useSnapshot(workspaces.list)
  const sessionStatuses = useSnapshot(sessionUi.sessionStatus)
  const unreadIds = useSnapshot(unread)
  const [showMore, setShowMore] = React.useState(false)
  const [status, setStatus] = React.useState('')
  const [pending, setPending] = React.useState(null)
  const [syncing, setSyncing] = React.useState(false)
  const [syncFailed, setSyncFailed] = React.useState(false)
  const [syncToast, setSyncToast] = React.useState(null)
  const [workspaceRequest, setWorkspaceRequest] = React.useState(null)
  const [codex, setCodex] = React.useState({ hidden: [] })
  const ui = useSnapshot(sessionUi.current)
  const zh = locale().startsWith('zh')
  const active = activeSessionId(ui, list)
  useImportedTurnLabels(active, zh)
  React.useEffect(() => contextMenus.register({
    id: 'session.dsh-codex-sidebar.moveWorkspace', target: 'session', order: 160,
    observe: ({ sessionId }) => [sessions.list, workspaces.list, access.source('session', sessionId, 'session/rename')],
    resolve({ sessionId }) {
      const session = sessions.list.getSnapshot().byId[sessionId]
      const { items, archivedSessionIds } = workspaces.list.getSnapshot()
      if (!session || session.blank || session.running || session.origin === 'subagent' ||
          archivedSessionIds.includes(sessionId) || !access.source('session', sessionId, 'session/rename').getSnapshot() ||
          !items.some((workspace) => !workspace.sessionIds.includes(sessionId))) return []
      return [{
        id: 'dsh-codex-sidebar.moveWorkspace',
        label: zh ? '更换工作区…' : 'Move to workspace…',
        icon: { key: 'dsh-codex-sidebar.moveWorkspace' },
        run: () => setWorkspaceRequest(sessionId),
      }]
    },
  }), [access, contextMenus, sessions, workspaces, zh])
  React.useEffect(() => {
    let mounted = true
    const refresh = () => {
      void call('getSidebar').then((value) => { if (mounted) setCodex(value) }).catch(() => {})
    }
    refresh()
    const stop = ctx.interval(refresh, codex.syncing ? 500 : 15000)
    return () => { mounted = false; stop() }
  }, [Boolean(codex.syncing)])
  if (!target) return null

  const archived = new Set(workspace.archivedSessionIds || [])
  const hidden = new Set(codex.hidden || [])
  const pins = (workspace.pinnedSessionIds || []).filter((id) => list.byId[id] && !archived.has(id))
  const pinned = new Set(pins)
  const recent = Object.entries(list.byId).filter(([id, value]) =>
    !pinned.has(id) && !archived.has(id) && !hidden.has(id) && !value.blank && !value.parentSessionId && value.origin !== 'subagent' &&
    value.displayTitle && dateValue(value.updatedAt) > 0)
    .sort(([leftId, left], [rightId, right]) =>
      dateValue(right.updatedAt) - dateValue(left.updatedAt) || leftId.localeCompare(rightId))

  async function syncCodex() {
    if (syncing || codex.syncing) return
    setSyncing(true)
    setSyncFailed(false)
    setSyncToast(null)
    try {
      const next = await call('syncSidebar')
      setCodex(next)
      const result = next.lastSync
      if (!result || result.failures) throw new Error('Codex sync incomplete')
      setSyncToast(result.imported || result.recovered || result.memories || result.indexed
        ? { tone: 'success', text: zh ? '同步完成' : 'Sync complete' }
        : { text: zh ? '没有新的 Codex 会话或记忆更新' : 'No new Codex conversations or memory updates' })
    } catch {
      setSyncFailed(true)
      setSyncToast({ tone: 'warning', text: zh ? 'Codex 同步未完成，请重试' : 'Codex sync incomplete. Try again.' })
    } finally { setSyncing(false) }
  }

  async function changePin(id, isPinned) {
    setPending(id)
    setStatus('')
    try {
      if (isPinned) await navigation.unpinSession(id)
      else await navigation.pinSession(id)
    } catch {
      setStatus(zh ? '无法更新会话置顶状态' : 'Could not update the pin.')
    } finally { setPending(null) }
  }

  function row(id, isPinned) {
    const session = list.byId[id]
    const activity = sessionStatuses.get(id)
    const running = activity?.running ?? session.running
    const manuallyUnread = unreadIds.has(id)
    const state = running ? 'ongoing' : (manuallyUnread || activity?.completionUnread) ? 'done' : null
    const title = session.displayTitle || (zh ? '未命名会话' : 'Untitled session')
    return h(Row, {
      id, key: id, title, isPinned, active: active === id, state, manuallyUnread,
      access, contextMenus, zh, disabled: pending !== null,
      onOpen: (sessionId) => {
        if (unread.getSnapshot().has(sessionId)) unread.set(sessionId, false)
        navigation.openSession(sessionId)
      },
      onPin: changePin,
    })
  }

  const busy = syncing || Boolean(codex.syncing)
  const syncLabel = busy ? (zh ? '正在同步 Codex 会话和记忆' : 'Syncing Codex conversations and memories') :
    syncFailed ? (zh ? 'Codex 同步未完成，点击重试' : 'Codex sync incomplete. Retry') :
      (zh ? '同步 Codex 会话和记忆' : 'Sync Codex conversations and memories')
  const syncControl = footerTarget && createPortal(h(Tooltip, {
    label: syncLabel, side: 'top', align: 'end', delayMs: 350, portal: true,
  }, h('button', {
    type: 'button', className: 'dsh-codex-sync', 'aria-label': syncLabel,
    'aria-disabled': busy, 'aria-busy': busy, onClick: () => void syncCodex(),
  }, h(busy ? IconLoadingOutlineRegular : IconRefreshOutlineRegular, {
    size: 14, className: 'dsh-codex-sync-icon', 'aria-hidden': true,
  }))), footerTarget)

  const lists = createPortal(h('div', { className: 'dsh-local-sessions' },
    h('style', null, attachmentRules(codex.attachedParents, list.byId, pinned, archived)),
    pins.length > 0 && h(Section, { id: 'pinned', label: zh ? '置顶会话' : 'Pinned sessions' },
      h('ul', { className: 'dsh-local-sessions-list' }, pins.map((id) => row(id, true)))),
    h(Section, { id: 'recent', label: zh ? '最近会话' : 'Recent sessions' },
      recent.length ? h('ul', { className: 'dsh-local-sessions-list' }, recent.slice(0, showMore ? 20 : 5).map(([id]) => row(id, false))) :
        h('p', { className: 'dsh-local-sessions-empty' }, zh ? '暂无会话' : 'No recent sessions'),
      recent.length > 5 && h('button', { type: 'button', className: 'dsh-local-sessions-more',
        'aria-expanded': showMore, onClick: () => setShowMore(!showMore) },
      zh ? (showMore ? '收起' : '显示更多') : (showMore ? 'Show fewer' : 'Show more'))),
    status && h('p', { role: 'status', className: 'dsh-local-sessions-status' }, status),
    syncToast && h(Toast, { ...syncToast, onDone: () => setSyncToast(null) })), target)
  return h(React.Fragment, null, lists, syncControl,
    workspaceRequest && h(WorkspaceDialog, {
      sessionId: workspaceRequest, workspaces: workspace.items, zh, renderFactorySlot,
      close: () => setWorkspaceRequest(null),
      move: async (sessionId, workspaceId) => {
        await call('moveWorkspace', { sessionId, workspaceId })
        await locateWorkspace(sessionId, workspaces, navigation.view).catch(() => {})
      },
    }))
}

function apply(ctx) {
  ctx.effect(() => {
    const sheet = document.createElement('style')
    sheet.textContent = style
    document.head.append(sheet)
    return () => sheet.remove()
  }, 'codex-sidebar: styles')
  const unread = createUnreadState()
  const props = {
    sessions: ctx.get('sessions'),
    workspaces: ctx.get('workspaces'),
    navigation: ctx.get('uiWorkspace'),
    sessionUi: ctx.get('uiSession'),
    access: ctx.get('remoteAccess'),
    contextMenus: ctx.get('contextMenus'),
    unread,
    locale: () => document.documentElement.lang || navigator.language,
  }
  ctx.effect(() => {
    const { sessionUi, sessions } = props
    const active = () => activeSessionId(sessionUi.current.getSnapshot(), sessions.list.getSnapshot())
    let previous = active()
    const readOnOpen = () => {
      const next = active()
      if (next === previous) return
      previous = next
      if (next && unread.getSnapshot().has(next)) unread.set(next, false)
    }
    const stopUi = sessionUi.current.subscribe(readOnOpen)
    const stopList = sessions.list.subscribe(readOnOpen)
    return () => { stopUi(); stopList() }
  }, 'codex-sidebar: clear unread when opened')
  ctx.slots.inject('sidebar.session.row.leading', () => ctx.slots.register(
    { name: 'sidebar.session.row.leading', id: 'dsh-codex-sidebar.unread' },
    ({ sessionId }) => h(UnreadDot, { sessionId, unread, locale: props.locale }),
  ))
  ctx.slots.inject('contextMenu.icon', () => ctx.slots.register(
    { name: 'contextMenu.icon', key: 'dsh-codex-sidebar.unread' },
    () => h(StateDot, { state: 'done' }),
  ))
  ctx.effect(() => props.contextMenus.register({
    id: 'session.dsh-codex-sidebar.unread', target: 'session', order: 170,
    observe: () => [props.sessions.list, props.workspaces.list, unread],
    resolve: ({ sessionId }) => {
      const session = props.sessions.list.getSnapshot().byId[sessionId]
      if (!session || session.blank || props.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId)) return []
      const marked = unread.getSnapshot().has(sessionId)
      const zh = props.locale().startsWith('zh')
      return [{
        id: 'dsh-codex-sidebar.unread',
        label: marked ? (zh ? '标记为已读' : 'Mark as read') : (zh ? '标记为未读' : 'Mark as unread'),
        icon: { key: 'dsh-codex-sidebar.unread' },
        run: () => unread.set(sessionId, !marked),
      }]
    },
  }), 'codex-sidebar: unread menu')
  const icon = 'dsh-codex-sidebar.locateWorkspace'
  ctx.slots.inject('contextMenu.icon', () => ctx.slots.register(
    { name: 'contextMenu.icon', key: icon }, () => h(IconFolderOpenRegular, { size: 14 }),
  ))
  ctx.slots.inject('contextMenu.icon', () => ctx.slots.register(
    { name: 'contextMenu.icon', key: 'dsh-codex-sidebar.moveWorkspace' },
    () => h(IconProjectAddOutlineRegular, { size: 14 }),
  ))
  ctx.effect(() => props.contextMenus.register({
    id: 'session.dsh-codex-sidebar.locateWorkspace', target: 'session', order: 150,
    observe: () => [props.sessions.list, props.workspaces.list],
    resolve: ({ sessionId }) => {
      const session = props.sessions.list.getSnapshot().byId[sessionId]
      if (!session || session.blank || session.origin === 'subagent' || session.parentId ||
          props.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId)) return []
      return [{
        id: 'dsh-codex-sidebar.locateWorkspace',
        label: props.locale().startsWith('zh') ? '定位工作区' : 'Locate workspace',
        icon: { key: icon },
        run: () => locateWorkspace(sessionId, props.workspaces, props.navigation.view),
      }]
    },
  }), 'codex-sidebar: locate workspace menu')
  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register(
    { name: 'sidebar.footer.action', id: 'dsh-codex-sidebar' },
    ({ renderFactorySlot }) => h(Sidebar, { ...props, renderFactorySlot }),
  ))
}

apply(ctx)
}

const schema = {
  parse(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError('Codex sidebar requires an object')
    }
    return value
  },
}

const codec = {
  mode: 'strict',
  typeSymbol: 'dsh-codex-sidebar#SidebarObject',
  create: () => schema,
  schema,
}

const SIDEBAR_REMOTE = {
  package: 'dsh-codex-sidebar',
  descriptors: ['getSidebar', 'syncSidebar', 'getImportedTurnTiming', 'moveWorkspace'].map((method) => ({
    id: 'dsh-codex-sidebar#codexSidebar/' + method,
    service: 'codexSidebar',
    namespace: 'codexSidebar',
    method,
    invocation: { kind: 'direct' },
    parameters: ['getImportedTurnTiming', 'moveWorkspace'].includes(method) ?
      [{ name: 'args', wire: 'args', source: 'json', codec }] : [],
    result: codec,
  })),
}

    return module.exports;
  }
});
