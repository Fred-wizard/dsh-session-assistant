import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'

export function sourceMetadata(codexDir) {
  const rows = new Map()
  let db
  try {
    db = new DatabaseSync(join(codexDir, 'state_5.sqlite'), { readOnly: true })
    for (const row of db.prepare('SELECT id, name, updated_at_ms, updated_at, attached_thread_parent_id, archived FROM threads').all()) {
      rows.set(row.id, row)
    }
  } finally {
    db?.close()
  }
  return rows
}

export async function indexMigratedSessions(ctx, state, codexDir, onlyIds, source = sourceMetadata(codexDir)) {
  const cache = ctx.get('sessionProjectionCache')
  const projections = ctx.get('sessionProjections')
  const persistence = ctx.get('sessionPersistence')
  if (!cache || !projections || !persistence) {
    throw new Error('DSH session projection services are unavailable')
  }

  const results = { indexed: 0, alreadyIndexed: 0, titlesAligned: 0, empty: [], failures: [] }
  for (const [sourceKey, entry] of Object.entries(state.sessions)) {
    const id = entry.dshSessionId
    if (!id || (onlyIds && !onlyIds.has(id))) continue
    let handle
    let stage = 'read'
    try {
      let data = await ctx.sessionData.open(id, { mode: 'read' })
      const header = data.header
      if (data.persistedEventCount !== undefined && data.seq !== data.persistedEventCount) {
        throw new Error('Session has an unfinished turn; retry indexing after it is closed.')
      }
      const metadata = source.get(sourceKey.split('::', 1)[0])
      const current = projections.getProjectionsFromCache(header)?.values
      const title = metadata?.name?.trim()
      const fromFile = Math.max(0, ...Object.values(entry.files || {}).map((file) => Math.trunc(Number(file.version)) || 0))
      const updatedAt = metadata?.updated_at_ms || (metadata?.updated_at ? metadata.updated_at * 1000 : fromFile)
      if (current?.sessionListMetadata?.lastPromptAt && current?.title &&
          (!title || current.title === title) && (!updatedAt || current.sessionListMetadata.lastPromptAt === updatedAt)) {
        results.alreadyIndexed++
        continue
      }
      const events = await data.readEvents()
      if (!events?.length) {
        results.empty.push(id)
        continue
      }
      const oldTitle = events.findLast((event) => event.type === 'session/title')
      if (title && oldTitle?.data.title !== title && oldTitle?.data.source?.kind !== 'user') {
        stage = 'title'
        handle = await persistence.open(id, 'write')
        if ((await handle.read()).events.length !== events.length) {
          throw new Error('Session changed while preparing the title.')
        }
        const event = {
          type: 'session/title',
          seq: events.length,
          time: Math.max(events.at(-1).time, updatedAt),
          data: { title, messageSeqs: [], source: { kind: 'user' } },
        }
        await handle.append([event])
        await handle.flush()
        await handle.close()
        handle = undefined
        data = await ctx.sessionData.open(id, { mode: 'read' })
        results.titlesAligned++
      }
      stage = 'states'
      const snapshot = data.getStates()
      const rows = {}
      for (const [key, meta] of Object.entries(snapshot.meta)) {
        if (meta.stateVersion === undefined) continue
        rows[key] = { ver: meta.stateVersion, seq: meta.seq, val: structuredClone(snapshot.states[key]) }
      }
      const listRow = rows.sessionListMetadata
      if (listRow && updatedAt > 0) {
        listRow.val = { ...listRow.val, lastPromptAt: Math.max(header.createdAt, updatedAt) }
      }
      stage = 'cache'
      await cache.put(id, {
        formatVersion: header.version,
        createdAt: header.createdAt,
        cwd: header.cwd,
        isSeeded: header.isSeeded,
        inheritedEventCount: data.inheritedEventCount,
      }, rows)
      stage = 'notify'
      const controller = ctx.get('sessionController')
      if (controller?.listState?.summarizeCold) {
        ctx.emit('api-session/added', controller.listState.summarizeCold({ header, formatStatus: 'current' }))
      }
      results.indexed++
    } catch (error) {
      results.failures.push({ id, stage, error: error.message })
    } finally {
      try { await handle?.close() } catch (error) {
        results.failures.push({ id, stage: 'close', error: 'Close: ' + error.message })
      }
    }
  }
  return results
}
