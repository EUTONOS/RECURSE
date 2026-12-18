export type RecoveryDraft = { projectId: string; basePath: string; baseRevision: number; path: string; content: string }
export const recoveryKey = (projectId: string) => `recurse-draft:${projectId}`

// sessionStorage is untrusted and may outlive the page that wrote it.
export function parseRecovery(raw: string | null, projectId: string): RecoveryDraft | undefined {
  if (!raw) return
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return
    const v = value as Record<string, unknown>
    if (v.projectId !== projectId || typeof v.basePath !== 'string' || typeof v.path !== 'string' ||
        typeof v.content !== 'string' || typeof v.baseRevision !== 'number' ||
        !Number.isSafeInteger(v.baseRevision) || v.baseRevision < 0 ||
        (v.baseRevision > 0 && (!v.basePath || v.path !== v.basePath)) ||
        (v.baseRevision === 0 && v.basePath !== '')) return
    return v as RecoveryDraft
  } catch { return }
}
