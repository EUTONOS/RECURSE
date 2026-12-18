export const workspaceLimits = { projects: 50, files: 100, bytes: 65536, name: 80, path: 200 } as const

export type WorkspaceProject = {
  project_id: string
  name: string
  created: number
  updated: number
  file_count: number
  bytes: number
}

export type WorkspaceFile = { path: string; revision: number; bytes: number; updated: number }
export type WorkspaceDocument = WorkspaceFile & { content: string }

// Use portable archive names. A file is always relative to its project.
const device = /^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(?: *\.|$)/i
const invalid = /[<>:"\\|?*\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u
export function validWorkspacePath(path: unknown): path is string {
  if (typeof path !== 'string' || !path || path.length > workspaceLimits.path || invalid.test(path)) return false
  return path.split('/').every(part =>
    part && part === part.trim() && !part.endsWith('.') && !device.test(part)
    && new TextEncoder().encode(part).length <= 255
  )
}

// Check the whole batch before any writes, using the same portable naming rules as storage.
export function validateWorkspacePaths(paths: string[]) {
  const keys = new Set<string>()
  for (const original of paths) {
    const path = original.normalize('NFC')
    if (!validWorkspacePath(path)) throw Error(`Invalid file path: ${original}`)
    const key = path.toUpperCase()
    if (keys.has(key)) throw Error(`Duplicate or case-conflicting path: ${path}`)
    keys.add(key)
  }
  for (const key of keys) {
    for (let slash = key.indexOf('/'); slash >= 0; slash = key.indexOf('/', slash + 1)) {
      if (keys.has(key.slice(0, slash))) throw Error('A path is both a file and a folder.')
    }
  }
}

// Reject common accidental credentials and repository metadata before browser
// import. This is a filename safeguard, not a content/secret scanner.
export function validateWorkspaceImportPaths(paths: string[]) {
  validateWorkspacePaths(paths)
  for (const path of paths) {
    const parts = path.normalize('NFC').toLowerCase().split('/')
    const file = parts.at(-1)!
    const template = /\.(?:example|sample|template)$/.test(file)
    const environment = /^\.env(?:\.|$)|^\.dev\.vars(?:\.|$)/
    const privateKey = /^id_(?:rsa|dsa|ecdsa(?:_sk)?|ed25519(?:_sk)?)$/
    if (parts.some(part => ['.git', '.hg', '.svn', '.ssh'].includes(part)) ||
        (environment.test(file) && !template) ||
        ['.netrc', '_netrc', '.pypirc'].includes(file) ||
        (parts.includes('.aws') && file === 'credentials') ||
        (parts.includes('.kube') && file === 'config') ||
        privateKey.test(file) || /\.(?:pfx|p12)$/.test(file)) {
      throw Error(`Potential credential or repository metadata: ${path}. Remove it from the import selection; review and sanitize the remaining files before importing.`)
    }
  }
}

export function portableArchiveName(name: string) {
  const stem = name.normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu, '_').trim().replace(/[. ]+$/, '')
  const candidate = `${stem || 'project'}.zip`
  return validWorkspacePath(candidate) ? candidate : 'project.zip'
}
