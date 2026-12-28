import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Remote, RemoteError, TypertRemoteService, principalOf } from '@deepseek-ai/dsh-typert-protocol'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { createLogic } from './logic.js'
import { indexMigratedSessions, sourceMetadata } from './local-projections.js'
import { createWorkspaceMover } from './workspace-move.js'

export const name = 'dsh-codex-sidebar'
export const inject = ['std:timer', 'tools', 'sessionPersistence', 'workspaceRegistry',
  'sessionProjectionCache', 'sessionProjections', 'sessionData', 'sessionController', 'sessions', 'workingDirectory']

class CodexSidebarService extends TypertRemoteService {
  constructor(ctx, actions) {
    super(ctx, 'codexSidebar')
    this.actions = actions
  }

  checkOwner() {
    if (principalOf(this.ctx.invocation)) {
      throw new RemoteError('gateway/forbidden', 'Session Assistant actions are available to the DSH owner.')
    }
  }

  getSidebar() { this.checkOwner(); return this.actions.get() }
  syncSidebar() { this.checkOwner(); return this.actions.sync() }
  getImportedTurnTiming(args) { this.checkOwner(); return this.actions.turnTiming(args) }
  moveWorkspace(args) { this.checkOwner(); return this.actions.moveWorkspace(args) }
}

for (const method of ['getSidebar', 'syncSidebar', 'getImportedTurnTiming', 'moveWorkspace']) {
  Remote(method)(CodexSidebarService.prototype[method], {
    kind: 'method', name: method, static: false, private: false,
    addInitializer(initializer) {
      // Register the decorator's prototype metadata before DSH mounts the service.
      initializer.call(Object.create(CodexSidebarService.prototype))
    },
  })
}

function readJson(path, fallback) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback
}

export async function apply(ctx, config = {}) {
  const home = resolveDshHome()
  const logic = createLogic(ctx, {
    ...config,
    outputDir: config.outputDir || join(home, 'codex-sidebar'),
    localSidebarIntegration: true,
  }, home)
  let active = true
  let running = null
  let lastSync = null

  function snapshot() {
    const current = logic.getState({}).config
    return { current, state: readJson(join(current.outputDir, 'state.json'), { sessions: {} }) }
  }

  function get() {
    const { current, state } = snapshot()
    const attachedParents = {}
    if (!current.codexDir) return { hidden: [], attachedParents, lastSync, syncing: running !== null }
    const source = sourceMetadata(current.codexDir)
    const hidden = []
    const imported = new Map(Object.entries(state.sessions).filter(([, entry]) => entry.dshSessionId)
      .map(([key, entry]) => [key.split('::', 1)[0], entry.dshSessionId]))
    for (const [key, entry] of Object.entries(state.sessions)) {
      const metadata = source.get(key.split('::', 1)[0])
      if (!entry.dshSessionId || !metadata) continue
      if (metadata.attached_thread_parent_id || metadata.archived) hidden.push(entry.dshSessionId)
      const parent = imported.get(metadata.attached_thread_parent_id)
      if (parent && parent !== entry.dshSessionId) attachedParents[entry.dshSessionId] = parent
    }
    return { hidden, attachedParents, lastSync, syncing: running !== null }
  }

  function turnTiming(args) {
    const id = args?.sessionId
    if (typeof id !== 'string' || id.length > 200) return { turns: {} }
    const { state } = snapshot()
    const entry = Object.values(state.sessions).find((item) => item.dshSessionId === id)
    return entry ? logic.getImportedTurnTiming(entry) : { turns: {} }
  }

  function sync() {
    if (running) return running
    running = (async () => {
      const before = snapshot()
      if (!before.current.codexDir) throw new Error('Codex data directory was not found.')
      const source = sourceMetadata(before.current.codexDir)
      const indexPath = join(before.current.outputDir, 'sidebar-index.json')
      const indexed = new Set(readJson(indexPath, []))
      const result = await logic.syncNow({ trigger: 'sidebar-incremental' })
      const status = result.status.lastSyncResult
      if (!status?.ok) throw new Error(status?.error?.message || 'Codex sync failed')
      const { current, state } = snapshot()
      const candidates = new Set(Object.values(state.sessions).map((entry) => entry.dshSessionId)
        .filter((id) => id && !indexed.has(id)))
      const ids = [...candidates]
      const progressPath = join(current.outputDir, 'sidebar-index-progress.json')
      const progress = { total: ids.length, processed: 0, indexed: 0, failures: 0, reasons: {} }
      function save(path, value) {
        const draft = path + '.' + process.pid + '.tmp'
        writeFileSync(draft, JSON.stringify(value), 'utf8')
        renameSync(draft, path)
      }
      if (ids.length) save(progressPath, progress)
      while (progress.processed < ids.length && active) {
        const batch = new Set(ids.slice(progress.processed, progress.processed + 10))
        const review = await indexMigratedSessions(ctx, state, current.codexDir, batch, source)
        if (!active) break
        const failed = new Set(review.failures.map(failure => failure.id))
        for (const id of batch) if (!failed.has(id)) indexed.add(id)
        for (const { stage } of review.failures) {
          progress.reasons[stage] = (progress.reasons[stage] || 0) + 1
        }
        progress.indexed += review.indexed
        progress.failures += failed.size
        progress.processed += batch.size
        save(indexPath, [...indexed])
        save(progressPath, progress)
      }
      lastSync = {
        at: Date.now(),
        imported: status.dsh.imported,
        recovered: status.dsh.recovered,
        indexed: progress.indexed,
        memories: status.memories.copied,
        failures: status.sessions.failed + status.dsh.failed + progress.failures,
      }
      return { ...get(), syncing: false }
    })().finally(() => { running = null })
    return running
  }

  await logic.init()
  const moveWorkspace = await createWorkspaceMover(ctx, snapshot().current.outputDir)
  new CodexSidebarService(ctx, { get, sync, turnTiming, moveWorkspace })
  ctx.effect(() => () => { active = false; logic.dispose() }, 'codex-sidebar: cleanup')
  ctx.effect(() => ctx.tools.register({
    name: 'codex_memory_search',
    description: 'Search local Markdown memories imported from Codex. Returns excerpts as historical reference.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string', minLength: 1, maxLength: 160 } },
      required: ['query'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render(_args, value) { return [{ type: 'text', text: JSON.stringify(value) }] },
    },
    execute({ query }) { return { matches: logic.searchMigratedMemory(query) } },
  }), 'codex-sidebar: memory search')
  if (config.autoImportOnStart !== false && active && snapshot().current.codexDir) {
    void sync().catch((error) => ctx.logger.warn('Codex sidebar import:', error.message))
  }
}
