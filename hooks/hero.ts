export type Mood =
  | 'typing'
  | 'reading'
  | 'thinking'
  | 'happy'
  | 'resting'
  | 'sad'

const SKIN = '#d97757'
const INK = '#1f1a18'

const move = (values: string, dur: string, more = 'repeatCount="indefinite"') =>
  `<animateTransform attributeName="transform" type="translate" values="${values}" dur="${dur}" calcMode="spline" keySplines="${values.split(';').slice(1).map(() => '0.4 0 0.6 1').join(';')}" ${more}/>`

const eyes = (h: number, y: number, more = '') =>
  [-20, 15]
    .map(x => `<rect x="${x}" y="${y}" width="5" height="${h}" fill="${INK}">${more}</rect>`)
    .join('')
const blink = `<animate attributeName="opacity" values="1;1;0;0;1;1" keyTimes="0;0.9;0.925;0.95;0.975;1" dur="6s" repeatCount="indefinite"/>`

const EYES: Record<Mood, string> = {
  typing: `<g>${move('0 1;0 1;2 1;0 1', '3s')}${eyes(10, -40, blink)}</g>`,
  reading: `<g>${move('-3 1;3 1;-3 1', '3s')}${eyes(10, -40, blink)}</g>`,
  thinking: `<g transform="translate(3 -3)">${eyes(10, -40, blink)}</g>`,
  happy: `<path d="M-22 -31 L-17.5 -37 L-13 -31 M13 -31 L17.5 -37 L22 -31" fill="none" stroke="${INK}" stroke-width="4"/>`,
  resting: eyes(10, -40, blink),
  sad: eyes(5, -34),
}

const BODY: Partial<Record<Mood, string>> = {
  typing: move('0 0;0 -1.2;0 0', '1.8s'),
  thinking: move('0 0;0 -2;0 0', '3.2s'),
  // One small hop when something works.
  happy: move('0 0;0 -7;0 0', '0.8s', 'repeatCount="1"'),
}

/** Claude Code's mascot, its feet at (x, y): 80 wide and 50 tall at scale 1. */
export const hero = (x: number, y: number, scale: number, mood: Mood) => {
  const tap = (begin: string) =>
    mood === 'typing' ? move('0 0;0 4;0 0', '0.9s', `begin="${begin}" repeatCount="indefinite"`) : ''
  const legs = [-25, -15, 10, 20]
    .map(at => `<rect x="${at}" y="-11" width="5" height="11" fill="${SKIN}"/>`)
    .join('')
  const dots =
    mood === 'thinking'
      ? [0, 1, 2]
          .map(
            i =>
              `<circle cx="${-9 + i * 9}" cy="-61" r="2.6" fill="#fff" opacity="0.75"><animate attributeName="opacity" values="0.5;1;0.5" dur="2.6s" begin="${(i * 0.4).toFixed(1)}s" repeatCount="indefinite"/></circle>`,
          )
          .join('')
      : ''

  return `<g transform="translate(${x} ${y}) scale(${scale})">${dots}<g>${BODY[mood] ?? ''}${legs}<rect x="-30" y="-50" width="60" height="40" fill="${SKIN}"/><rect x="-40" y="-30" width="11" height="10" fill="${SKIN}">${tap('0s')}</rect><rect x="29" y="-30" width="11" height="10" fill="${SKIN}">${tap('0.45s')}</rect>${EYES[mood]}</g></g>`
}

/** The mascot at work behind an open laptop that stands at (x, y). */
export const worker = (x: number, y: number, scale: number, mood: Mood) =>
  `${hero(x, y, scale, mood)}<g transform="translate(${x} ${y}) scale(${scale})"><rect x="-27" y="-24" width="54" height="22" rx="2.5" fill="#c5ced8"/><rect x="-2.5" y="-15" width="5" height="5" rx="2.5" fill="#8b97a4"/><rect x="-33" y="-3" width="66" height="3.5" rx="1.5" fill="#98a4b0"/></g>`
