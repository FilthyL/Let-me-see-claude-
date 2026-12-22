import type { Chat, Helper, Step, Talk } from '../types'
import { fit, moodOf, safe } from './computer'
import { hero, type Mood } from './hero'

const DOING: Record<Step['kind'], string> = {
  command: 'Running a command in the terminal',
  file: 'Working with a file',
  web: 'Using the web',
  agent: 'Handing work to a helper',
  other: 'Using a tool',
  chat: 'Talking with you',
}

const LINES = [44, 62, 30, 54, 38]

/** A laptop whose screen fills with lines while its owner works. */
const laptop = (x: number, y: number, k: number, isBusy: boolean) => {
  const lines = LINES.map((width, i) => {
    const w = width * k
    const at = `x="${8 * k}" y="${(8 + i * 9) * k}" height="${4 * k}" rx="${k}" fill="${i % 2 ? '#8ab8ff' : '#7ee2a0'}"`

    return isBusy
      ? `<rect ${at} width="0"><animate attributeName="width" values="0;0;${w};${w};0" keyTimes="0;${(i * 0.15).toFixed(2)};${(i * 0.15 + 0.14).toFixed(2)};0.97;1" dur="3s" repeatCount="indefinite"/></rect>`
      : `<rect ${at} width="${w}" opacity="0.4"/>`
  }).join('')

  return `<g transform="translate(${x} ${y})"><rect width="${84 * k}" height="${58 * k}" rx="${4 * k}" fill="#171b21" stroke="#aab4c0" stroke-width="${2.5 * k}"/>${lines}<path d="M${-6 * k} ${68 * k} L${2 * k} ${59 * k} H${82 * k} L${90 * k} ${68 * k} Z" fill="#c5ced8"/><path d="M${8 * k} ${63.5 * k} H${76 * k}" stroke="#7d8894" stroke-width="${3 * k}" stroke-dasharray="${4 * k} ${1.5 * k}"/></g>`
}

const HELPER_H = 98
const HELPER_W = 290

/** Claude at a desk, and each helper it has started at a desk of its own. */
export const drawOffice = (
  steps: readonly Step[],
  helpers: readonly Helper[],
  columns: number,
  phase: Chat['phase'] = 'idle',
  talks: readonly Talk[] = [],
) => {
  const W = Math.round(Math.max(340, Math.min(900, columns * 8)))
  const isWide = W >= 480
  const mine = steps.filter(step => step.agentId === '')
  const step = mine.findLast(one => one.status === 'running') ?? mine.at(-1)
  const isRunning = step?.status === 'running'
  const isBusy = isRunning || phase !== 'idle'
  const bubbleChars = Math.floor((W - 48) / 7.2)
  const [headline, detail] = isRunning
    ? [DOING[step.kind], step.title]
    : phase === 'thinking'
      ? ['Thinking', step ? 'Working out what to do or say next' : 'Reading your message']
      : phase === 'writing'
        ? ['Writing a reply to you', 'The words appear on the screen below']
        : phase === 'preparing'
          ? ['Getting the next step ready', 'Writing the command or file it needs']
          : ['Your turn', step ? `Last step: ${step.title}` : 'Give Claude a task to see it work.']

  const mood: Mood = isRunning
    ? moodOf(step)
    : phase === 'thinking'
      ? step?.status === 'failed'
        ? 'worried'
        : 'thinking'
      : phase === 'writing'
        ? 'writing'
        : phase === 'preparing'
          ? 'typing'
          : step
            ? 'proud'
            : 'waving'

  const left = isWide ? 262 : 12
  const top = isWide ? 78 : 226
  const cols = Math.max(1, Math.floor((W - left - 8) / HELPER_W))
  const slot = (W - left - 8) / cols
  const isActive = (one: Helper) => one.status === 'running'
  const order = [...helpers].sort(
    (a, b) => Number(isActive(b)) - Number(isActive(a)) || b.startTime - a.startTime,
  )
  const shown = order.slice(0, 6)
  const nameOf = (id: string) =>
    id === ''
      ? 'Claude'
      : id === 'you'
        ? 'you'
        : (helpers.find(one => one.id === id || one.name === id)?.name ?? id)
  const spotOf = (id: string) => {
    const i = shown.findIndex(one => one.id === id || one.name === id)
    if (i === -1) return id === '' ? { x: 176, y: 140 } : undefined

    return {
      x: left + slot * (i % cols) + 60,
      y: top + 18 + HELPER_H * Math.floor(i / cols) - 2,
    }
  }
  // The newest message flies as an envelope until its reader takes a step.
  const mail = talks.at(-1)
  const start = mail && spotOf(mail.from)
  const end = mail && spotOf(mail.to)
  const isFresh = mail && !steps.some(one => one.startedAt > mail.at + 1_500)
  const envelope =
    start && end && isFresh
      ? `<g opacity="0"><animateTransform attributeName="transform" type="translate" from="${start.x} ${start.y}" to="${end.x} ${end.y}" dur="1.3s" repeatCount="4" fill="freeze"/><animate attributeName="opacity" values="1;1;0" keyTimes="0;0.85;1" dur="1.3s" repeatCount="4" fill="freeze"/><rect width="26" height="18" rx="3" fill="#fff" stroke="#85592f"/><path d="M1 2 L13 11 L25 2" fill="none" stroke="#85592f" stroke-width="1.6"/></g>`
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
      // Only a helper that has just started pops in, not one drawn again.
      const pop =
        isOn && own.length <= 1
          ? `<animateTransform attributeName="transform" type="scale" values="0;1.15;1" keyTimes="0;0.7;1" dur="0.5s" fill="freeze"/>`
          : ''

      return `<g transform="translate(${x} ${y})" opacity="${isOn ? 1 : 0.65}"><g>${pop}<rect width="${slot - 8}" height="${HELPER_H - 8}" rx="8" fill="#ffffff" fill-opacity="0.1" stroke="${isOn ? '#f3b843' : '#ffffff'}" stroke-opacity="${isOn ? 1 : 0.3}"/>${hero(25, 54, 0.32, isOn ? moodOf(last?.status === 'running' ? last : undefined) === 'waving' ? 'thinking' : moodOf(last) : one.status === 'completed' ? 'waving' : 'sad')}${laptop(50, 24, 0.38, isOn)}<text x="92" y="20" fill="#fff" font-size="12" font-weight="700">${safe(fit(one.name, chars))}</text><text x="92" y="38" fill="#fff" font-size="11.5">${safe(fit(one.task, chars))}</text><text x="92" y="56" fill="${isOn ? '#ffd98a' : '#d5dee8'}" font-size="11.5">${safe(fit(doing, chars))}</text>${words ? `<rect x="8" y="66" width="${slot - 24}" height="19" rx="8" fill="#fff"/><text x="16" y="80" fill="#1b2a30" font-size="11.5">${safe(fit(words, Math.floor((slot - 40) / 6.2)))}</text>` : ''}</g></g>`
    })
    .join('')
  const rows = Math.ceil(shown.length / cols)
  const extra = order.length - shown.length
  const heading =
    order.length === 0
      ? 'No helpers working yet'
      : `Helpers: ${order.filter(isActive).length} working, ${order.length} started${extra > 0 ? ` (${extra} not shown)` : ''}`
  const headingChars = Math.floor((W - left - 8) / 6.2)
  const H = Math.max(isWide ? 232 : 252, top + 24 + rows * HELPER_H)
  const isLinked = shown.some(isActive)
  const link = !isLinked
    ? ''
    : isWide
      ? `<path d="M244 172 H258" stroke="#f3b843" stroke-width="2.5" stroke-dasharray="5 4"><animate attributeName="stroke-dashoffset" from="9" to="0" dur="0.5s" repeatCount="indefinite"/></path>`
      : `<path d="M60 216 V242" stroke="#f3b843" stroke-width="2.5" stroke-dasharray="5 4"><animate attributeName="stroke-dashoffset" from="9" to="0" dur="0.5s" repeatCount="indefinite"/></path>`

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif"><rect width="${W}" height="${H}" rx="12" fill="#2c4a52"/><rect x="12" y="10" width="${W - 24}" height="48" rx="10" fill="#fff"/><path d="M50 57 L60 68 L70 57 Z" fill="#fff"/><text x="24" y="30" fill="#1b2a30" font-size="13" font-weight="700">${safe(fit(headline, bubbleChars))}</text><text x="24" y="48" fill="#41535b" font-size="12.5">${safe(fit(detail, bubbleChars))}</text>${laptop(146, 126, 0.95, isBusy)}<rect x="8" y="190" width="242" height="9" rx="3" fill="#a8764a"/><rect x="22" y="199" width="8" height="17" fill="#85592f"/><rect x="226" y="199" width="8" height="17" fill="#85592f"/>${hero(74, 190, 1, mood)}${link}<text x="${isWide ? left : 76}" y="${top + 8}" fill="#fff" font-size="12" font-weight="600">${safe(fit(heading, isWide ? headingChars : Math.floor((W - 84) / 6.2)))}</text>${desks}${envelope}</svg>`
}
