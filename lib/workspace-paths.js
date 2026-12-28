import { existsSync } from 'node:fs'

/** Normalize a directory spelling for comparison across separators and trailing slashes. */
export function normalizeDir(value) {
  return String(value ?? '').replaceAll('\\', '/').replace(/\/+$/, '')
}

/** Compare two directory spellings; Windows paths are case-insensitive. */
export function sameDir(left, right) {
  const a = normalizeDir(left)
  const b = normalizeDir(right)
  if (a === '' || b === '') return a === b
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

/**
 * Main directory of a Workspace. DSH 0.4 moved the directory out of the
 * Workspace record into its default environment; older releases expose
 * `workspace.path` directly.
 */
export function workspaceDirectory(registry, workspace) {
  if (!workspace) return ''
  try {
    const environments = registry?.environments
    if (environments && typeof environments.mainDirectory === 'function' && workspace.defaultEnvironmentId !== undefined) {
      const dir = environments.mainDirectory(workspace.defaultEnvironmentId)
      if (typeof dir === 'string' && dir !== '') return dir
    }
  } catch {
    // Fall through to the legacy path field.
  }
  return typeof workspace.path === 'string' ? workspace.path : ''
}

/** Whether the durable Workspace account names a session. */
export function workspaceAccounts(workspace, sessionId) {
  if (!workspace) return false
  if (typeof workspace.accounts === 'function') {
    try {
      if (workspace.accounts(sessionId)) return true
    } catch {
      // Fall through to the record snapshot.
    }
  }
  if (Array.isArray(workspace.record?.sessionIds)) return workspace.record.sessionIds.includes(sessionId)
  if (Array.isArray(workspace.sessionIds)) return workspace.sessionIds.includes(sessionId)
  return false
}

/** Whether the destination Workspace directory currently exists. */
export async function workspaceAvailable(registry, workspace, dir) {
  if (typeof workspace?.status === 'function') {
    try {
      if (await workspace.status() !== 'ok') return false
    } catch {
      return false
    }
  }
  const environments = registry?.environments
  if (environments && typeof environments.unavailable === 'function' && dir) {
    try {
      const missing = await environments.unavailable([{ kind: 'dir', path: dir }])
      return !Array.isArray(missing) || missing.length === 0
    } catch {
      // Fall through to the direct filesystem check.
    }
  }
  return dir !== '' && existsSync(dir)
}
