import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'

export async function createWorkspaceMover(ctx, dataDir) {
  const registry = ctx.get('workspaceRegistry')
  const persistence = ctx.get('sessionPersistence')
  const controller = ctx.get('sessionController')
  const sessions = ctx.get('sessions')
  const directory = ctx.get('workingDirectory')
  const host = registry.host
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
    const target = entry && registry.get(entry.workspaceId)
    return target?.path === entry?.path ? target : undefined
  }
  const workspaceOf = (id) => {
    const entry = moves.get(id)
    return targetOf(entry?.phase === 'directory' ? entry.previous : entry)
  }

  // rc.5 uses immutable creation cwd for membership. Keep its stored Session
  // header and native registry operations, and resolve moved sessions by their
  // explicitly saved destination when the registry validates membership.
  const { candidateMatches, readSessionHeader } = host
  const matches = (id, path) => {
    const workspace = workspaceOf(id)
    return workspace ? workspace.path === path : candidateMatches(id, path)
  }
  const readHeader = async (id) => {
    const header = await readSessionHeader(id)
    const workspace = workspaceOf(id)
    return workspace ? { ...header, cwd: workspace.path } : header
  }
  ctx.effect(() => {
    host.candidateMatches = matches
    host.readSessionHeader = readHeader
    return () => {
      if (host.candidateMatches === matches) host.candidateMatches = candidateMatches
      if (host.readSessionHeader === readHeader) host.readSessionHeader = readSessionHeader
    }
  }, 'codex-sidebar: workspace membership')

  async function finish(entry) {
    const { sessionId } = entry
    const target = targetOf(entry)
    if (!target) throw new RemoteError('workspace/not-found', 'The destination workspace is unavailable.')
    // Detach first: the native registry requires at most one durable owner.
    for (const workspace of registry.list()) {
      if (workspace.id !== target.id && workspace.record.sessionIds.includes(sessionId)) {
        await workspace.detachSession(sessionId)
      }
    }
    await target.attachSession(sessionId)
    save(sessionId, { sessionId, workspaceId: target.id, path: target.path })
  }

  async function recover(entry) {
    if (entry.phase === 'directory') {
      const handle = await persistence.open(entry.sessionId, 'read')
      let cwd
      try {
        const { events } = await handle.read()
        cwd = events.findLast((event) => event.type === 'working-directory/change')?.data.cwd ?? handle.header.cwd
      } finally {
        await handle.close()
      }
      if (cwd !== entry.path) {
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
    if (!target || await target.status() !== 'ok') {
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
      const entry = { sessionId, workspaceId, path: target.path, phase: 'directory', previous: moves.get(sessionId) }
      save(sessionId, entry)
      const cwd = await directory.set(agent, target.path)
      if (cwd !== target.path) throw new RemoteError('session/conflict', 'The new working directory did not match the workspace.')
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
