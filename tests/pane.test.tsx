import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'let-me-see',
  component: 'Pane',
  requestId: 'let-me-see',
  props: {
    title: 'What Claude is doing',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

test('shows commands, output, failures and temp files', async ($, on) => {
  mock.clock(on, { now: 0 })
  on('command.register', () => ({ value: { command: 'watch' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', () => ({
    value: {
      exitCode: 0,
      stdout: '1.0\t10:00\t5\t/tmp/old.txt\n2.0\t10:01\t7\t/tmp/new.txt\n',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  const long = Array.from({ length: 30 }, (_, i) => `line${i}`).join('\n')
  on('tool.call', (_, e) =>
    e.tool === 'Bash' && e.command === 'bad'
      ? { deny: 'not allowed' }
      : { result: {}, text: `\u001b[31m${long}\u001b[0m` },
  )

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'ls -la' })
  await $.tool.call({ tool: 'Bash', command: 'bad' })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    for (const text of [/ls -la/, /line0/, /not allowed/, /failed/, /new\.txt/, /2 files/])
      expect(await ui.find({ type: 'Text', text })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /line29/ })).toBeUndefined()
    const more = await ui.find({ type: 'Button', text: /Show all/ })
    await ui.press({ key: more!.key! })
    expect(await ui.find({ type: 'Text', text: /line29/ })).toBeDefined()
    await ui.press({ key: more!.key! })
    await ui.unmount()
  }
})
