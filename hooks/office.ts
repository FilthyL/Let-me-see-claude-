import type { Helper, Step } from '../types'
import { fit, mascot, safe } from './computer'

const DOING: Record<Step['kind'], string> = {
  command: 'Running a command in the terminal',
  file: 'Working with a file',
  web: 'Using the web',
  agent: 'Handing work to a helper',
  other: 'Using a tool',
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

/** An arm, from the body to the keys, that taps them. */
const arm = (isBusy: boolean) =>
  `<g><path d="M96 124 L126 147" stroke="#d97757" stroke-width="10"/>${isBusy ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -5;0 0" dur="0.25s" repeatCount="indefinite"/>` : ''}</g>`

const HELPER_H = 78
const HELPER_W = 290

/** Claude at a desk, and each helper it has started at a desk of its own. */
export const drawOffice = (
  steps: readonly Step[],
  helpers: readonly Helper[],
  columns: number,
) => {
  const W = Math.round(Math.max(340, Math.min(900, columns * 8)))
  const isWide = W >= 480
  const mine = steps.filter(step => step.agentId === '')
  const step = mine.findLast(one => one.status === 'running') ?? mine.at(-1)
  const isBusy = step?.status === 'running'
  const bubbleChars = Math.floor((W - 48) / 7.2)
  const headline = !step
    ? 'Ready for your next task'
    : isBusy
      ? DOING[step.kind]
      : step.status === 'done'
        ? 'Finished this step'
        : step.status === 'failed'
          ? 'This step did not work'
          : 'This step was stopped'

  const left = isWide ? 250 : 12
  const top = isWide ? 78 : 196
  const cols = Math.max(1, Math.floor((W - left - 8) / HELPER_W))
  const slot = (W - left - 8) / cols
  const isActive = (one: Helper) => one.status === 'running'
  const order = [...helpers].sort(
    (a, b) => Number(isActive(b)) - Number(isActive(a)) || b.startTime - a.startTime,
  )
  const shown = order.slice(0, 6)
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
      // Only a helper that has just started pops in, not one drawn again.
      const pop =
        isOn && own.length <= 1
          ? `<animateTransform attributeName="transform" type="scale" values="0;1.15;1" keyTimes="0;0.7;1" dur="0.5s" fill="freeze"/>`
          : ''

      return `<g transform="translate(${x} ${y})" opacity="${isOn ? 1 : 0.65}"><g>${pop}<rect width="${slot - 8}" height="${HELPER_H - 8}" rx="8" fill="#ffffff" fill-opacity="0.1" stroke="${isOn ? '#f3b843' : '#ffffff'}" stroke-opacity="${isOn ? 1 : 0.3}"/>${mascot(6, 24, 1.9, isOn)}${laptop(46, 20, 0.42, isOn)}<text x="92" y="20" fill="#fff" font-size="12" font-weight="700">${safe(fit(one.name, chars))}</text><text x="92" y="38" fill="#fff" font-size="11.5">${safe(fit(one.task, chars))}</text><text x="92" y="56" fill="${isOn ? '#ffd98a' : '#d5dee8'}" font-size="11.5">${safe(fit(doing, chars))}</text></g></g>`
    })
    .join('')
  const rows = Math.ceil(shown.length / cols)
  const extra = order.length - shown.length
  const heading =
    order.length === 0
      ? 'No helpers working yet'
      : `Helpers: ${order.filter(isActive).length} working, ${order.length} started${extra > 0 ? ` (${extra} not shown)` : ''}`
  const headingChars = Math.floor((W - left - 8) / 6.2)
  const H = Math.max(isWide ? 200 : 222, top + 24 + rows * HELPER_H)
  const isLinked = shown.some(isActive)
  const link = !isLinked
    ? ''
    : isWide
      ? `<path d="M222 142 H246" stroke="#f3b843" stroke-width="2.5" stroke-dasharray="5 4"><animate attributeName="stroke-dashoffset" from="9" to="0" dur="0.5s" repeatCount="indefinite"/></path>`
      : `<path d="M60 186 V212" stroke="#f3b843" stroke-width="2.5" stroke-dasharray="5 4"><animate attributeName="stroke-dashoffset" from="9" to="0" dur="0.5s" repeatCount="indefinite"/></path>`

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif"><rect width="${W}" height="${H}" rx="12" fill="#2c4a52"/><rect x="12" y="10" width="${W - 24}" height="48" rx="10" fill="#fff"/><path d="M50 57 L60 68 L70 57 Z" fill="#fff"/><text x="24" y="30" fill="#1b2a30" font-size="13" font-weight="700">${safe(fit(headline, bubbleChars))}</text><text x="24" y="48" fill="#41535b" font-size="12.5">${safe(fit(step?.title ?? 'Give Claude a task to see it work.', bubbleChars))}</text>${mascot(18, 98, 5, isBusy)}${arm(isBusy)}${laptop(126, 84, 1.05, isBusy)}<rect x="8" y="156" width="216" height="9" rx="3" fill="#a8764a"/><rect x="22" y="165" width="8" height="20" fill="#85592f"/><rect x="202" y="165" width="8" height="20" fill="#85592f"/>${link}<text x="${isWide ? left : 76}" y="${top + 8}" fill="#fff" font-size="12" font-weight="600">${safe(fit(heading, isWide ? headingChars : Math.floor((W - 84) / 6.2)))}</text>${desks}</svg>`
}
