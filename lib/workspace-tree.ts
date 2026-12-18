import type { WorkspaceFile } from './workspace-contract.ts'

export type WorkspaceFolder = {
  name: string
  path: string
  folders: WorkspaceFolder[]
  files: WorkspaceFile[]
}

// Paths remain the source of truth; no file moves or redundant folder records.
export function workspaceTree(files: WorkspaceFile[]): WorkspaceFolder {
  const root: WorkspaceFolder = { name: '', path: '', folders: [], files: [] }
  const folders = new Map<string, WorkspaceFolder>([['', root]])
  for (const file of files) {
    let parent = root
    let path = ''
    for (const name of file.path.split('/').slice(0, -1)) {
      path = path ? path + '/' + name : name
      let folder = folders.get(path)
      if (!folder) {
        folder = { name, path, folders: [], files: [] }
        folders.set(path, folder)
        parent.folders.push(folder)
      }
      parent = folder
    }
    parent.files.push(file)
  }
  for (const folder of folders.values()) {
    folder.folders.sort((a, b) => a.name.localeCompare(b.name))
    folder.files.sort((a, b) => a.path.localeCompare(b.path))
  }
  return root
}
