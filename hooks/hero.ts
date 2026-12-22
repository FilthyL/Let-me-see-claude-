export type Mood =
  | 'typing'
  | 'reading'
  | 'searching'
  | 'calling'
  | 'thinking'
  | 'worried'
  | 'writing'
  | 'proud'
  | 'waving'
  | 'sad'

const SKIN = '#d97757'
const SHADE = '#b85c3e'
const INK = '#1f1a18'

const spin = (values: string, dur: string, more = '') =>
  `<animateTransform attributeName="transform" type="rotate" values="${values}" dur="${dur}" repeatCount="indefinite"${more}/>`
const slide = (values: string, dur: string, more = '') =>
  `<animateTransform attributeName="transform" type="translate" values="${values}" dur="${dur}" repeatCount="indefinite"${more}/>`

/** A limb that turns about its shoulder at (x, y). */
const limb = (
  x: number,
  y: number,
  rest: number,
  turns: string,
  dur: string,
  held = '',
) =>
  `<g transform="translate(${x} ${y})"><g transform="rotate(${rest})">${turns ? spin(turns, dur) : ''}<rect x="-5" y="-5" width="34" height="11" fill="${SKIN}"/><rect x="24" y="-5" width="5" height="11" fill="${SHADE}"/>${held}</g></g>`

const blink = `<animate attributeName="height" values="15;15;1;15;15;1;15" keyTimes="0;0.5;0.53;0.56;0.9;0.93;0.96" dur="4s" repeatCount="indefinite"/>`
const open = (h = 15, more = blink) =>
  [-20, 13]
    .map(x => `<rect x="${x}" y="-52" width="7" height="${h}" fill="${INK}">${more}</rect><rect x="${x + 4}" y="-50" width="2.5" height="3.5" fill="#fff"/>`)
    .join('')
const happy = `<path d="M-23 -40 L-16.5 -48 L-10 -40 M10 -40 L16.5 -48 L23 -40" fill="none" stroke="${INK}" stroke-width="4.5"/>`
const blush = `<rect x="-33" y="-37" width="9" height="5" fill="#f2a58c"/><rect x="24" y="-37" width="9" height="5" fill="#f2a58c"/>`
const brows = (tilt: number) =>
  `<path d="M-24 ${-57 - tilt} L-9 ${-57 + tilt} M24 ${-57 - tilt} L9 ${-57 + tilt}" stroke="${INK}" stroke-width="3.5"/>`

const rising = (glyphs: string[], x: number, y: number, color: string) =>
  glyphs
    .map(
      (glyph, i) =>
        `<text font-size="13" font-weight="700" font-family="monospace" fill="${color}" opacity="0">${glyph}${slide(`${x + i * 13} ${y};${x + 6 + i * 15} ${y - 38}`, '1.5s', ` begin="${(i * 0.4).toFixed(1)}s"`)}<animate attributeName="opacity" values="0;1;0" dur="1.5s" begin="${(i * 0.4).toFixed(1)}s" repeatCount="indefinite"/></text>`,
    )
    .join('')

const CONFETTI = ['#f3b843', '#7ee2a0', '#8ab8ff', '#f0625a', '#ffffff', '#c79bf2', '#f3b843', '#7ee2a0']
const confetti = CONFETTI.map((color, i) => {
  const x = -56 + i * 16

  return `<rect width="6" height="6" fill="${color}" opacity="0"><animateTransform attributeName="transform" type="translate" values="0 -50;${x} -104;${x * 1.15} -6" keyTimes="0;0.35;1" dur="1.7s" begin="${(i % 3) * 0.12}s" repeatCount="2"/><animate attributeName="opacity" values="1;1;0" keyTimes="0;0.8;1" dur="1.7s" begin="${(i % 3) * 0.12}s" repeatCount="2"/></rect>`
}).join('')

const drop = `<path d="M36 -66 q-6 9 0 12 q6 -3 0 -12 Z" fill="#8ad0ff">${slide('0 0;2 14;2 14', '1.4s')}<animate attributeName="opacity" values="1;1;0" dur="1.4s" repeatCount="indefinite"/></path>`

type Pose = {
  /** Squash and stretch of the whole body. */
  body: string
  eyes: string
  /** Behind and before the body. */
  back?: string
  arms: string
  front?: string
}

const POSES: Record<Mood, Pose> = {
  typing: {
    body: spin('0;-1.5;0;1.5;0', '0.5s') + '',
    eyes: `${brows(0.5)}<g>${slide('3 2;5 2;3 2;1 2;3 2', '1.2s')}${open(12, '')}</g>`,
    arms:
      limb(38, -26, 32, '32;14;32', '0.16s') + limb(24, -20, 42, '20;42;20', '0.16s'),
    front: rising(['{', ';', '}'], 56, -40, '#ffd98a'),
  },
  reading: {
    body: spin('0;1.5;0;-1.5;0', '3s'),
    // Glasses, and eyes that run along the lines.
    eyes: `<g>${slide('-3 2;4 2;-3 4;4 4;-3 2', '2.4s')}${open(11, '')}</g><path d="M-27 -57 h20 v20 h-20 Z M7 -57 h20 v20 h-20 Z M-7 -48 H7" fill="#fff" fill-opacity="0.18" stroke="${INK}" stroke-width="3"/>`,
    arms:
      limb(-38, -26, 125, '', '1s') +
      limb(
        36,
        -22,
        -8,
        '-8;-13;-8',
        '2.4s',
        `<g transform="translate(26 -26)"><rect width="26" height="32" fill="#fff" stroke="#7d8894"/><path d="M4 7 h18 M4 13 h14 M4 19 h18 M4 25 h10" stroke="#8ab8ff" stroke-width="2.5"/></g>`,
      ),
  },
  searching: {
    body: spin('-3;4;-3', '1.8s'),
    eyes: `<g>${slide('-5 0;5 0;-5 0', '1.8s')}${open()}</g>`,
    arms:
      limb(-38, -26, 150, '150;170;150', '1.8s') +
      limb(
        38,
        -30,
        -25,
        '-45;5;-45',
        '1.8s',
        `<g transform="translate(40 0)"><circle r="13" fill="#cfe9ff" fill-opacity="0.75" stroke="#e6eaef" stroke-width="4"/><path d="M-7 -4 a8 8 0 0 1 6 -5" stroke="#fff" stroke-width="2.5" fill="none"/></g>`,
      ),
  },
  calling: {
    body: `<animateTransform attributeName="transform" type="translate" values="0 0;0 -9;0 0;0 0" keyTimes="0;0.25;0.5;1" dur="1.1s" repeatCount="indefinite"/>`,
    eyes: happy + blush,
    arms:
      limb(-38, -28, 215, '205;245;205', '0.55s') +
      limb(38, -28, -40, '-20;-60;-20', '0.55s'),
    front: [0, 1, 2]
      .map(
        i =>
          `<path d="M${54 + i * 9} ${-64 - i * 5} q${9 + i * 3} ${14 + i * 4} 0 ${28 + i * 9}" fill="none" stroke="#ffd98a" stroke-width="3.5" opacity="0"><animate attributeName="opacity" values="0;1;0" dur="0.9s" begin="${i * 0.18}s" repeatCount="indefinite"/></path>`,
      )
      .join(''),
  },
  thinking: {
    body: spin('-3;-6;-3', '2.6s'),
    // One brow up, eyes on the thought.
    eyes: `<g transform="translate(4 -2)">${open()}</g><path d="M-21 -57 H-6 M14 -59 L28 -64" stroke="${INK}" stroke-width="3.5"/>`,
    arms:
      limb(-38, -24, 120, '', '1s') +
      // A hand at the chin that taps.
      limb(42, -14, 200, '200;208;200;200', '1s'),
    front: `<circle cx="42" cy="-70" r="3.5" fill="#fff"/><circle cx="50" cy="-80" r="5" fill="#fff"/><g>${slide('0 0;0 -4;0 0', '2.2s')}<path d="M58 -88 q-7 -14 8 -18 q6 -13 20 -6 q16 -4 16 9 q9 9 -4 15 Z" fill="#fff"/>${[0, 1, 2].map(i => `<circle cx="${70 + i * 10}" cy="-98" r="3" fill="${SKIN}"><animate attributeName="r" values="1.5;3.8;1.5" dur="1.1s" begin="${i * 0.2}s" repeatCount="indefinite"/></circle>`).join('')}</g>`,
  },
  worried: {
    body: spin('-1.5;1.5;-1.5', '0.22s'),
    eyes: `${open(12)}${brows(-4)}`,
    arms:
      limb(-36, -34, 236, '236;230;236', '0.3s') +
      limb(36, -34, -56, '-56;-50;-56', '0.3s'),
    front: drop,
  },
  writing: {
    body: spin('0;-2.5;0;2.5;0', '1.4s'),
    eyes: happy + blush,
    arms:
      limb(-38, -26, 160, '150;195;150', '0.9s') + limb(38, -26, 30, '34;14;34', '0.2s'),
    front: rising(['A', 'b', 'c'], 56, -40, '#ffffff'),
  },
  proud: {
    // Jumps for a moment, then rests with a slow cheer.
    body: `<animateTransform attributeName="transform" type="translate" values="0 0;0 -24;0 0;0 -16;0 0;0 0" keyTimes="0;0.12;0.24;0.36;0.48;1" dur="2.4s" repeatCount="2"/>`,
    eyes: happy + blush,
    back: confetti,
    arms:
      limb(-38, -32, 235, '225;240;225', '1.6s') +
      limb(38, -32, -55, '-45;-60;-45', '1.6s'),
  },
  waving: {
    body: spin('0;2;0;-2;0', '3s'),
    eyes: `${open()}${blush}`,
    arms:
      limb(-38, -24, 125, '', '1s') + limb(38, -32, -60, '-40;-80;-40;-80;-40', '1.3s'),
  },
  sad: {
    body: spin('5;6;5', '3s'),
    eyes: `<path d="M-22 -50 l10 10 M-12 -50 l-10 10 M12 -50 l10 10 M22 -50 l-10 10" stroke="${INK}" stroke-width="3.5"/>`,
    arms: limb(-38, -22, 105, '', '1s') + limb(38, -22, 75, '', '1s'),
    front: drop,
  },
}

/** Claude, standing with its feet at (x, y), about 104 by 74 at scale 1. */
export const hero = (x: number, y: number, scale: number, mood: Mood) => {
  const pose = POSES[mood]
  const legs = [-30, -18, 12, 24]
    .map((at, i) => {
      const step =
        mood === 'typing' || mood === 'searching'
          ? `<animate attributeName="height" values="13;9;13" dur="0.5s" begin="${i % 2 ? 0.25 : 0}s" repeatCount="indefinite"/>`
          : ''

      return `<rect x="${at}" y="-13" width="7" height="13" fill="${SHADE}">${step}</rect>`
    })
    .join('')

  return `<g transform="translate(${x} ${y}) scale(${scale})"><ellipse cx="0" cy="1" rx="42" ry="4" fill="#000" opacity="0.22"/>${pose.back ?? ''}<g>${pose.body}${legs}<rect x="-40" y="-68" width="80" height="56" fill="${SKIN}"/><rect x="-40" y="-17" width="80" height="5" fill="${SHADE}"/><rect x="-36" y="-65" width="24" height="4" fill="#eb9a7e"/>${pose.eyes}${pose.arms}</g>${pose.front ?? ''}</g>`
}
