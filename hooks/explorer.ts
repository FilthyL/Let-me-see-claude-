import type { Explorer } from '../types'

export type Row = {
  depth: number
  name: string
  path: string
  isFolder: boolean
  isOpen: boolean
  change: string
}

/** The project as an explorer lists it: the folders that lead to `active` and
 *  to changed files stand open, every other one is shut. */
export const rowsOf = (
  files: Explorer['files'],
  active: string,
  opened: readonly string[] = [],
): Row[] => {
  const wanted = [active, ...files.filter(f => f.change).map(f => f.path)]
  const isOpen = (folder: string) =>
    opened.includes(folder) || wanted.some(path => path.startsWith(`${folder}/`))
  const walk = (folder: string, depth: number): Row[] => {
    const prefix = folder === '' ? '' : `${folder}/`
    const inside = files.filter(file => file.path.startsWith(prefix))
    const folders = [
      ...new Set(
        inside
          .map(file => file.path.slice(prefix.length))
          .filter(rest => rest.includes('/'))
          .map(rest => rest.slice(0, rest.indexOf('/'))),
      ),
    ].sort()
    const own = inside
      .filter(file => !file.path.slice(prefix.length).includes('/'))
      .sort((a, b) => (a.path < b.path ? -1 : 1))

    return [
      ...folders.flatMap(name => {
        const path = prefix + name
        const row = { depth, name, path, isFolder: true, isOpen: isOpen(path), change: '' }

        return row.isOpen ? [row, ...walk(path, depth + 1)] : [row]
      }),
      ...own.map(file => ({
        depth,
        name: file.path.slice(prefix.length),
        path: file.path,
        isFolder: false,
        isOpen: false,
        change: file.change,
      })),
    ]
  }

  return walk('', 0)
}

/** The project path of a file, or the whole path when it is outside. */
export const inProject = (path: string, root: string) =>
  root !== '' && path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path

/** What the listing command prints, read back. */
export const readExplorer = (out: string): Explorer => {
  const [root = '', branch = '', commit = '', status = '', names = ''] = out.split('\u0001')
  const changes = new Map(
    status
      .split('\n')
      .filter(line => line.length > 3)
      .map(line => {
        const code = line.slice(0, 2)
        const path = line.slice(3).split(' -> ').pop()!.replace(/^"|"$/g, '')
        const word = code.includes('D') ? 'deleted' : /[?A]/.test(code) ? 'new' : 'changed'

        return [path, word] as const
      }),
  )
  const all = [...new Set([...changes.keys(), ...names.split('\n').filter(Boolean)])]

  return {
    root: root.trim(),
    branch: branch.trim(),
    commit: commit.trim().slice(0, 120),
    total: all.length,
    // Changed files come first, so the cut never hides one.
    files: all.slice(0, 300).map(path => ({ path, change: changes.get(path) ?? '' })),
  }
}

export const LIST = [
  'sh',
  '-c',
  `sep() { printf '\\001'; }
git rev-parse --show-toplevel 2>/dev/null || pwd; sep
git rev-parse --abbrev-ref HEAD 2>/dev/null; sep
git log -1 --format='%h %s' 2>/dev/null; sep
git -c core.quotePath=false status --porcelain -uall 2>/dev/null | head -300; sep
if top=$(git rev-parse --show-toplevel 2>/dev/null); then git -C "$top" -c core.quotePath=false ls-files | head -2000
else find . -maxdepth 3 -type f -not -path '*/.*' | sed 's#^\\./##' | head -300; fi`,
]
