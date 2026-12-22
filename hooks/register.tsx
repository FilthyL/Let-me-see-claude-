import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Chat, Explorer, Helper, Step, Talk, Temp, View } from '../types'
import { APP_OF, APPS, DOCK_ROWS, PROMPT_ROWS, drawChat, drawIcon, drawComputer, layoutOf, still } from './computer'
import { clean, cut, lookOf } from './describe'
import { LIST, readExplorer, rowsOf } from './explorer'
import { drawOffice } from './office'

const PANE = 'let-me-see'
const TITLE = 'What Claude is doing'
const MAX_STEPS = 100
// A drawing may hold 100,000 characters in all; the rest is headroom.
const MAX_TOTAL = 45_000
const MAX_OUTPUT = 6_000
const MAX_FILES = 60
const PREVIEW_LINES = 15
const PREVIEW_CHARS = 1_200
// An Image holds 2 MiB of bytes at most.
const MAX_PICTURE = 2_000_000

const steps = atom({ plugin: 'let-me-see', key: 'steps' } as const, [], {
  shape: 'steps-4',
})
const helpers = atom({ plugin: 'let-me-see', key: 'helpers' } as const, [], {
  shape: 'helpers-1',
})
const chat = atom(
  { plugin: 'let-me-see', key: 'chat' } as const,
  { phase: 'idle', asked: '', askedAt: 0, reply: '', changedAt: 0 },
  { shape: 'chat-2' },
)
const talks = atom({ plugin: 'let-me-see', key: 'talks' } as const, [], {
  shape: 'talks-1',
})
const explorer = atom(
  { plugin: 'let-me-see', key: 'explorer' } as const,
  { root: '', branch: '', commit: '', total: 0, files: [] },
  { shape: 'explorer-1' },
)
const temp = atom(
  { plugin: 'let-me-see', key: 'temp' } as const,
  { total: 0, files: [], pictures: [], error: '' },
  { shape: 'temp-2' },
)
const expanded = atom({ plugin: 'let-me-see', key: 'expanded' } as const, [], {
  shape: 'expanded-1',
})
const view = atom(
  { plugin: 'let-me-see', key: 'view' } as const,
  { tab: 'computer', filter: 'all', isBrief: false, isStill: false, stepId: '', app: '' },
  { shape: 'view-4' },
)

const TABS = [
  ['computer', 'Computer'],
  ['live', 'All steps'],
  ['screen', 'Screen'],
  ['access', 'Allowed'],
  ['files', 'Files'],
] as const

const KINDS = [
  ['command', 'Commands', 'warning'],
  ['file', 'Files', 'success'],
  ['web', 'Web', 'suggestion'],
  ['agent', 'Helpers', 'merged'],
  ['other', 'Other', 'inactive'],
] as const

const MODES: Record<string, string> = {
  default: 'Claude asks you before risky actions.',
  acceptEdits: 'Claude edits files freely and asks before other risky actions.',
  plan: 'Claude can only look and plan. It changes nothing.',
  auto: 'An automatic safety check approves or blocks actions, so you are rarely asked.',
  dontAsk: 'Anything not already allowed is refused without asking you.',
  bypassPermissions: 'Claude can act without permission checks.',
}

const STATUS = {
  running: ['warning', 'running'],
  done: ['success', 'done'],
  failed: ['error', 'failed'],
  stopped: ['inactive', 'stopped'],
} as const

const RULES = [
  ['allow', 'Always allowed', 'success'],
  ['ask', 'Asks you first', 'warning'],
  ['deny', 'Never allowed', 'error'],
] as const

const took = (ms: number) =>
  ms < 0 ? '' : ms < 1_000 ? `${ms} ms` : `${(ms / 1_000).toFixed(1)} s`

const scene = atom(
  { plugin: 'let-me-see', key: 'scene' } as const,
  {
    steps: [],
    chat: { phase: 'idle', asked: '', askedAt: 0, reply: '', changedAt: 0 },
    talks: [],
  },
  { shape: 'scene-1' },
)

// Photosensitive safety: however fast steps and words come, the panel changes
// at most this often, well under the three flashes a second that can harm.
const PAINT_EVERY = 1_000
let paintedAt = 0
let isPaintDue = false

const paint = ($: EngineInterface) => {
  if (isPaintDue) return
  isPaintDue = true
  $.clock.after(Math.max(1, paintedAt + PAINT_EVERY - Date.now()), async () => {
    isPaintDue = false
    paintedAt = Date.now()
    try {
      const now = {
        steps: await read($, steps),
        chat: await read($, chat),
        talks: await read($, talks),
      }
      await update($, scene, () => now)
    } catch {}
  })
}

/** Keeps the newest steps that fit. */
const trim = (list: Step[]) => {
  let size = 0
  let from = list.length
  while (from > 0 && list.length - from < MAX_STEPS) {
    const one = list[from - 1]!
    size +=
      one.input.length + one.output.length + one.actions.join('').length + 300
    if (size > MAX_TOTAL) break
    from--
  }

  return list.slice(from)
}

const finish = async (
  $: EngineInterface,
  id: string,
  status: Step['status'],
  output: string,
) => {
  // Watching must never stop the work: a failed note is let go.
  try {
    const now = Date.now()
    await update($, steps, list =>
      trim(
        list.map(one =>
          one.id === id
            ? {
                ...one,
                status,
                output: cut(clean(output).trim(), MAX_OUTPUT),
                ms: Math.max(0, Math.round(now - one.startedAt)),
              }
            : one,
        ),
      ),
    )
  } catch {}
  paint($)
}

const YOURS = 'Typed by the person in the panel'
let yourCount = 0

/** Runs a command the person typed in the Terminal, and only that. A deny rule
 *  is looked up first; the engine's own permission check follows on the call. */
const runYours = async ($: EngineInterface, typed: string) => {
  const command = typed.trim()
  if (command === '') return
  const startedAt = Date.now()
  const id = `you-${startedAt}-${yourCount++}`
  const step: Step = {
    id,
    tool: 'Bash',
    ...lookOf({ tool: 'Bash', command, description: 'Your command' }),
    at: new Date(startedAt).toISOString().slice(11, 19),
    startedAt,
    ms: -1,
    agentId: '',
    isYours: true,
    status: 'running',
    output: '',
  }
  await update($, steps, list => trim([...list, step]))
  await update($, view, (old): View => ({ ...old, stepId: '', app: 'terminal' }))
  paint($)
  try {
    const verdict = await $.tool.check({ tool: 'Bash', input: { command } })
    if (verdict.decision === 'deny') {
      await finish($, id, 'failed', `Not run: your permission rules deny it. ${verdict.reason ?? ''}`)
      return
    }
  } catch (error) {
    await finish($, id, 'failed', `Not run: your permission rules could not be read. ${String(error)}`)
    return
  }
  // Not awaited: a long command must not hold the box.
  void $.tool
    .call({
      tool: 'Bash',
      command,
      description: YOURS,
      consent: `The user typed this command in the panel's Terminal box and pressed run: ${command}`,
    })
    .then(ran =>
      finish(
        $,
        id,
        ran.deny !== undefined || ran.isError === true ? 'failed' : 'done',
        /^Permission to use Bash/.test(ran.deny ?? ran.text ?? '')
          ? 'Not run: the permission check refused this command.'
          : (ran.deny ?? ran.text ?? '') || '(no output)',
      ),
    )
    .catch(error => finish($, id, 'failed', String(error)))
    .then(() => refreshExplorer($))
}

const MAX_CHAT = 3_000
// How often the words of a reply are drawn while they arrive.
const REPLY_EVERY = 1_000

/** Notes where the conversation stands; a failed note never stops the reply. */
const noteChat = async ($: EngineInterface, change: Partial<Chat>) => {
  try {
    await update($, chat, old => ({ ...old, ...change, changedAt: Date.now() }))
  } catch {}
  paint($)
}

const MAX_TALKS = 20
const MAX_TALK = 1_200

/** Adds one message to the conversation; a failed note stops nothing. */
const noteTalk = async (
  $: EngineInterface,
  from: string,
  to: string,
  text: string,
) => {
  const said = cut(clean(text).trim(), MAX_TALK)
  if (said === '') return
  try {
    const at = Date.now()
    await update($, talks, list =>
      [...list, { id: `${at}-${list.at(-1)?.id.length ?? 0}-${from}-${to}`, from, to, text: said, at } satisfies Talk]
        // Two messages of one moment still need an address each.
        .map((one, i, all) =>
          all.findIndex(other => other.id === one.id) === i ? one : { ...one, id: `${one.id}+` },
        )
        .slice(-MAX_TALKS),
    )
  } catch {}
  paint($)
}

/** A new message from the person: the panel lets go of the task before it. */
const noteAsked = async ($: EngineInterface, text: string) => {
  try {
    // A step still running belongs to work that goes on.
    await update($, steps, list => list.filter(one => one.status === 'running'))
    await update($, talks, () => [])
    await update($, expanded, ids => ids.filter(id => id.startsWith('folder:')))
    await update($, view, (old): View => ({ ...old, stepId: '', app: '' }))
  } catch {}
  await noteChat($, {
    asked: clean(text).trim().slice(0, MAX_CHAT),
    askedAt: Date.now(),
    reply: '',
  })
}

const refreshExplorer = async ($: EngineInterface) => {
  try {
    const ran = await $.process.run(LIST, { timeoutMs: 10_000 })
    const read1 = readExplorer(ran.stdout)
    const now: Explorer = {
      ...read1,
      commit: clean(read1.commit),
      files: read1.files.map(one => ({ ...one, path: clean(one.path) })),
    }
    const before = await read($, explorer)
    if (JSON.stringify(before) !== JSON.stringify(now)) {
      await update($, explorer, () => now)
    }
  } catch {}
}

const refreshHelpers = async ($: EngineInterface) => {
  try {
    const now: Helper[] = (await $.agent.list()).slice(-60).map(one => ({
      id: one.id,
      name: clean(one.name ?? one.type).slice(0, 80),
      task: clean(one.description).replace(/\s+/g, ' ').slice(0, 160),
      status: one.taskStatus,
      startTime: one.startTime,
    }))
    const before = await read($, helpers)
    if (JSON.stringify(before) !== JSON.stringify(now)) {
      await update($, helpers, () => now)
    }
  } catch {}
}

const refreshTemp = async ($: EngineInterface) => {
  let now: Temp
  try {
    const ran = await $.process.run(
      ['find', '/tmp/', '-type', 'f', '-printf', '%T@\t%TH:%TM\t%s\t%p\n'],
      { timeoutMs: 10_000 },
    )
    const rows = ran.stdout
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const [stamp = '', time = '', size = '0', ...path] = line.split('\t')
        return { stamp, time, size: Number(size), path: path.join('\t') }
      })
      .sort((a, b) => Number(b.stamp) - Number(a.stamp))
    now = {
      total: rows.length,
      files: rows
        .slice(0, MAX_FILES)
        .map(row =>
          clean(
            `${row.time}  ${row.size < 1_024 ? `${row.size} B` : `${Math.round(row.size / 1_024)} KB`}  ${row.path}`,
          ).slice(0, 300),
        ),
      pictures: rows
        .filter(row => /\.png$/i.test(row.path) && row.size <= MAX_PICTURE)
        .slice(0, 8)
        .map(({ path, time, stamp }) => ({ path, time, stamp })),
      error: rows.length === 0 ? clean(ran.stderr).slice(0, 300) : '',
    }
  } catch (error) {
    now = {
      total: 0,
      files: [],
      pictures: [],
      error: clean(String(error)).slice(0, 300),
    }
  }
  const before = await read($, temp)
  if (JSON.stringify(before) !== JSON.stringify(now)) {
    await update($, temp, () => now)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'watch',
      description: 'Open the panel that shows everything Claude does',
    })
    // A step still marked running here was cut off by a restart.
    await update($, steps, list =>
      list.map(one =>
        one.status === 'running' ? { ...one, status: 'stopped' as const } : one,
      ),
    )
    paint($)
    void $.ui.open({ id: PANE, title: TITLE })
    void refreshTemp($)
    void refreshHelpers($)
    void refreshExplorer($)
    $.clock.every(5_000, () => refreshTemp($))
    $.clock.every(4_000, () => refreshExplorer($))
    $.clock.every(2_000, () => refreshHelpers($))

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const sent = await next(e)
    // Only what the person wrote is theirs; notices arrive this way too.
    const isPerson = ['composer', 'bridge', 'sdk'].includes(e.origin?.kind ?? 'composer')
    if (isPerson && !e.isMeta && sent.drop === undefined) await noteAsked($, e.text)

    return sent
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.agentId !== undefined) {
      await refreshHelpers($)
      await noteTalk($, e.parentAgentId ?? '', started.agentId, `${e.description}\n${e.prompt}`)
    }

    return started
  })

  on('agent.report', async ($, e, next) => {
    const told = await next(e)
    await noteTalk($, e.agentId, e.parentAgentId ?? '', e.text)

    return told
  })

  on('session.send', async ($, e, next) => {
    const sent = await next(e)
    if (sent.isDelivered) await noteTalk($, e.agentId ?? '', clean(e.to), e.text)

    return sent
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await noteChat($, {
        phase: 'thinking',
        reply: '',
      })
    }

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)

    let phase: Chat['phase'] = 'thinking'
    let reply = ''
    let drawnAt = 0
    await noteChat($, { phase })
    for await (const chunk of next(e)) {
      const to: Chat['phase'] =
        chunk.kind === 'text'
          ? 'writing'
          : chunk.kind === 'tool'
            ? 'preparing'
            : chunk.kind === 'thinking'
              ? 'thinking'
              : phase
      if (chunk.kind === 'text') reply += chunk.text
      const isDue =
        chunk.kind === 'text' && Date.now() - drawnAt >= REPLY_EVERY
      if (to !== phase || isDue) {
        phase = to
        drawnAt = Date.now()
        // Not awaited, so the words are never held up by the drawing.
        void noteChat($, {
          phase,
          ...(reply === '' ? {} : { reply: clean(reply).slice(-MAX_CHAT) }),
        })
      }
      yield chunk
    }
    if (reply !== '') {
      await noteChat($, { reply: clean(reply).slice(-MAX_CHAT) })
    }
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) await noteChat($, { phase: 'idle' })

    return next(e)
  })

  on('command.run', { command: 'watch' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE, placement: 'full' })

    return { text: 'Panel opened.' }
  })

  on('tool.call', async ($, e, next) => {
    // The person's own command is noted where it is typed.
    if (e.tool === 'Bash' && e.description === YOURS) return next(e)
    const id = e.tool_use_id
    try {
      const startedAt = Date.now()
      const step: Step = {
        id,
        tool: e.tool,
        ...lookOf(e),
        at: new Date(startedAt).toISOString().slice(11, 19),
        startedAt,
        ms: -1,
        agentId: e.agentId ?? '',
        status: 'running',
        output: '',
      }
      await update($, steps, list => trim([...list, step]))
    } catch {}
    paint($)

    let ran
    try {
      ran = await next(e)
    } catch (error) {
      await finish($, id, 'failed', String(error))
      throw error
    }
    const isFailed = ran.deny !== undefined || ran.isError === true
    await finish($, id, isFailed ? 'failed' : 'done', ran.deny ?? ran.text ?? '')
    if (['Bash', 'Edit', 'Write', 'NotebookEdit'].includes(e.tool)) {
      void refreshExplorer($)
    }

    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Code, Image, Progress, Input } = $.ui.resolve(e)
    // The terminal is the one surface that draws no Svg.
    const Svg = e.surface === 'terminal' ? undefined : $.ui.resolve(e).Svg
    const { steps: list, chat: talk, talks: said } = await read($, scene)
    const now = await read($, view)
    const drawn = (svg: string) => (now.isStill ? still(svg) : svg)
    const open = await read($, expanded)
    const isFull = e.props.placement === 'full'
    const show = (change: Partial<View>) =>
      update($, view, old => ({ ...old, ...change }))
    const toggle = (id: string) =>
      update($, expanded, ids =>
        ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id].slice(-100),
      )

    const messages = (said: Talk[], team: Helper[]) => {
      const nameOf = (id: string) =>
        id === ''
          ? 'Claude'
          : (team.find(one => one.id === id || one.name === id)?.name ?? id)

      return (
        <Box flexDirection="column" gap={1}>
          <Text weight="semibold">Claude and helpers</Text>
          {said.slice(-12).map(one => {
            const isLong = one.text.length > 280
            const isOpen = open.includes(one.id)

            return (
              <Box flexDirection="column">
                <Text size="caption" weight="semibold">
                  {nameOf(one.from)} to {nameOf(one.to)}
                </Text>
                <Text>
                  {isLong && !isOpen ? `${one.text.slice(0, 280)}...` : one.text}
                </Text>
                {isLong && (
                  <Box>
                    <Button
                      key={`more-${one.id}`}
                      label={isOpen ? 'Show less' : 'Read more'}
                      onPress={() => toggle(one.id)}
                    />
                  </Box>
                )}
              </Box>
            )
          })}
        </Box>
      )
    }

    const computer = async () => {
      const team = (await read($, helpers)).filter(
        one => one.status === 'running' || one.startTime >= talk.askedAt,
      )
      const project = await read($, explorer)
      const last = list.at(-1)
      // The chat window stands in front while words are newer than any step.
      const isTalk =
        now.app === 'chat' ||
        (now.app === '' &&
        !list.some(one => one.id === now.stepId) &&
        talk.asked + talk.reply !== '' &&
        last?.status !== 'running' &&
        talk.changedAt > (last ? last.startedAt + Math.max(0, last.ms) : 0))
      // A pressed icon keeps to its own app's steps.
      const isPinned = now.app !== '' && now.app !== 'chat'
      const mine = isPinned ? list.filter(one => APP_OF[one.kind] === now.app) : list
      const appName = APPS.find(([id]) => id === now.app)?.[1] ?? ''
      const found = mine.findIndex(step => step.id === now.stepId)
      const index = found === -1 ? mine.length - 1 : found
      const step = mine[index]
      const isLive = found === -1
      const page = layoutOf(e.props.bodyColumns, e.props.scroll?.bodyRows ?? 44, now.app === 'terminal')
      const onScreen = isTalk ? 'chat' : step ? APP_OF[step.kind] : now.app
      const go = (to: number) => show({ stepId: mine[to]?.id ?? '' })

      return (
        <Box flexDirection="column" gap={1}>
          {/* Above the drawings: below them, each key pressed scrolled the box
              back into view and the whole panel jumped. */}
          <Input
            key="say"
            placeholder="Write to Claude from here"
            submitLabel="send"
            rows={1}
            onSubmit={async text => {
              if (text.trim() === '') return
              // This mod's own hook does not hear its own message.
              await noteAsked($, text)
              // Not awaited: sent while Claude works, it waits its turn, and the
              // box must answer at once.
              void $.prompt.submit({ text, asUser: true }).catch(() =>
                $.ui.toast('Your message was not sent. Please send it again.'),
              )
            }}
          />
          {Svg ? (
            // Boxes sized in the panel's own cells: the page fills one screen,
            // and keeps its height while a drawing loads.
            <Box flexDirection={page.isRow ? 'row' : 'column'} gap={1}>
              <Box key="desk" width={page.office.columns} height={page.office.rows}>
                <Svg
                  source={drawn(drawOffice(list, team, page.office.area, talk.phase, said))}
                  alt={`Claude at a desk with ${team.length} helpers`}
                />
              </Box>
              <Box
                key="screen"
                flexDirection="column"
                width={page.computer.columns}
                height={page.computer.rows + DOCK_ROWS + (now.app === 'terminal' ? PROMPT_ROWS : 0)}
              >
              {now.app === 'terminal' && (
                <Box height={PROMPT_ROWS}>
                  <Input
                    key="run"
                    placeholder="$ Type a command to run on Claude's machine"
                    submitLabel="run"
                    rows={1}
                    onSubmit={text => runYours($, text)}
                  />
                </Box>
              )}
              <Box height={page.computer.rows}>
                <Svg
                  source={drawn(
                    isTalk
                      ? drawChat(talk, page.computer.area, project)
                      : drawComputer(
                          step,
                          page.computer.area,
                          !step || step.agentId === ''
                            ? ''
                            : (team.find(one => one.id === step.agentId)?.name ?? 'agent'),
                          project,
                          isPinned ? `Nothing in ${appName} for this task yet` : undefined,
                        ),
                  )}
                  alt={isTalk ? `Chat: ${talk.reply || talk.asked}` : step ? `${step.title}: ${step.status}` : 'Waiting for the next step'}
                />
              </Box>
              <Box height={DOCK_ROWS} justifyContent="center" alignItems="center">
                {APPS.map(([id, label]) => (
                  <Button
                    key={`app-${id}`}
                    label={label}
                    plain
                    onPress={() => show({ app: id, stepId: '' })}
                  >
                    <Svg
                      source={drawIcon(
                        id,
                        page.computer.columns,
                        id === onScreen,
                        id === 'chat' ? 0 : list.filter(one => APP_OF[one.kind] === id).length,
                      )}
                      alt={label}
                    />
                  </Button>
                ))}
              </Box>
              </Box>
            </Box>
          ) : (
            <Box flexDirection="column" gap={1}>
              {team.map(one => (
                <Text>
                  Helper {one.name}: {one.task} ({one.status})
                </Text>
              ))}
              <Box flexDirection="column" borderStyle="round" paddingX={1}>
                <Text weight="semibold">{isTalk ? 'Chat with you' : (step?.title ?? 'Waiting for the next step')}</Text>
                <Text>{isTalk ? `You: ${talk.asked.slice(0, 1_500)}` : (step?.input.slice(0, 1_500) ?? '')}</Text>
                <Text dimColor>{isTalk ? `Claude: ${talk.reply.slice(-1_500)}` : (step?.output.slice(0, 1_500) ?? '')}</Text>
              </Box>
            </Box>
          )}
          <Box justifyContent="space-between" alignItems="center" gap={1}>
            <Text tabular>
              {isTalk
                ? `Live: ${talk.phase === 'idle' ? 'your turn' : talk.phase === 'preparing' ? 'preparing a step' : talk.phase}`
                : isPinned
                  ? `${appName}: ${mine.length === 0 ? 'no steps yet' : `step ${index + 1} of ${mine.length}`}`
                  : `${isLive ? 'Live' : 'Replay'}: step ${index + 1} of ${mine.length}`}
            </Text>
            <Box gap={1}>
              {(isTalk ? now.app === '' && mine.length > 0 : index > 0) && (
                <Button
                  key="back"
                  label="Back"
                  onPress={() => go(isTalk ? index : index - 1)}
                />
              )}
              {!isLive && index < mine.length - 1 && (
                <Button key="next" label="Next" onPress={() => go(index + 1)} />
              )}
              {(!isLive || now.app !== '') && (
                <Button
                  key="follow"
                  label="Go live"
                  variant="primary"
                  onPress={() => show({ stepId: '', app: '' })}
                />
              )}
            </Box>
          </Box>
        </Box>
      )
    }

    const live = async () => {
      const team = await read($, helpers)
      const running = list.filter(step => step.status === 'running')
      const failed = list.filter(step => step.status === 'failed').length
      const shown = list
        .filter(step => now.filter === 'all' || step.kind === now.filter)
        .reverse()

      return (
        <Box flexDirection="column" gap={1}>
          {said.length > 0 && messages(said, team)}
          {running.length === 0 ? (
            <Text dimColor>No step running right now.</Text>
          ) : (
            running.map(step => (
              <Progress label={`${step.icon} ${step.title}`} valueText="running" />
            ))
          )}
          <Text>
            <Text weight="semibold">{list.length} steps</Text>
            <Text color={failed > 0 ? 'error' : 'success'}> {failed} failed</Text>
          </Text>
          <Box flexDirection="column">
            {KINDS.map(([kind, label, color]) => {
              const count = list.filter(step => step.kind === kind).length
              const share = list.length ? count / list.length : 0

              return (
                <Box gap={1} alignItems="center">
                  <Box width={10}>
                    <Text size="caption">{label}</Text>
                  </Box>
                  <Box flexGrow={1} height={e.surface === 'terminal' ? 1 : 0.3} backgroundColor={e.surface === 'terminal' ? 'userMessageBackground' : 'promptBorder'}>
                    <Box
                      width={`${Math.round(share * 100)}%`}
                      height={e.surface === 'terminal' ? 1 : 0.3}
                      backgroundColor={color}
                    />
                  </Box>
                  <Text size="caption" tabular>
                    {count}
                  </Text>
                </Box>
              )
            })}
          </Box>
          <Box gap={1} flexWrap="wrap">
            {([['all', 'All'], ...KINDS] as const).map(([kind, label]) => (
              <Button
                key={`filter-${kind}`}
                label={label}
                variant={now.filter === kind ? 'primary' : 'secondary'}
                onPress={() => show({ filter: kind })}
              />
            ))}
            <Button
              key="brief"
              label={now.isBrief ? 'Show details' : 'Hide details'}
              onPress={() => show({ isBrief: !now.isBrief })}
            />
          </Box>
          {shown.length === 0 && <Text dimColor>Nothing here yet.</Text>}
          {shown.map(step => {
            const [color, word] = STATUS[step.status]
            const isOpen = open.includes(step.id)
            const lines = step.output.split('\n')
            const isLong =
              lines.length > PREVIEW_LINES || step.output.length > PREVIEW_CHARS
            const output =
              isOpen || !isLong
                ? step.output
                : `${lines.slice(0, PREVIEW_LINES).join('\n').slice(0, PREVIEW_CHARS)}\n...`

            return (
              <Box
                flexDirection="column"
                gap={1}
                borderStyle="round"
                borderColor={color}
                paddingX={1}
              >
                <Box justifyContent="space-between" gap={1}>
                  <Text weight="semibold">
                    {step.icon} {step.title}
                  </Text>
                  <Text color={color}>{word}</Text>
                </Box>
                <Text dimColor size="caption">
                  {[
                    step.tool,
                    `${step.at} UTC`,
                    took(step.ms),
                    step.agentId !== '' ? 'by a helper agent' : step.isYours ? 'by you' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                {!now.isBrief && step.actions.length > 0 && (
                  <Box flexDirection="column">
                    <Text size="caption" weight="semibold">
                      Browser actions in this script
                    </Text>
                    {step.actions.map((action, i) => (
                      <Text>
                        {i + 1}. {action}
                      </Text>
                    ))}
                  </Box>
                )}
                {!now.isBrief && step.input !== '' && (
                  <Code
                    source={step.input}
                    {...(step.format === 'diff'
                      ? { format: 'diff' as const }
                      : step.format === 'bash'
                        ? { language: 'bash' }
                        : {})}
                  />
                )}
                {!now.isBrief && output !== '' && (
                  <Box flexDirection="column">
                    <Text size="caption" weight="semibold">
                      Result
                    </Text>
                    <Text mono dimColor>
                      {output}
                    </Text>
                  </Box>
                )}
                {!now.isBrief && isLong && (
                  <Button
                    key={`step-${step.id}`}
                    label={isOpen ? 'Show less' : 'Show all'}
                    onPress={() => toggle(step.id)}
                  />
                )}
              </Box>
            )
          })}
        </Box>
      )
    }

    const screen = async () => {
      const { pictures } = await read($, temp)
      const latest = pictures[0]
      const png = latest
        ? await $.fs
            .read(latest.path, { as: 'bytes' })
            .then(file => file.base64)
            .catch(() => undefined)
        : undefined
      const columns = Math.max(10, Math.min(120, e.props.bodyColumns - 2))

      return (
        <Box flexDirection="column" gap={1}>
          <Text weight="semibold">Latest screenshot</Text>
          {!latest && (
            <Text dimColor>
              None yet. When Claude opens a page in its browser and takes a
              screenshot, it shows here.
            </Text>
          )}
          {latest && (
            <Text dimColor size="caption">
              {latest.time} UTC · {clean(latest.path)}
            </Text>
          )}
          {latest && png === undefined && (
            <Text color="error">This picture could not be read.</Text>
          )}
          {png !== undefined && (
            <Image
              source={{ png }}
              columns={columns}
              rows={Math.max(4, Math.round(columns / 3))}
              alt="Claude's latest screenshot"
            />
          )}
          {pictures.length > 1 && <Text weight="semibold">Earlier</Text>}
          {pictures.slice(1).map(one => (
            <Text mono dimColor>
              {one.time} {clean(one.path)}
            </Text>
          ))}
        </Box>
      )
    }

    const access = async () => {
      const { value: mode = 'unknown' } = await $.state.get({
        plugin: 'engine',
        key: 'mode',
      } as const)
      const { value: rules } = await $.state.get({
        plugin: 'engine',
        key: 'rules',
      } as const)
      const { value: servers } = await $.state.get({
        plugin: 'engine',
        key: 'servers',
      } as const)
      const tools = await $.tool.list().catch(() => [])
      const groups = new Map<string, number>()
      for (const tool of tools.filter(one => one.mcp)) {
        const server = tool.name.split('__')[1] ?? tool.name
        groups.set(server, (groups.get(server) ?? 0) + 1)
      }

      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="column" borderStyle="round" paddingX={1}>
            <Text weight="semibold">Permission mode: {mode}</Text>
            <Text>{MODES[mode] ?? 'No description for this mode.'}</Text>
          </Box>
          {rules === undefined && (
            <Text dimColor>The permission rules cannot be read here.</Text>
          )}
          {rules !== undefined &&
            RULES.map(([behavior, label, color]) => {
              const some = rules.rules.filter(one => one.behavior === behavior)

              return (
                <Box flexDirection="column">
                  <Text weight="semibold" color={color}>
                    {label} ({some.length})
                  </Text>
                  {some.length === 0 && <Text dimColor>No rules</Text>}
                  {some.slice(0, 60).map(one => (
                    <Text mono>
                      {clean(one.rule).slice(0, 200)}
                      <Text dimColor> from {one.source}</Text>
                    </Text>
                  ))}
                  {some.length > 60 && (
                    <Text dimColor>and {some.length - 60} more</Text>
                  )}
                </Box>
              )
            })}
          {rules !== undefined && rules.directories.length > 0 && (
            <Box flexDirection="column">
              <Text weight="semibold">Extra folders</Text>
              {rules.directories.slice(0, 30).map(one => (
                <Text mono>{clean(one.path).slice(0, 300)}</Text>
              ))}
            </Box>
          )}
          <Box flexDirection="column">
            <Text weight="semibold">
              Built-in tools ({tools.filter(one => !one.mcp).length})
            </Text>
            <Text>
              {tools
                .filter(one => !one.mcp)
                .map(one => one.name)
                .join(', ')}
            </Text>
          </Box>
          {groups.size > 0 && (
            <Box flexDirection="column">
              <Text weight="semibold">Tools from connected services</Text>
              {[...groups].map(([server, count]) => (
                <Box justifyContent="space-between">
                  <Text>{clean(server)}</Text>
                  <Text dimColor>{count} tools</Text>
                </Box>
              ))}
            </Box>
          )}
          {servers !== undefined && servers.length > 0 && (
            <Box flexDirection="column">
              <Text weight="semibold">Connections</Text>
              {servers.slice(0, 80).map(one => (
                <Box justifyContent="space-between">
                  <Text>{clean(one.name)}</Text>
                  <Text
                    color={
                      one.state === 'connected'
                        ? 'success'
                        : one.state === 'failed'
                          ? 'error'
                          : 'warning'
                    }
                  >
                    {one.state}
                  </Text>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )
    }

    const files = async () => {
      const { total, files, error } = await read($, temp)
      const project = await read($, explorer)
      const active = list.findLast(step => step.path !== '')?.path ?? ''
      const here = active.startsWith(`${project.root}/`)
        ? active.slice(project.root.length + 1)
        : ''

      return (
        <Box flexDirection="column" gap={1}>
          <Text weight="semibold">Project: {project.total} files</Text>
          <Text dimColor>
            Version: {project.branch || 'no branch'} at {project.commit || 'no commit yet'}
          </Text>
          <Box flexDirection="column">
            {rowsOf(project.files, here, open.map(id => id.replace(/^folder:/, '')))
              .slice(0, 150)
              .map(row => (
                <Box justifyContent="space-between" paddingLeft={row.depth * 2}>
                  {row.isFolder ? (
                    <Button
                      key={`folder-${row.path}`}
                      plain
                      label={`${row.isOpen ? '📂' : '📁'} ${row.name}`}
                      onPress={() => toggle(`folder:${row.path}`)}
                    />
                  ) : (
                    <Text weight={row.path === here ? 'bold' : 'regular'}>
                      📄 {row.name}
                      {row.path === here ? ' (last opened)' : ''}
                    </Text>
                  )}
                  {row.change !== '' && (
                    <Text
                      color={
                        row.change === 'new'
                          ? 'success'
                          : row.change === 'deleted'
                            ? 'error'
                            : 'warning'
                      }
                    >
                      {row.change}
                    </Text>
                  )}
                </Box>
              ))}
          </Box>
          <Text weight="semibold">
            /tmp: {total} files, newest first (UTC)
          </Text>
          {error !== '' && <Text color="error">{error}</Text>}
          <Box flexDirection="column">
            {files.map(file => (
              <Text mono>{file}</Text>
            ))}
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Box gap={1} flexWrap="wrap">
          <Button
            key="size"
            label={isFull ? 'Back to side panel' : 'Open full window'}
            variant="primary"
            onPress={() =>
              $.ui.open({
                id: PANE,
                title: TITLE,
                ...(isFull ? {} : { placement: 'full' as const }),
              })
            }
          />
          <Button
            key="still"
            label={now.isStill ? 'Allow motion' : 'Stop motion'}
            onPress={() => show({ isStill: !now.isStill })}
          />
          {TABS.map(([tab, label]) => (
            <Button
              key={`tab-${tab}`}
              label={now.tab === tab ? `● ${label}` : label}
              variant="secondary"
              onPress={() => show({ tab })}
            />
          ))}
        </Box>
        {now.tab === 'computer'
          ? await computer()
          : now.tab === 'live'
          ? await live()
          : now.tab === 'screen'
            ? await screen()
            : now.tab === 'access'
              ? await access()
              : await files()}
      </Box>
    )
  })
}
