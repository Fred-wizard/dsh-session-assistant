import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { runInNewContext } from 'node:vm'
import { indexMigratedSessions } from '../lib/local-projections.js'

test('the packaged sidebar declares the DSH 0.4 timer and status services and its client module', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  let plugin
  runInNewContext(source, { window: { __ModuleLoader__: { load(entry) { plugin = entry.factory(() => ({})) } } } })
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session-status'))
  assert.ok(plugin.inject.includes('std:timer'))
  assert.ok(plugin.inject.includes('uiSession:sessionStatus'))
  assert.ok(!plugin.inject.includes('timer'))
  assert.ok(!plugin.inject.includes('uiSession.sessionStatus'))
})

test('the packaged plugin declares DSH 0.4 compatibility', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  assert.equal(manifest.engines.dsh, '^0.4.0-rc.1')
  for (const [name, range] of Object.entries(manifest.peerDependencies ?? {})) {
    if (name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-')) assert.equal(range, '*')
  }
})

test('the packaged sidebar follows the DSH 0.4 session key and list activity events', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.match(source, /function activeSessionId\(ui, list\) \{\s*return ui\?\.key \?\?/)
  assert.match(source, /api-session\/activity/)
  assert.match(source, /ctx\.get\('remote:codexSidebar'\)/)
})

test('the packaged sidebar reads completion status from the DSH 0.4 status service', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.match(source, /sessionStatus: ctx\.get\('uiSession:sessionStatus'\)/)
  assert.match(source, /useSnapshot\(sessionStatus \|\| sessionUi\.sessionStatus\)/)
})

test('the host plugin injects the DSH 0.4 std:timer service and no removed workspace APIs', () => {
  const host = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')
  const mover = readFileSync(new URL('../lib/workspace-move.js', import.meta.url), 'utf8')
  assert.match(host, /export const inject = \['std:timer'/)
  assert.doesNotMatch(host, /export const inject = \[[^\]]*'timer'/)
  assert.match(mover, /workspaceDirectory\(/)
  assert.doesNotMatch(mover, /target\?\.path|target\.status\(\)|candidateMatches|host\.readSessionHeader/)
})

test('preview selection menu is offered for any right-click inside the preview with a selection', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.match(source, /data-textpreview-body/)
  assert.match(source, /closest\('\[data-sidebar-right-session\]'\)/)
  assert.doesNotMatch(source, /getClientRects\(\)/)
  assert.match(source, /addEventListener\('pointerdown', remember, true\)/)
})

test('a cold import publishes DSH 0.3 stored rows without rewriting the original state cells', async t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-projection-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const db = new DatabaseSync(join(root, 'state_5.sqlite'))
  db.exec('CREATE TABLE threads (id, name, updated_at_ms, updated_at, attached_thread_parent_id, archived)')
  db.exec("INSERT INTO threads VALUES ('source', 'Saved', 300, 0, NULL, 0)")
  db.close()
  const header = { id: 'one', createdAt: 100, version: 4, isSeeded: false }
  const cell = Object.freeze({ lastPromptAt: 150 })
  const published = []
  const services = {
    sessionPersistence: { open() { assert.fail('A matching title must not open a writer') } },
    sessionProjections: { getProjectionsFromCache() {} },
    sessionProjectionCache: { async put(id, identity, rows) { published.push({ id, identity, rows }) } },
    sessionController: { listState: { summarizeCold: ({ header }) => ({ sessionId: header.id }) } },
  }
  const ctx = { get: key => services[key], emit: (...args) => published.push(args),
    sessionData: { async open(id, options) {
      assert.equal(options.mode, 'read')
      return { header, readEvents: async () => [{ type: 'session/title', data: { title: 'Saved' } }],
        inheritedEventCount: 0, seq: 1, persistedEventCount: 1, getStates: () => ({
        states: { sessionListMetadata: cell, transient: 'not stored' },
        meta: { sessionListMetadata: { seq: 0, stateVersion: 3 }, transient: { seq: 0 } },
      }) }
    } } }
  const result = await indexMigratedSessions(ctx, { sessions: { source: { dshSessionId: 'one' } } }, root)
  assert.deepEqual(result.failures, [])
  assert.deepEqual(published[0].rows, { sessionListMetadata: { seq: 0, ver: 3, val: { lastPromptAt: 300 } } })
  assert.deepEqual(published[1], ['api-session/added', { sessionId: 'one' }])
  assert.equal(cell.lastPromptAt, 150)
})
