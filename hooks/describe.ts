import type { Kind, Step } from '../types'

const MAX_INPUT = 3_000

/** Drops terminal colours and control characters, which a drawing refuses. */
export const clean = (text: string) =>
  text
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '')

export const cut = (text: string, max: number) =>
  text.length <= max
    ? text
    : `${text.slice(0, max)}\n... ${text.length - max} more characters not shown`

const oneLine = (value: unknown, max = 90) => {
  const text = clean(String(value ?? '')).replace(/\s+/g, ' ').trim()

  return text.length <= max ? text : `${text.slice(0, max)}...`
}

const fileName = (path: unknown) => oneLine(path).split('/').pop() ?? ''

const diffOf = (before: string, after: string) => {
  const old = before === '' ? [] : cut(clean(before), 1_400).split('\n')
  const now = after === '' ? [] : cut(clean(after), 1_400).split('\n')

  return [
    `@@ -${old.length ? 1 : 0},${old.length} +${now.length ? 1 : 0},${now.length} @@`,
    ...old.map(line => `-${line}`),
    ...now.map(line => `+${line}`),
  ].join('\n')
}

const VERBS: Record<string, string> = {
  goto: 'Open page',
  click: 'Click',
  dblclick: 'Double-click',
  fill: 'Type into',
  type: 'Type',
  press: 'Press key',
  check: 'Tick',
  hover: 'Hover',
  selectOption: 'Choose',
  screenshot: 'Take screenshot',
}

/** The browser actions a script spells out, in the order it spells them. */
export const actionsIn = (text: string) => {
  // Only a script that names a browser library is read this way.
  if (!/playwright|puppeteer|selenium/i.test(text)) return []
  const call =
    /(?:\.(getBy\w+|locator)\(([^()\n]{0,120})\)[\w.()]{0,20})?\.(goto|click|dblclick|fill|type|press|check|hover|selectOption|screenshot)\(([^()\n]{0,160})\)?/g

  return [...text.matchAll(call)].slice(0, 30).map(([, , target, verb, args]) =>
    oneLine(`${VERBS[verb!]}: ${[target, args].filter(Boolean).join(' ')}`, 160),
  )
}

type Look = Pick<Step, 'kind' | 'icon' | 'title' | 'format' | 'input' | 'actions' | 'path'>

/** How one tool call reads to a person. */
export const lookOf = (e: object): Look => {
  const { tool, tool_use_id, agentId, requestMeta, ...a } = e as Record<
    string,
    unknown
  >
  const name = String(tool)
  const all = Object.entries(a)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join('\n')
  const look = (
    kind: Kind,
    icon: string,
    title: string,
    more: Partial<Look> = {},
  ): Look => ({
    kind,
    icon,
    title,
    format: 'text',
    input: cut(clean(all), MAX_INPUT),
    actions: [],
    path: clean(String(a.file_path ?? a.notebook_path ?? '')).slice(0, 400),
    ...more,
  })

  switch (name) {
    case 'Bash':
      return look('command', '💻', oneLine(a.description) || 'Run a command', {
        format: 'bash',
        input: cut(clean(String(a.command ?? '')), MAX_INPUT),
        actions: actionsIn(String(a.command ?? '')),
      })
    case 'Read':
      return look('file', '📖', `Read ${fileName(a.file_path)}`)
    case 'Write':
      return look('file', '📝', `Write ${fileName(a.file_path)}`, {
        format: 'diff',
        input: diffOf('', String(a.content ?? '')),
        actions: actionsIn(String(a.content ?? '')),
      })
    case 'Edit':
      return look('file', '📝', `Edit ${fileName(a.file_path)}`, {
        format: 'diff',
        input: diffOf(String(a.old_string ?? ''), String(a.new_string ?? '')),
      })
    case 'Grep':
    case 'Glob':
      return look('file', '🔎', `Look for ${oneLine(a.pattern)}`)
    case 'WebSearch':
      return look('web', '🌐', `Search the web: ${oneLine(a.query)}`)
    case 'WebFetch':
      return look('web', '🌐', `Open ${oneLine(a.url)}`)
    case 'Agent':
      return look('agent', '🤖', `Start a helper: ${oneLine(a.description)}`)
    case 'Skill':
      return look('other', '📚', `Load the skill ${oneLine(a.skill)}`)
  }

  const short = name.replace(/^mcp__/, '').replace(/__/g, ': ').replace(/_/g, ' ')
  if (/browser|chrome|computer|navigate|click|screenshot|playwright/i.test(name)) {
    const act = [a.action, a.url, a.coordinate, a.selector, a.element, a.text]
      .filter(value => value !== undefined)
      .map(value => (typeof value === 'string' ? value : JSON.stringify(value)))
      .join(' ')

    return look('web', '👆', oneLine(`${short} ${act}`))
  }

  return look('other', '🔧', `Use ${short}`)
}
