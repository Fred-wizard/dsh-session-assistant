import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { normalizeDir, sameDir, workspaceAccounts, workspaceAvailable, workspaceDirectory } from '../lib/workspace-paths.js'
import { createLogic } from '../lib/logic.js'

test('workspace directory resolves through the DSH 0.4 default environment', () => {
  const registry = {
    environments: {
      mainDirectory(id) {
        assert.equal(id, 'env-1')
        return 'D:\\work\\alpha'
      },
    },
  }
  const workspace = { id: 'ws-1', defaultEnvironmentId: 'env-1', title: 'Alpha' }
  assert.equal(workspaceDirectory(registry, workspace), 'D:\\work\\alpha')
})

test('workspace directory falls back to the legacy path field', () => {
  assert.equal(workspaceDirectory({}, { id: 'ws-legacy', path: 'D:\\work\\legacy' }), 'D:\\work\\legacy')
  assert.equal(workspaceDirectory({ environments: { mainDirectory() { throw new Error('unknown environment') } } },
    { defaultEnvironmentId: 'missing', path: 'D:\\fallback' }), 'D:\\fallback')
})

test('workspace accounts reads the 0.4 accounts() and legacy record snapshot', () => {
  assert.equal(workspaceAccounts({ accounts: (id) => id === 's1' }, 's1'), true)
  assert.equal(workspaceAccounts({ accounts: () => false, sessionIds: ['s1'] }, 's1'), true)
  assert.equal(workspaceAccounts({ record: { sessionIds: ['s2'] } }, 's2'), true)
  assert.equal(workspaceAccounts({ record: { sessionIds: ['s2'] } }, 's9'), false)
})

test('workspace availability uses environments.unavailable and the legacy status()', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-ws-avail-'))
  try {
    const present = {
      environments: { async unavailable(resources) { return resources.filter((r) => r.path !== dir) } },
    }
    assert.equal(await workspaceAvailable(present, {}, dir), true)
    assert.equal(await workspaceAvailable(present, {}, join(dir, 'missing')), false)
    assert.equal(await workspaceAvailable({}, { status: async () => 'missing' }, dir), false)
    assert.equal(await workspaceAvailable({}, { status: async () => 'ok' }, dir), true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('directory comparison normalizes separators and Windows case', () => {
  assert.equal(normalizeDir('D:\\work\\alpha\\'), 'D:/work/alpha')
  assert.equal(sameDir('D:\\work\\alpha\\', 'D:/work/alpha'), true)
  assert.equal(sameDir('D:\\work\\alpha', 'E:\\work\\alpha'), false)
  assert.equal(sameDir('', 'D:/work/alpha'), false)
  assert.equal(sameDir('d:/WORK/alpha', 'D:/work/alpha'), process.platform === 'win32')
})

test('listDshProjects reads DSH 0.4 workspace ids, titles, main directories and session ids', async () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-projects-'))
  try {
    const workspace = {
      id: 'ws-1',
      title: 'Alpha Project',
      defaultEnvironmentId: 'env-1',
      sessionIds: ['s1', 's2'],
      record: { title: 'Alpha Project', defaultEnvironmentId: 'env-1', sessionIds: ['s1', 's2', 's3'] },
      async accounts(id) { return ['s1', 's2', 's3'].includes(id) },
    }
    const workspaceRegistry = {
      list: () => [workspace],
      archivedSessionIds: ['s3'],
      environments: { mainDirectory: (id) => { assert.equal(id, 'env-1'); return 'D:\\work\\alpha' } },
    }
    const ctx = { get: (name) => ({ workspaceRegistry }[name]), interval: () => () => {}, timeout: () => {} }
    const logic = createLogic(ctx, { bridgeEnabled: false, language: 'zh' }, root)
    const result = await logic.listDshProjects()
    assert.equal(result.ok, true)
    assert.deepEqual(result.projects, [{
      key: 'ws-1',
      path: 'D:\\work\\alpha',
      name: 'Alpha Project',
      sessionIds: ['s1', 's2'],
      sessionCount: 2,
    }])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
