import type { Step } from '../types'

type App = 'terminal' | 'editor' | 'browser' | 'helper' | 'tools'
type Line = { text: string; color: string }

const APPS: readonly (readonly [App, string, string, string])[] = [
  ['terminal', 'Terminal', '>_', '#22272e'],
  ['editor', 'Editor', '{ }', '#2563c9'],
  ['browser', 'Browser', 'www', '#0f8a6c'],
  ['helper', 'Helper', 'AI', '#8a4fc0'],
  ['tools', 'Tools', '***', '#a35a16'],
]

const APP_OF: Record<Step['kind'], App> = {
  command: 'terminal',
  file: 'editor',
  web: 'browser',
  agent: 'helper',
  other: 'tools',
}

const LINE = 17
const CHAR = 7.3

export const safe = (text: string) =>
  text
    // A lone surrogate or a noncharacter makes the whole drawing invalid.
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])/g, '')
    .replace(/(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1')
    .replace(/[\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const wrap = (text: string, width: number) =>
  text.split('\n').flatMap(line => {
    const parts: string[] = []
    for (let i = 0; i < Math.max(1, line.length); i += width)
      parts.push(line.slice(i, i + width))

    return parts
  })

export const fit = (text: string, width: number) =>
  text.length <= width ? text : `${text.slice(0, Math.max(1, width - 3))}...`

// Claude Code's mascot, one mark a pixel: `#` is body, `o` an eye.
const MASCOT = [
  '...############...',
  '...##o######o##...',
  '.################.',
  '...############...',
  '....#.#....#.#....',
]

/** The mascot, `size` wide a pixel and twice as tall. It bobs while working. */
export const mascot = (x: number, y: number, size: number, isBusy: boolean) => {
  const cells = MASCOT.flatMap((row, r) =>
    [...row].map((mark, c) =>
      mark === '.'
        ? ''
        : `<rect x="${c * size}" y="${r * size * 2}" width="${size + 0.6}" height="${size * 2 + 0.6}" fill="${mark === 'o' ? '#1a1a1a' : '#d97757'}"/>`,
    ),
  ).join('')
  const bob = isBusy
    ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="0.6s" repeatCount="indefinite"/>`
    : ''

  return `<g transform="translate(${x} ${y})"><g>${bob}${cells}</g></g>`
}

const SAYS: Record<Step['status'], string> = {
  running: 'Working on it',
  done: 'Done',
  failed: 'That did not work',
  stopped: 'Stopped',
}

/** What the window types, then what appears once the step has answered. */
const contentOf = (step: Step, app: App): [Line[], Line[]] => {
  const plain = (text: string, color: string) =>
    text === '' ? [] : text.split('\n').map(line => ({ text: line, color }))
  const result = plain(
    step.output,
    step.status === 'failed' ? '#ff8b82' : app === 'terminal' ? '#b8c1cc' : '#3d4652',
  )

  if (app === 'terminal') {
    const input = step.input.split('\n').map((line, i) => ({
      text: i === 0 ? `$ ${line}` : `  ${line}`,
      color: '#7ee2a0',
    }))

    return [input, result]
  }
  if (step.format === 'diff') {
    return [
      step.input
        .split('\n')
        .slice(1)
        .map(line => ({
          text: line,
          color: line.startsWith('-') ? '#b42318' : '#18794e',
        })),
      [],
    ]
  }
  if (step.actions.length > 0) return [plain(step.actions.join('\n'), '#1f4f9e'), result]
  // Reading a file: the file itself is what a person would look at.
  if (step.tool === 'Read' && result.length > 0) return [[], result]

  return [plain(step.input, '#1f4f9e'), result]
}

/** The desktop, with one window open on what `step` does. */
export const drawComputer = (
  step: Step | undefined,
  columns: number,
  /** The helper whose step it is; empty for Claude itself. */
  owner = '',
) => {
  const W = Math.round(Math.max(340, Math.min(900, columns * 8)))
  const H = Math.round(Math.max(380, Math.min(580, W * 0.72)))
  const app = step ? APP_OF[step.kind] : undefined
  const win = { x: 14, y: 60, w: W - 28, h: H - 60 - 74 }
  const slot = Math.min(66, (W - 20) / APPS.length)
  const dockX = (W - slot * APPS.length) / 2
  const dockY = H - 60
  const icons = APPS.map(([id, label, glyph, color], i) => {
    const x = dockX + slot * i + slot / 2
    const isOn = id === app

    return `<g><rect x="${x - 17}" y="${dockY}" width="34" height="34" rx="9" fill="${color}" stroke="${isOn ? '#ffffff' : 'none'}" stroke-width="2"/><text x="${x}" y="${dockY + 22}" fill="#fff" font-size="12" text-anchor="middle" font-family="monospace" font-weight="700">${safe(glyph)}</text><text x="${x}" y="${dockY + 48}" fill="#fff" font-size="10" text-anchor="middle" opacity="${isOn ? 1 : 0.75}">${label}</text></g>`
  }).join('')

  let body = `${mascot(W / 2 - 45, H / 2 - 90, 5, false)}<text x="${W / 2}" y="${H / 2}" fill="#fff" font-size="15" text-anchor="middle">Waiting for the next step</text>`
  if (step && app) {
    const isDark = app === 'terminal'
    const chars = Math.floor((win.w - 28) / CHAR)
    const top = win.y + (app === 'browser' ? 66 : 36)
    const rows = Math.floor((win.y + win.h - top - 26) / LINE)
    const [typed, answer] = contentOf(step, app)
    const spread = (lines: Line[]) =>
      lines.flatMap(line =>
        wrap(line.text, chars).map(text => ({ text, color: line.color })),
      )
    const more = { text: '...', color: isDark ? '#8a94a0' : '#6b7480' }
    const short = (lines: Line[], max: number) =>
      lines.length <= max ? lines : [...lines.slice(0, Math.max(0, max - 1)), more]
    const answers = spread(answer)
    const room = answers.length > 0 ? Math.max(3, Math.ceil(rows * 0.45)) : rows
    const input = short(spread(typed), Math.max(room, rows - answers.length - 1))
    const output = short(answers, rows - input.length - (input.length ? 1 : 0))
    // Each line is uncovered left to right, as if typed: at most 1.6 s in all.
    const each = Math.min(0.45, 1.6 / Math.max(1, input.length))
    const start = 0.7
    const typedSvg = input
      .map((line, i) => {
        const y = top + LINE * i
        const from = (start + each * i).toFixed(2)

        return `<clipPath id="c${i}"><rect x="${win.x}" y="${y - 2}" height="${LINE + 2}" width="0"><animate attributeName="width" from="0" to="${win.w}" begin="${from}s" dur="${each.toFixed(2)}s" fill="freeze"/></rect></clipPath><text clip-path="url(#c${i})" x="${win.x + 14}" y="${y + 12}" fill="${line.color}" class="m">${safe(line.text)}</text>`
      })
      .join('')
    const shownAt = start + each * input.length + 0.15
    const outTop = top + LINE * (input.length + (input.length ? 1 : 0))
    const outSvg = output
      .map(
        (line, i) =>
          `<text x="${win.x + 14}" y="${outTop + LINE * i + 12}" fill="${line.color}" class="m" opacity="0">${safe(line.text)}<set attributeName="opacity" to="1" begin="${(shownAt + i * 0.05).toFixed(2)}s" fill="freeze"/></text>`,
      )
      .join('')
    const caretY = outTop + LINE * output.length
    const caret =
      step.status === 'running'
        ? `<rect x="${win.x + 14}" y="${Math.min(caretY, win.y + win.h - 40)}" width="8" height="14" fill="${isDark ? '#7ee2a0' : '#1f4f9e'}"><animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite"/></rect>`
        : ''
    const [state, stateColor] =
      step.status === 'running'
        ? ['Working...', '#b7791f']
        : step.status === 'done'
          ? ['Done', '#18794e']
          : step.status === 'failed'
            ? ['Failed', '#b42318']
            : ['Stopped', '#6b7480']
    const address =
      /https?:\/\/[^\s'"`)]+/.exec(step.input)?.[0] ?? step.title
    const bar =
      app === 'browser'
        ? `<rect x="${win.x + 10}" y="${win.y + 32}" width="${win.w - 20}" height="22" rx="11" fill="#e9edf2"/><text x="${win.x + 22}" y="${win.y + 47}" fill="#3d4652" class="m">${safe(fit(address, chars - 4))}</text>`
        : ''
    const at = APPS.findIndex(([id]) => id === app)
    const fromX = dockX + slot * at + slot / 2
    const toX = win.x + win.w * 0.72
    const toY = win.y + win.h * 0.6
    const pointer = `<g transform="translate(${toX} ${toY})"><animateTransform attributeName="transform" type="translate" values="${W * 0.5} ${H * 0.45};${fromX} ${dockY + 16};${fromX} ${dockY + 16};${toX} ${toY}" keyTimes="0;0.4;0.6;1" dur="1.1s" fill="freeze"/><path d="M0 0 L0 17 L4.5 13 L7.5 20 L10.5 18.7 L7.5 12 L13 12 Z" fill="#fff" stroke="#111" stroke-width="1.2"/></g><circle cx="${fromX}" cy="${dockY + 16}" r="4" fill="none" stroke="#fff" stroke-width="2" opacity="0"><animate attributeName="opacity" values="0;1;0" begin="0.45s" dur="0.35s"/><animate attributeName="r" values="4;22" begin="0.45s" dur="0.35s"/></circle>`

    body = `<g><rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" rx="10" fill="${isDark ? '#171b21' : '#fbfcfd'}" stroke="#0b1a30" stroke-opacity="0.45"/><path d="M${win.x} ${win.y + 26} V${win.y + 10} a10 10 0 0 1 10 -10 H${win.x + win.w - 10} a10 10 0 0 1 10 10 V${win.y + 26} Z" fill="${isDark ? '#2b313a' : '#dfe5ec'}"/><circle cx="${win.x + 15}" cy="${win.y + 13}" r="5" fill="#f0625a"/><circle cx="${win.x + 31}" cy="${win.y + 13}" r="5" fill="#f3b843"/><circle cx="${win.x + 47}" cy="${win.y + 13}" r="5" fill="#4bc15b"/><text x="${win.x + 64}" y="${win.y + 17}" fill="${isDark ? '#e6eaef' : '#27303b'}" font-size="12" font-weight="600">${safe(fit(step.title, Math.floor((win.w - 80) / 7)))}</text>${bar}${typedSvg}${outSvg}${caret}<text x="${win.x + win.w - 14}" y="${win.y + win.h - 10}" text-anchor="end" font-size="12" font-weight="700" fill="${isDark ? '#e6eaef' : stateColor}">${state}</text></g>${mascot(win.x + 16, win.y - 25, 2.5, step.status === 'running')}<text x="${win.x + 70}" y="${win.y - 10}" fill="#fff" font-size="12">${SAYS[step.status]}</text>${pointer}`
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif"><style>.m{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;white-space:pre}</style><rect width="${W}" height="${H}" rx="12" fill="#1d4e79"/><rect width="${W}" height="26" fill="#0b1a30" fill-opacity="0.55"/><text x="12" y="17" fill="#fff" font-size="12" font-weight="700">${safe(owner === '' ? "Claude's computer" : fit(`Helper: ${owner}`, 30))}</text><text x="${W - 12}" y="17" fill="#fff" font-size="12" text-anchor="end">${step ? `${step.at} UTC` : ''}</text>${icons}${body}</svg>`
}
