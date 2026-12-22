import type { Chat, Helper, Step, Talk } from '../types'
import { type Area, fit, moodOf, safe, unitsOf, wrapWords } from './computer'
import { type Mood, worker } from './hero'

const DOING: Record<Step['kind'], string> = {
  command: 'Running a command in the terminal',
  file: 'Working with a file',
  web: 'Using the web',
  agent: 'Handing work to a helper',
  other: 'Using a tool',
  chat: 'Talking with you',
}

const HELPER_H = 98
const HELPER_W = 290

/** Claude at a desk, and each helper it has started at a desk of its own. */
export const drawOffice = (
  steps: readonly Step[],
  helpers: readonly Helper[],
  area: Area,
  phase: Chat['phase'] = 'idle',
  talks: readonly Talk[] = [],
) => {
  // A low desk seats its helpers beside Claude, which takes more width.
  const isLow = helpers.length > 0 && area.w > area.h * 1.3
  const units = unitsOf(area, isLow ? 480 : 250, 212)
  const { W } = units
  const isWide = W >= 480
  const mine = steps.filter(step => step.agentId === '' && !step.isYours)
  const step = mine.findLast(one => one.status === 'running') ?? mine.at(-1)
  const isRunning = step?.status === 'running'
  const isBusy = isRunning || phase !== 'idle'
  const bubbleChars = Math.floor((W - 48) / 7.2)
  const [headline, detail] = isRunning
    ? [DOING[step.kind], step.title]
    : phase === 'thinking'
      ? ['Thinking', step ? 'Working out what to do or say next' : 'Reading your message']
      : phase === 'writing'
        ? ['Writing a reply to you', 'The words appear on the screen']
        : phase === 'preparing'
          ? ['Getting the next step ready', 'Writing the command or file it needs']
          : ['Your turn', step ? `Last step: ${step.title}` : 'Give Claude a task to see it work.']

  const mood: Mood = isRunning
    ? moodOf(step)
    : phase === 'thinking'
      ? 'thinking'
      : phase === 'writing' || phase === 'preparing'
        ? 'typing'
        : step
          ? moodOf(step)
          : 'resting'

  const isActive = (one: Helper) => one.status === 'running'
  const order = [...helpers].sort(
    (a, b) => Number(isActive(b)) - Number(isActive(a)) || b.startTime - a.startTime,
  )
  // Alone, Claude sits in the middle; helpers make room beside or below.
  // The words wrap in a narrow desk, and what is below them moves down.
  const cutTo = (text: string, max: number) => {
    const lines = wrapWords(text, bubbleChars)

    return lines.length > max
      ? [...lines.slice(0, max - 1), fit(lines.slice(max - 1).join(' '), bubbleChars)]
      : lines
  }
  const heads = cutTo(headline ?? '', 2)
  const details = cutTo(detail ?? '', isLow || units.H < 260 ? 1 : 3)
  const drop = (heads.length + details.length - 2) * 17
  const H = units.H - drop
  const isAlone = order.length === 0
  const seat = isAlone ? W / 2 : 104
  // Alone, it also grows into the room below its words.
  const size = isAlone ? Math.max(1.2, Math.min(3.4, (H - 96) / 80, (W - 12) / 120)) : 1.55
  const desk = isAlone ? Math.round((78 + H) / 2 + 32 * size) : 190
  const left = isWide ? 222 : 12
  const top = isWide ? 78 : 226
  const cols = Math.max(1, Math.floor((W - left - 8) / HELPER_W))
  const slot = (W - left - 8) / cols
  const fits = Math.max(1, Math.floor((H - top - 18) / HELPER_H)) * cols
  const shown = order.slice(0, Math.min(6, fits))
  const nameOf = (id: string) =>
    id === ''
      ? 'Claude'
      : id === 'you'
        ? 'you'
        : (helpers.find(one => one.id === id || one.name === id)?.name ?? id)
  const spotOf = (id: string) => {
    const i = shown.findIndex(one => one.id === id || one.name === id)
    if (i === -1) return id === '' ? { x: 170, y: 140 } : undefined

    return {
      x: left + slot * (i % cols) + 60,
      y: top + 18 + HELPER_H * Math.floor(i / cols) + 20,
    }
  }
  // The newest message flies as an envelope until its reader takes a step.
  const mail = talks.at(-1)
  const start = mail && spotOf(mail.from)
  const end = mail && spotOf(mail.to)
  const isFresh = mail && !steps.some(one => one.startedAt > mail.at + 1_500)
  const envelope =
    start && end && isFresh
      ? `<g transform="translate(${end.x} ${end.y})"><animateTransform attributeName="transform" type="translate" from="${start.x} ${start.y}" to="${end.x} ${end.y}" dur="2.2s" repeatCount="2"/><rect width="26" height="18" rx="3" fill="#fff" stroke="#85592f"/><path d="M1 2 L13 11 L25 2" fill="none" stroke="#85592f" stroke-width="1.6"/></g>`
      : ''
  const desks = shown
    .map((one, i) => {
      const x = left + slot * (i % cols)
      const y = top + 18 + HELPER_H * Math.floor(i / cols)
      const own = steps.filter(it => it.agentId === one.id)
      const last = own.at(-1)
      const isOn = isActive(one)
      const chars = Math.max(8, Math.floor((slot - 98) / 6.4))
      const doing = isOn
        ? (last?.title ?? 'Getting started')
        : one.status === 'completed'
          ? 'Finished'
          : one.status === 'failed'
            ? 'Failed'
            : one.status === 'killed'
              ? 'Stopped'
              : 'Waiting'
      const said = talks.findLast(it =>
        [it.from, it.to].some(id => id === one.id || id === one.name),
      )
      const isMine = said && (said.from === one.id || said.from === one.name)
      const words = said
        ? `${isMine ? `To ${nameOf(said.to)}` : nameOf(said.from)}: ${said.text.replace(/\s+/g, ' ')}`
        : ''

      return `<g transform="translate(${x} ${y})" opacity="${isOn ? 1 : 0.65}"><g><rect width="${slot - 8}" height="${HELPER_H - 8}" rx="8" fill="#ffffff" fill-opacity="0.1" stroke="${isOn ? '#f3b843' : '#ffffff'}" stroke-opacity="${isOn ? 1 : 0.3}"/>${worker(44, 56, 0.72, isOn ? (last ? (last.status === 'running' ? moodOf(last) : 'thinking') : 'thinking') : one.status === 'completed' ? 'resting' : 'sad')}<text x="92" y="20" fill="#fff" font-size="12" font-weight="700">${safe(fit(one.name, chars))}</text><text x="92" y="38" fill="#fff" font-size="11.5">${safe(fit(one.task, chars))}</text><text x="92" y="56" fill="${isOn ? '#ffd98a' : '#d5dee8'}" font-size="11.5">${safe(fit(doing, chars))}</text>${words ? `<rect x="8" y="66" width="${slot - 24}" height="19" rx="8" fill="#dfe6e8"/><text x="16" y="80" fill="#1b2a30" font-size="11.5">${safe(fit(words, Math.floor((slot - 40) / 6.2)))}</text>` : ''}</g></g>`
    })
    .join('')
  const extra = order.length - shown.length
  const heading =
    order.length === 0
      ? ''
      : `Helpers: ${order.filter(isActive).length} working, ${order.length} started${extra > 0 ? ` (${extra} not shown)` : ''}`
  const headingChars = Math.floor((W - left - 8) / 6.2)
  const isLinked = shown.some(isActive)
  const link = !isLinked
    ? ''
    : isWide
      ? `<path d="M200 150 H216" stroke="#f3b843" stroke-width="2.5" stroke-dasharray="5 4"/>`
      : `<path d="M60 216 V242" stroke="#f3b843" stroke-width="2.5" stroke-dasharray="5 4"/>`

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${area.w}" height="${area.h}" viewBox="0 0 ${W} ${units.H}" font-family="system-ui, sans-serif"><rect width="${W}" height="${units.H}" rx="12" fill="#2c4a52"/><rect x="12" y="10" width="${W - 24}" height="${48 + drop}" rx="10" fill="#dfe6e8"/>${heads.map((line, i) => `<text x="24" y="${30 + 17 * i}" fill="#1b2a30" font-size="13" font-weight="700">${safe(line)}</text>`).join('')}${details.map((line, i) => `<text x="24" y="${31 + 17 * (heads.length + i)}" fill="#41535b" font-size="12.5">${safe(line)}</text>`).join('')}<g transform="translate(0 ${drop})"><path d="M${seat - 10} 57 L${seat} 68 L${seat + 10} 57 Z" fill="#dfe6e8"/><rect x="${seat - 58 * size}" y="${desk}" width="${116 * size}" height="7" rx="3.5" fill="#a8764a"/>${worker(seat, desk, size, mood)}${link}<text x="${isWide ? left : 76}" y="${top + 8}" fill="#fff" font-size="12" font-weight="600">${safe(fit(heading, isWide ? headingChars : Math.floor((W - 84) / 6.2)))}</text>${desks}${envelope}</g></svg>`
}
