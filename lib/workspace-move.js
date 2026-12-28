import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { sameDir, workspaceAccounts, workspaceAvailable, workspaceDirectory } from './workspace-paths.js'

export async function createWorkspaceMover(ctx, dataDir) {
  const registry = ctx.get('workspaceRegistry')
  const persistence = ctx.get('sessionPersistence')
  const controller = ctx.get('sessionController')
  const sessions = ctx.get('sessions')
  const directory = ctx.get('workingDirectory')
  const file = join(dataDir, 'workspace-moves.json')
  const moves = new Map()
  try {
    for (const entry of JSON.parse(readFileSync(file, 'utf8'))) moves.set(entry.sessionId, entry)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  function save(id, entry) {
    const next = new Map(moves)
    if (entry) next.set(id, entry)
    else next.delete(id)
    mkdirSync(dataDir, { recursive: true })
    const draft = file + '.' + process.pid + '.tmp'
    writeFileSync(draft, JSON.stringify([...next.values()]), { encoding: 'utf8', mode: 0o600 })
    renameSync(draft, file)
    if (entry) moves.set(id, entry)
    else moves.delete(id)
  }

  const targetOf = (entry) => {
    if (!entry) return undefined
    const target = registry.get(entry.workspaceId)
    if (!target) return undefined
    const dir = workspaceDirectory(registry, target)
    return dir !== '' && (entry.path === undefined || sameDir(dir, entry.path)) ? target : undefined
  }
  const workspaceOf = (id) => {
    const entry = moves.get(id)
    return targetOf(entry?.phase === 'directory' ? entry.previous : entry)
  }

  async function finish(entry) {
    const { sessionId } = entry
    const target = targetOf(entry)
    if (!target) throw new RemoteError('workspace/not-found', 'The destination workspace is unavailable.')
    // Detach first: the native registry keeps at most one durable owner per session.
    for (const workspace of registry.list()) {
      if (workspace.id !== target.id && workspaceAccounts(workspace, sessionId)) {
        await workspace.detachSession(sessionId)
      }
    }
    await target.attachSession(sessionId)
    save(sessionId, { sessionId, workspaceId: target.id, path: workspaceDirectory(registry, target) })
  }

  async function recover(entry) {
    if (entry.phase === 'directory') {
      const handle = await persistence.open(entry.sessionId, 'read')
      let cwd
      try {
        const { events } = await handle.read()
        const change = events.findLast((event) =>
          (event.type === 'workspace-root/change' || event.type === 'working-directory/change') &&
          typeof event.data?.cwd === 'string')
        cwd = change?.data?.cwd ?? handle.header?.cwd
      } finally {
        await handle.close()
      }
      if (!sameDir(cwd, entry.path)) {
        save(entry.sessionId, entry.previous)
        return
      }
      entry = { ...entry, phase: 'membership' }
      save(entry.sessionId, entry)
    }
    if (entry.phase === 'membership' && targetOf(entry)) await finish(entry)
  }

  for (const entry of moves.values()) {
    if (entry.phase) {
      try { await recover(entry) } catch (error) { ctx.logger.warn('Pending workspace move:', error.message) }
    }
  }

  const inFlight = new Set()
  return async (args) => {
    const { sessionId, workspaceId } = args || {}
    if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 200 ||
        typeof workspaceId !== 'string' || !workspaceId || workspaceId.length > 200) {
      throw new RemoteError('gateway/bad-request', 'A session and destination workspace are required.')
    }
    const target = registry.get(workspaceId)
    const dir = workspaceDirectory(registry, target)
    if (!target || !(await workspaceAvailable(registry, target, dir))) {
      throw new RemoteError('workspace/not-found', 'The destination workspace directory is unavailable.')
    }
    if (inFlight.has(sessionId) || registry.archivedSessionIds.includes(sessionId)) {
      throw new RemoteError('session/conflict', 'The session is unavailable for moving.')
    }
    inFlight.add(sessionId)
    try {
      const pending = moves.get(sessionId)
      if (pending?.phase) await recover(pending)
      const result = await controller.resolveAgent(sessionId)
      if (result.error) throw result.error
      const { agent } = result
      if (agent.status === 'running') throw new RemoteError('session/conflict', 'Wait for the session to finish first.')
      const entry = { sessionId, workspaceId, path: dir, phase: 'directory', previous: moves.get(sessionId) }
      save(sessionId, entry)
      const cwd = await directory.set(agent, dir)
      if (!sameDir(cwd, dir)) throw new RemoteError('session/conflict', 'The new working directory did not match the workspace.')
      await sessions.flush(agent.session)
      const moved = { ...entry, phase: 'membership' }
      save(sessionId, moved)
      await finish(moved)
      return { sessionId, workspaceId }
    } finally {
      inFlight.delete(sessionId)
    }
  }
}
