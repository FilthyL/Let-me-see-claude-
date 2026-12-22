import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Step, Temp } from '../types'

const PANE = 'let-me-see'
const TITLE = 'What Claude is doing'
const MAX_STEPS = 100
// A drawing may hold 100,000 characters in all; the rest is headroom.
const MAX_TOTAL = 75_000
const MAX_INPUT = 3_000
const MAX_OUTPUT = 6_000
const MAX_FILES = 40
const PREVIEW_LINES = 8

const steps = atom({ plugin: 'let-me-see', key: 'steps' } as const, [], {
  shape: 'steps-1',
})
const temp = atom(
  { plugin: 'let-me-see', key: 'temp' } as const,
  { total: 0, files: [], error: '' },
  { shape: 'temp-1' },
)
const expanded = atom(
  { plugin: 'let-me-see', key: 'expanded' } as const,
  [],
  { shape: 'expanded-1' },
)

/** Drops terminal colours and control characters, which a drawing refuses. */
const clean = (text: string) =>
  text
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '')

const cut = (text: string, max: number) =>
  text.length <= max
    ? text
    : `${text.slice(0, max)}\n... ${text.length - max} more characters not shown`

const describe = (e: object) => {
  const { tool, tool_use_id, agentId, requestMeta, ...args } = e as Record<
    string,
    unknown
  >
  if (tool === 'Bash' && typeof args.command === 'string') return args.command

  return Object.entries(args)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join('\n')
}

/** Keeps the newest steps that fit. */
const trim = (list: Step[]) => {
  let size = 0
  let from = list.length
  while (from > 0 && list.length - from < MAX_STEPS) {
    const one = list[from - 1]!
    size += one.input.length + one.output.length + 100
    if (size > MAX_TOTAL) break
    from--
  }

  return list.slice(from)
}

const finish = ($: EngineInterface, id: string, change: Partial<Step>) =>
  update($, steps, list =>
    trim(list.map(one => (one.id === id ? { ...one, ...change } : one))),
  )

const refreshTemp = async ($: EngineInterface) => {
  let now: Temp
  try {
    const ran = await $.process.run(
      ['find', '/tmp/', '-type', 'f', '-printf', '%T@\t%TH:%TM\t%s\t%p\n'],
      { timeoutMs: 10_000 },
    )
    const lines = ran.stdout.split('\n').filter(Boolean).sort().reverse()
    now = {
      total: lines.length,
      files: lines.slice(0, MAX_FILES).map(line => {
        const [, time, size, ...path] = line.split('\t')
        return clean(`${time}  ${size} B  ${path.join(' ')}`).slice(0, 300)
      }),
      error: lines.length === 0 ? clean(ran.stderr).slice(0, 300) : '',
    }
  } catch (error) {
    now = { total: 0, files: [], error: clean(String(error)).slice(0, 300) }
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
    void $.ui.open({ id: PANE, title: TITLE })
    void refreshTemp($)
    $.clock.every(5_000, () => refreshTemp($))

    return next(e)
  })

  on('command.run', { command: 'watch' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'Panel opened.' }
  })

  on('tool.call', async ($, e, next) => {
    const id = e.tool_use_id
    // Watching must never stop the work: a failed note is let go.
    try {
      const at = new Date(await $.clock.now()).toISOString().slice(11, 19)
      const step: Step = {
        id,
        tool: e.tool,
        at,
        isSubagent: e.agentId !== undefined,
        status: 'running',
        input: cut(clean(describe(e)), MAX_INPUT),
        output: '',
      }
      await update($, steps, list => trim([...list, step]))
    } catch {}

    let ran
    try {
      ran = await next(e)
    } catch (error) {
      await finish($, id, {
        status: 'failed',
        output: cut(clean(String(error)), MAX_OUTPUT),
      }).catch(() => {})
      throw error
    }

    const isFailed = ran.deny !== undefined || ran.isError === true
    await finish($, id, {
      status: isFailed ? 'failed' : 'done',
      output: cut(clean(ran.deny ?? ran.text ?? '').trim(), MAX_OUTPUT),
    }).catch(() => {})

    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, steps)
    const files = await read($, temp)
    const open = await read($, expanded)
    const toggle = (id: string) =>
      update($, expanded, ids =>
        ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id].slice(-100),
      )
    const isFilesOpen = open.includes('files')
    const shown = isFilesOpen ? files.files : files.files.slice(0, 5)

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          <Box justifyContent="space-between">
            <Text weight="semibold">Temp folder: {files.total} files</Text>
            {files.files.length > 5 && (
              <Button
                key="files"
                label={isFilesOpen ? 'Show less' : 'Show more'}
                onPress={() => toggle('files')}
              />
            )}
          </Box>
          {files.error !== '' && <Text color="error">{files.error}</Text>}
          {shown.map(file => (
            <Text mono dimColor>
              {file}
            </Text>
          ))}
        </Box>
        <Text weight="semibold">Steps, newest first (times in UTC)</Text>
        {list.length === 0 && <Text dimColor>Nothing yet. Give Claude a task.</Text>}
        {[...list].reverse().map(step => {
          const isOpen = open.includes(step.id)
          const isLong =
            step.output.split('\n').length > PREVIEW_LINES ||
            step.output.length > 600
          const color =
            step.status === 'failed'
              ? 'error'
              : step.status === 'done'
                ? 'success'
                : 'warning'

          return (
            <Box flexDirection="column" borderStyle="round" paddingX={1}>
              <Box justifyContent="space-between">
                <Text>
                  <Text color={color}>{step.status}</Text>
                  <Text weight="semibold"> {step.tool}</Text>
                  <Text dimColor>
                    {` ${step.at}${step.isSubagent ? ' (helper agent)' : ''}`}
                  </Text>
                </Text>
                {isLong && (
                  <Button
                    key={`step-${step.id}`}
                    label={isOpen ? 'Show less' : 'Show all'}
                    onPress={() => toggle(step.id)}
                  />
                )}
              </Box>
              {step.input !== '' && <Text mono>{step.input}</Text>}
              {step.output !== '' && (
                <Text mono dimColor>
                  {isOpen || !isLong
                    ? step.output
                    : `${step.output.split('\n').slice(0, PREVIEW_LINES).join('\n').slice(0, 600)}\n...`}
                </Text>
              )}
            </Box>
          )
        })}
      </Box>
    )
  })
}
