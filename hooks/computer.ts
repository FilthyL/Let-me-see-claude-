import type { App, Chat, Explorer, Step } from '../types'
import { inProject, rowsOf } from './explorer'
import { hero, type Mood } from './hero'

type Line = { text: string; color: string }

export const APPS: readonly (readonly [App, string, string, string])[] = [
  ['chat', 'Chat', 'Hi', '#c25f3c'],
  ['terminal', 'Terminal', '>_', '#22272e'],
  ['editor', 'Editor', '{ }', '#2563c9'],
  ['browser', 'Browser', 'www', '#0f8a6c'],
  ['helper', 'Helper', 'AI', '#8a4fc0'],
  ['tools', 'Tools', '***', '#a35a16'],
]

export const APP_OF: Record<Step['kind'], App> = {
  command: 'terminal',
  file: 'editor',
  web: 'browser',
  agent: 'helper',
  other: 'tools',
  chat: 'chat',
}

/** The pixels a drawing is given. */
export type Area = { w: number; h: number }

// A cell of the app's panel in pixels, taken a little large: the app shrinks a
// drawing to its box, never stretches it. The rows are what the buttons, the
// message box and the step line need.
const CELL_W = 8
const CELL_H = 19
const CHROME_ROWS = 10
export const DOCK_ROWS = 4
/** The rows of the box for the person's own commands. */
export const PROMPT_ROWS = 3

/** A box of the panel in its own cells, and the drawing that fills it. */
export type Seat = { columns: number; rows: number; area: Area }

const seatOf = (columns: number, rows: number): Seat => ({
  columns,
  rows,
  area: { w: Math.round(columns * CELL_W), h: Math.round(rows * CELL_H) },
})

/** Shares one screen of the panel between the desk and the computer: side by
 *  side where it is wide enough, one above the other where it is not. */
export const layoutOf = (bodyColumns: number, bodyRows: number, hasPrompt = false) => {
  const taken = DOCK_ROWS + (hasPrompt ? PROMPT_ROWS : 0)
  const columns = Math.max(44, bodyColumns - 1)
  const rows = Math.max(24, bodyRows - CHROME_ROWS)
  if (columns >= 78) {
    const desk = Math.round(Math.max(30, Math.min(66, columns * 0.36)))

    return {
      isRow: true,
      rows,
      office: seatOf(desk, rows),
      computer: seatOf(columns - desk - 1, rows - taken),
    }
  }
  const desk = Math.round(rows * 0.4)

  return {
    isRow: false,
    rows,
    office: seatOf(columns, desk),
    computer: seatOf(columns, rows - desk - 1 - taken),
  }
}

/** The units a drawing is laid out in: shown larger where there is room. */
export const unitsOf = ({ w, h }: Area, minW: number, minH: number) => {
  const scale = Math.max(0.8, Math.min(1.5, w / minW, h / minH))

  return { W: Math.round(w / scale), H: Math.round(h / scale) }
}

// Photosensitive safety. Every window has this one dark ground, so changing
// from one to another never swings between dark and bright; nothing blinks; and
// the module draws a changed scene at most once a second (PAINT_EVERY).
const GROUND = '#171b21'
const TITLE_BAR = '#2b313a'
const EDGE = '#3a424d'

/** The same drawing with nothing moving: every element rests at its end. */
export const still = (svg: string) =>
  svg.replace(/<animate(?:Transform)?\b[^>]*\/>/g, '')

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

/** Wraps between words, and inside one only when it is wider than the line. */
export const wrapWords = (text: string, width: number) =>
  text.split('\n').flatMap(line => {
    const rows = ['']
    for (const word of line.split(' ')) {
      const last = rows[rows.length - 1]!
      if (last === '' || last.length + 1 + word.length <= width)
        rows[rows.length - 1] = last === '' ? word : `${last} ${word}`
      else rows.push(word)
    }

    return rows.flatMap(row => wrap(row, width))
  })

export const fit = (text: string, width: number) =>
  text.length <= width ? text : `${text.slice(0, Math.max(1, width - 3))}...`

/** How Claude, or a helper, feels about a step. */
export const moodOf = (step: Step | undefined): Mood => {
  if (!step || step.status === 'stopped') return 'resting'
  if (step.status === 'done') return 'happy'
  if (step.status === 'failed') return 'sad'

  return step.kind === 'file' || step.kind === 'web' ? 'reading' : 'typing'
}

const CHAT_MOOD: Record<Chat['phase'], Mood> = {
  idle: 'resting',
  thinking: 'thinking',
  writing: 'typing',
  preparing: 'typing',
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
    step.status === 'failed' ? '#ff9b92' : '#b8c1cc',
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
          color: line.startsWith('-') ? '#ff9b92' : '#7ee2a0',
        })),
      [],
    ]
  }
  if (step.actions.length > 0) return [plain(step.actions.join('\n'), '#9cc4ff'), result]
  // Reading a file: the file itself is what a person would look at.
  if (step.tool === 'Read' && result.length > 0) return [[], result]

  return [plain(step.input, '#9cc4ff'), result]
}

const CHANGE: Record<string, readonly [string, string]> = {
  new: ['#7ee2a0', 'N'],
  changed: ['#f0c36a', 'M'],
  deleted: ['#ff9b92', 'D'],
}

/** The file explorer window. */
const drawExplorer = (
  explorer: Explorer,
  box: { x: number; y: number; w: number; h: number },
  file: string,
) => {
  const active = inProject(file, explorer.root)
  const isOutside = active.startsWith('/')
  const chars = Math.floor((box.w - 26) / 6.6)
  const rows = rowsOf(explorer.files, active)
  const max = Math.floor((box.h - 66 - (isOutside ? 34 : 0)) / 16)
  const at = rows.findIndex(row => row.path === active)
  // The file in hand stays in sight in a long list.
  const from = Math.max(0, Math.min(rows.length - max, at - Math.floor(max / 2)))
  const list = rows
    .slice(from, from + max)
    .map((row, i) => {
      const y = box.y + 60 + i * 16
      const x = box.x + 8 + row.depth * 10
      const isHere = row.path === active
      const [color, mark] = CHANGE[row.change] ?? ['#e6eaef', '']
      const room = chars - Math.floor((row.depth * 10) / 6.6) - (mark ? 2 : 0)
      const icon = row.isFolder
        ? `<path d="M${x} ${y - 9} h4 l1.5 2 h5 v7.5 h-10.5 Z" fill="${row.isOpen ? '#f3b843' : '#c9963a'}"/>`
        : `<path d="M${x + 1} ${y - 9.5} h5.5 l2.5 2.5 v7.5 h-8 Z" fill="#fff" stroke="#7d8894"/>`

      return `<g>${isHere ? `<rect x="${box.x + 3}" y="${y - 12}" width="${box.w - 6}" height="16" rx="4" fill="#2f4a6e"/>` : ''}${icon}<text x="${x + 14}" y="${y}" font-size="11" fill="${color}" font-weight="${isHere ? 700 : 400}">${safe(fit(row.name, Math.max(4, room)))}</text>${mark ? `<text x="${box.x + box.w - 8}" y="${y}" font-size="11" font-weight="700" fill="${color}" text-anchor="end">${mark}</text>` : ''}</g>`
    })
    .join('')
  const outside = isOutside
    ? `<text x="${box.x + 8}" y="${box.y + box.h - 24}" font-size="10" fill="#9aa5b1">Outside the project</text><text x="${box.x + 8}" y="${box.y + box.h - 9}" font-size="11" font-weight="700" fill="#e6eaef">${safe(fit(active.split('/').pop() ?? '', chars + 2))}</text>`
    : ''

  return `<g><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="10" fill="${GROUND}" stroke="${EDGE}"/><path d="M${box.x} ${box.y + 26} V${box.y + 10} a10 10 0 0 1 10 -10 H${box.x + box.w - 10} a10 10 0 0 1 10 10 V${box.y + 26} Z" fill="${TITLE_BAR}"/><text x="${box.x + 10}" y="${box.y + 17}" fill="#e6eaef" font-size="12" font-weight="600">Files</text><text x="${box.x + 8}" y="${box.y + 40}" fill="#b8c1cc" font-size="10.5">${safe(fit([explorer.branch.split('/').pop(), explorer.commit.split(' ')[0]].filter(Boolean).join(' @ ') || 'No version yet', chars + 2))}</text>${list}${outside}</g>`
}

const frameOf = (
  area: Area,
  app: App | undefined,
  explorer?: Explorer,
  file = '',
) => {
  const { W, H } = unitsOf(area, 340, 300)
  // A narrow panel gives the explorer room only while a file is in hand.
  const side =
    !explorer || explorer.files.length === 0
      ? 0
      : W >= 560
        ? 190
        : app === 'editor'
          ? 122
          : 0
  const gap = side ? 8 : 0
  const win = { x: 14 + side + gap, y: 60, w: W - 28 - side - gap, h: H - 60 - 12 }
  const files =
    explorer && side
      ? drawExplorer(explorer, { x: 14, y: 60, w: side, h: win.h }, file)
      : ''
  const slot = Math.min(66, (W - 20) / APPS.length)
  const dockX = (W - slot * APPS.length) / 2
  const dockY = H - 20
  return { W, H, area, win, slot, dockX, dockY, icons: files }
}

/** One icon of the dock, which a button of the panel holds. */
export const drawIcon = (app: App, columns: number, isOn: boolean, count: number) => {
  const [, label, glyph, color] = APPS.find(([id]) => id === app) ?? APPS[0]!
  // Six share the row; a cell is at least this wide.
  const w = Math.round(Math.max(40, Math.min(66, (columns * 7) / APPS.length - 6)))
  const badge =
    count > 0
      ? `<rect x="43" y="0" width="${count > 9 ? 20 : 15}" height="14" rx="7" fill="#dfe6e8"/><text x="${count > 9 ? 53 : 50.5}" y="10.5" fill="#1b2a30" font-size="10" font-weight="700" text-anchor="middle">${Math.min(count, 99)}</text>`
      : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round((w * 56) / 66)}" viewBox="0 0 66 56" font-family="system-ui, sans-serif"><rect width="66" height="56" rx="10" fill="${isOn ? '#2f6a9c' : '#1d4e79'}"/><rect x="16" y="4" width="34" height="34" rx="9" fill="${color}" stroke="${isOn ? '#ffffff' : 'none'}" stroke-width="2"/><text x="33" y="26" fill="#fff" font-size="12" text-anchor="middle" font-family="monospace" font-weight="700">${safe(glyph)}</text><text x="33" y="51" fill="#fff" font-size="11" text-anchor="middle">${label}</text>${badge}</svg>`
}

const page = (
  { W, H, area, icons }: ReturnType<typeof frameOf>,
  title: string,
  corner: string,
  body: string,
) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${area.w}" height="${area.h}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif"><style>.m{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;white-space:pre}</style><rect width="${W}" height="${H}" rx="12" fill="#1d4e79"/><rect width="${W}" height="26" fill="#0b1a30" fill-opacity="0.55"/><text x="12" y="17" fill="#fff" font-size="12" font-weight="700">${safe(title)}</text><text x="${W - 12}" y="17" fill="#fff" font-size="12" text-anchor="end">${corner}</text>${icons}${body}</svg>`

/** The desktop with the chat window open. It is drawn in place, with no opening
 *  motion, since it is drawn again as each few words of a reply arrive. */
export const drawChat = (chat: Chat, area: Area, explorer?: Explorer) => {
  const frame = frameOf(area, 'chat', explorer)
  const { win } = frame
  const chars = Math.floor((win.w - 90) / CHAR)
  const rows = Math.floor((win.h - 70) / LINE)
  const asked = wrapWords(chat.asked, chars)
  const you = asked.length > 4 ? [...asked.slice(0, 3), '...'] : asked
  const isBusy = chat.phase !== 'idle'
  const all = chat.reply === '' ? [] : wrapWords(chat.reply, chars)
  const room = Math.max(2, rows - (chat.asked ? you.length + 2 : 0) - 2)
  // The newest words are the ones worth seeing.
  const reply = all.length > room ? ['...', ...all.slice(1 - room)] : all
  const youH = chat.asked ? you.length * LINE + 14 : 0
  const youTop = win.y + 36
  const top = youTop + youH + (youH ? 12 : 0)
  const left = win.x + 12
  const bubbleW = win.w - 70
  const text = (lines: string[], x: number, y: number, color: string) =>
    lines
      .map(
        (line, i) =>
          `<text x="${x}" y="${y + LINE * i}" fill="${color}" class="m">${safe(line)}</text>`,
      )
      .join('')
  const replyH = reply.length * LINE + 14
  const dots = [0, 1, 2]
    .map(
      i =>
        `<circle cx="${left + 16 + i * 14}" cy="${top + (reply.length ? replyH + 14 : 14)}" r="4" fill="#d97757"><animate attributeName="opacity" values="0.5;1;0.5" dur="2.6s" begin="${(i * 0.4).toFixed(1)}s" repeatCount="indefinite"/></circle>`,
    )
    .join('')
  const says = {
    idle: 'Your turn',
    thinking: 'Thinking',
    writing: 'Writing to you',
    preparing: 'Preparing the next step',
  }[chat.phase]
  const body = `<rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" rx="10" fill="${GROUND}" stroke="${EDGE}"/><path d="M${win.x} ${win.y + 26} V${win.y + 10} a10 10 0 0 1 10 -10 H${win.x + win.w - 10} a10 10 0 0 1 10 10 V${win.y + 26} Z" fill="${TITLE_BAR}"/><circle cx="${win.x + 15}" cy="${win.y + 13}" r="5" fill="#f0625a"/><circle cx="${win.x + 31}" cy="${win.y + 13}" r="5" fill="#f3b843"/><circle cx="${win.x + 47}" cy="${win.y + 13}" r="5" fill="#4bc15b"/><text x="${win.x + 64}" y="${win.y + 17}" fill="#e6eaef" font-size="12" font-weight="600">Chat with you</text>${youH ? `<rect x="${win.x + win.w - 12 - bubbleW}" y="${youTop}" width="${bubbleW}" height="${youH}" rx="9" fill="#24508f"/>${text(you, win.x + win.w - bubbleW, youTop + 19, '#ffffff')}` : ''}${reply.length ? `<rect x="${left}" y="${top}" width="${bubbleW}" height="${replyH}" rx="9" fill="#262d36"/>${text(reply, left + 12, top + 19, '#e6eaef')}` : ''}${isBusy ? dots : ''}${hero(win.x + 40, win.y, 0.52, CHAT_MOOD[chat.phase])}<text x="${win.x + 82}" y="${win.y - 10}" fill="#fff" font-size="12">${says}</text>`

  return page(frame, "Claude's computer", '', body)
}

/** The desktop, with one window open on what `step` does. */
export const drawComputer = (
  step: Step | undefined,
  area: Area,
  /** The helper whose step it is; empty for Claude itself. */
  owner = '',
  explorer?: Explorer,
  /** What an empty desktop says. */
  waiting = 'Waiting for the next step',
) => {
  const app = step ? APP_OF[step.kind] : undefined
  const frame = frameOf(area, app, explorer, step?.path)
  const { W, H, win, slot, dockX, dockY } = frame

  let body = `${hero(W / 2, H / 2 - 30, 1.5, 'resting')}<text x="${W / 2}" y="${H / 2}" fill="#fff" font-size="15" text-anchor="middle">${safe(waiting)}</text>`
  if (step && app) {
    const chars = Math.floor((win.w - 28) / CHAR)
    const top = win.y + (app === 'browser' ? 66 : 36)
    const rows = Math.floor((win.y + win.h - top - 26) / LINE)
    const [typed, answer] = contentOf(step, app)
    const spread = (lines: Line[]) =>
      lines.flatMap(line =>
        wrap(line.text, chars).map(text => ({ text, color: line.color })),
      )
    const more = { text: '...', color: '#9aa5b1' }
    const short = (lines: Line[], max: number) =>
      lines.length <= max ? lines : [...lines.slice(0, Math.max(0, max - 1)), more]
    const answers = spread(answer)
    const room = answers.length > 0 ? Math.max(3, Math.ceil(rows * 0.45)) : rows
    const input = short(spread(typed), Math.max(room, rows - answers.length - 1))
    const output = short(answers, rows - input.length - (input.length ? 1 : 0))
    // While a step runs, its lines are uncovered left to right, as if typed.
    // A step that has ended is drawn whole, so its words never go and return.
    const isRunning = step.status === 'running'
    const each = Math.min(0.6, 2 / Math.max(1, input.length))
    const total = 0.8 + each * input.length
    const typedSvg = input
      .map((line, i) => {
        const y = top + LINE * i
        const text = `x="${win.x + 14}" y="${y + 12}" fill="${line.color}" class="m">${safe(line.text)}</text>`
        if (!isRunning) return `<text ${text}`
        const from = ((0.8 + each * i) / total).toFixed(3)
        const to = Math.min(1, (0.8 + each * (i + 1)) / total).toFixed(3)

        return `<clipPath id="c${i}"><rect x="${win.x}" y="${y - 2}" height="${LINE + 2}" width="${win.w}"><animate attributeName="width" values="0;0;${win.w};${win.w}" keyTimes="0;${from};${to};1" dur="${total.toFixed(2)}s"/></rect></clipPath><text clip-path="url(#c${i})" ${text}`
      })
      .join('')
    const outTop = top + LINE * (input.length + (input.length ? 1 : 0))
    const outSvg = output
      .map(
        (line, i) =>
          `<text x="${win.x + 14}" y="${outTop + LINE * i + 12}" fill="${line.color}" class="m">${safe(line.text)}</text>`,
      )
      .join('')
    const caretY = outTop + LINE * output.length
    const caret =
      isRunning
        ? `<rect x="${win.x + 14}" y="${Math.min(caretY, win.y + win.h - 40)}" width="8" height="14" fill="#7ee2a0"/>`
        : ''
    const [state, stateColor] =
      step.status === 'running'
        ? ['Working...', '#f0c36a']
        : step.status === 'done'
          ? ['Done', '#7ee2a0']
          : step.status === 'failed'
            ? ['Failed', '#ff9b92']
            : ['Stopped', '#b8c1cc']
    const address =
      /https?:\/\/[^\s'"`)]+/.exec(step.input)?.[0] ?? step.title
    const bar =
      app === 'browser'
        ? `<rect x="${win.x + 10}" y="${win.y + 32}" width="${win.w - 20}" height="22" rx="11" fill="${TITLE_BAR}"/><text x="${win.x + 22}" y="${win.y + 47}" fill="#e6eaef" class="m">${safe(fit(address, chars - 4))}</text>`
        : ''
    const at = APPS.findIndex(([id]) => id === app)
    const fromX = dockX + slot * at + slot / 2
    const toX = win.x + win.w * 0.72
    const toY = win.y + win.h * 0.6
    const travel = isRunning
      ? `<animateTransform attributeName="transform" type="translate" values="${W * 0.5} ${H * 0.45};${fromX} ${dockY + 16};${fromX} ${dockY + 16};${toX} ${toY}" keyTimes="0;0.4;0.6;1" dur="1.6s"/>`
      : ''
    const pointer = `<g transform="translate(${toX} ${toY})">${travel}<path d="M0 0 L0 17 L4.5 13 L7.5 20 L10.5 18.7 L7.5 12 L13 12 Z" fill="#fff" stroke="#111" stroke-width="1.2"/></g>`

    body = `<g><rect x="${win.x}" y="${win.y}" width="${win.w}" height="${win.h}" rx="10" fill="${GROUND}" stroke="${EDGE}"/><path d="M${win.x} ${win.y + 26} V${win.y + 10} a10 10 0 0 1 10 -10 H${win.x + win.w - 10} a10 10 0 0 1 10 10 V${win.y + 26} Z" fill="${TITLE_BAR}"/><circle cx="${win.x + 15}" cy="${win.y + 13}" r="5" fill="#f0625a"/><circle cx="${win.x + 31}" cy="${win.y + 13}" r="5" fill="#f3b843"/><circle cx="${win.x + 47}" cy="${win.y + 13}" r="5" fill="#4bc15b"/><text x="${win.x + 64}" y="${win.y + 17}" fill="#e6eaef" font-size="12" font-weight="600">${safe(fit(step.title, Math.floor((win.w - 80) / 7)))}</text>${bar}${typedSvg}${outSvg}${caret}<text x="${win.x + win.w - 14}" y="${win.y + win.h - 10}" text-anchor="end" font-size="12" font-weight="700" fill="${stateColor}">${state}</text></g>${hero(win.x + 40, win.y, 0.52, moodOf(step))}<text x="${win.x + 82}" y="${win.y - 10}" fill="#fff" font-size="12">${SAYS[step.status]}</text>${pointer}`
  }

  return page(
    frame,
    owner === '' ? "Claude's computer" : fit(`Helper: ${owner}`, 30),
    step ? `${step.at} UTC` : '',
    body,
  )
}
