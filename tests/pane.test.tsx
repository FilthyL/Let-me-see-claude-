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

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

test('every tab draws on every surface', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  on('command.register', () => ({ value: { command: 'watch' } }))
  const opened: unknown[] = []
  on('ui.open', (_, e) => {
    opened.push(e.placement)

    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('fs.read', () => ({ value: { base64: PNG } }) as never)
  on('agent.list', () => ({
    value: [
      { id: 'h1', description: 'Read the docs', type: 'Explore', taskStatus: 'running', startTime: 1 },
    ],
  }) as never)
  on('tool.list', () => ({
    value: [
      { name: 'Bash', description: 'Runs', mcp: false },
      { name: 'mcp__Calendar__list', description: 'Lists', mcp: true },
    ],
  }))
  on('state.get', { plugin: 'engine' }, ($, e, next) => {
    const values: Record<string, unknown> = {
      mode: 'auto',
      rules: {
        rules: [{ behavior: 'deny', rule: 'Bash(rm:*)', source: 'user' }],
        directories: [],
      },
      servers: [{ name: 'Calendar', scope: 'user', state: 'connected' }],
    }

    return { value: { value: values[e.key], version: 1 } } as never
  })
  on('process.run', (_, e) => ({
    value: {
      exitCode: 0,
      stdout: e.argv[0] === 'sh' ? '/x\u0001main\u0001abc123 First\u0001 M src/deep/app.ts\n?? new.md\u0001README.md\nsrc/deep/app.ts\nlib/a.ts\n' : '1.0\t10:00\t5\t/tmp/old.txt\n2.0\t10:01\t7000\t/tmp/shot.png\n',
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
  await $.tool.call({
    tool: 'Bash',
    command:
      "node -e \"require('playwright'); await page.goto('https://a.test'); await page.getByRole('button').click(); await page.click('#go')\"",
    description: 'Try the page',
  })
  await $.tool.call({ tool: 'Bash', command: 'bad' })
  await $.tool.call({
    tool: 'Edit',
    file_path: '/x/app.ts',
    old_string: 'one',
    new_string: 'two',
  })

  await clock.advance(1_001)
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = async (...texts: RegExp[]) => {
      for (const text of texts)
        if (!(await ui.find({ type: 'Text', text })))
          throw new Error(`${surface}: no ${text}`)
    }

    await ui.press({ key: 'size' })
    expect(opened.at(-1)).toBe('full')
    await has(/Live: step 3 of 3/)
    if (surface === 'terminal') await has(/Helper Explore: Read the docs \(running\)/)
    else expect(await ui.find({ type: 'Svg' })).toBeDefined()
    await ui.press({ key: 'back' })
    await has(/Replay: step 2 of 3/)
    await ui.press({ key: 'follow' })
    await has(/Live: step 3 of 3/)
    await ui.press({ key: 'tab-live' })
    await has(/3 steps/, /1 failed/, /Try the page/, /not allowed/, /Edit app\.ts/)
    await has(/Open page: 'https:\/\/a\.test'/, /Click: 'button'/, /Click: '#go'/)
    expect(await ui.find({ type: 'Text', text: /line29/ })).toBeUndefined()
    const more = await ui.find({ type: 'Button', text: /Show all/ })
    await ui.press({ key: more!.key! })
    await has(/line29/)
    await ui.press({ key: more!.key! })

    await ui.press({ key: 'brief' })
    expect(await ui.find({ type: 'Text', text: /line0/ })).toBeUndefined()
    await ui.press({ key: 'brief' })
    await ui.press({ key: 'filter-file' })
    expect(await ui.find({ type: 'Text', text: /Try the page/ })).toBeUndefined()
    await ui.press({ key: 'filter-all' })

    await ui.press({ key: 'tab-screen' })
    await has(/shot\.png/)
    expect(await ui.find({ type: 'Image' })).toBeDefined()
    await ui.press({ key: 'tab-access' })
    await has(/mode: auto/, /safety check/, /Bash\(rm:\*\)/, /Calendar/, /connected/)
    await ui.press({ key: 'tab-files' })
    await has(/2 files/, /7 KB/, /main at abc123 First/, /app\.ts/, /changed/, /new\.md/)
    expect(await ui.find({ type: 'Text', text: /a\.ts/ })).toBeUndefined()
    await ui.press({ key: 'folder-lib' })
    await has(/a\.ts/)
    await ui.press({ key: 'folder-lib' })
    await ui.press({ key: 'tab-computer' })
    await ui.unmount()
  }
})

test('thinking and writing show while there are no steps', async ($, on) => {
  const clock = mock.clock(on)
  on('tool.call', () => ({ result: {}, text: 'old result' }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('agent.report', (_, e) => ({ text: e.text }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'Hello from ' } as never
    yield { kind: 'text', index: 0, text: 'Claude' } as never

    return { turnId: e.turnId, index: 0, answer: 'Hello from Claude', toolUses: [] } as never
  })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const has = async (text: RegExp) => {
    await clock.advance(1_001)
    if (!(await ui.find({ type: 'Text', text }))) throw new Error(`no ${text}`)
  }

  await $.prompt.submit({ text: 'hi there' } as never)
  await $.turn.start({ text: 'hi there', turnId: 't1' })
  await has(/Live: thinking/)
  const seen: string[] = []
  for await (const chunk of $.turn.step({ turnId: 't1', index: 0, model: 'm', messageCount: 1 }))
    if (chunk.kind === 'text') seen.push(chunk.text)
  expect(seen.join('')).toBe('Hello from Claude')
  await has(/Live: writing/)
  const svgs = await ui.findAll({ type: 'Svg' })
  expect(JSON.stringify(svgs)).toContain('Hello from Claude')
  expect(JSON.stringify(svgs)).toContain('hi there')
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: 'Hello from Claude', durationMs: 1, isAborted: false })
  await has(/Live: your turn/)

  // The next message lets go of everything that came before it.
  await $.tool.call({ tool: 'Bash', command: 'old command' })
  await has(/Live: step 1 of 1/)
  await ui.input({ key: 'say', text: 'typed in the panel' })
  await clock.advance(1_001)
  const after = JSON.stringify(await ui.findAll({ type: 'Svg' }))
  expect(after).toContain('typed in the panel')
  expect(after).not.toContain('hi there')
  expect(after).not.toContain('old command')
  await ui.press({ key: 'tab-live' })
  await has(/0 steps/)
  await ui.unmount()
})

test('fast steps change the panel once a second, and motion can stop', async ($, on) => {
  const clock = mock.clock(on)
  on('tool.call', () => ({ result: {}, text: 'ok' }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const draw = async () => JSON.stringify(await ui.findAll({ type: 'Svg' }))

  await $.tool.call({ tool: 'Bash', command: 'first' })
  await clock.advance(1_001)
  const before = await draw()
  for (let i = 0; i < 10; i++) await $.tool.call({ tool: 'Bash', command: `quick ${i}` })
  await clock.settle()
  expect(await draw()).toBe(before)
  await clock.advance(1_001)
  expect(await draw()).toContain('quick 9')

  expect(await draw()).toContain('<animate')
  await ui.press({ key: 'still' })
  expect(await draw()).not.toContain('<animate')
  await ui.unmount()
})

test('typing cannot move the panel: the box is first and drawings keep their size', async ($, on) => {
  const clock = mock.clock(on)
  on('tool.call', () => ({ result: {}, text: 'ok' }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(1_001)

  const kinds = (await ui.findAll({}))
    .map(one => one.type)
    .filter(type => type === 'Input' || type === 'Svg')
    .slice(0, 3)
  expect(kinds).toEqual(['Input', 'Svg', 'Svg'])
  for (const key of ['desk', 'screen']) {
    const box = (await ui.find({ key }))?.props as { height: number }
    expect(box.height > 5).toBe(true)
  }
  await ui.unmount()
})

test('the box answers at once while Claude is still working', async ($, on) => {
  mock.clock(on)
  const sent: string[] = []
  on('prompt.submit', (_, e) => {
    sent.push(e.text)

    return new Promise<never>(() => {})
  })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.input({ key: 'say', text: 'sent mid-task' })
  expect(sent).toEqual(['sent mid-task'])
  await ui.unmount()
})

test('the computer tab fits one screen of the panel', async ($, on) => {
  const clock = mock.clock(on)
  on('tool.call', () => ({ result: {}, text: 'ok' }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(1_001)
  // The app's side panel and full window as measured, and a narrow panel.
  for (const [bodyColumns, bodyRows, isRow] of [
    [92, 44, true],
    [185, 46, true],
    [60, 48, false],
  ] as const) {
    const ui = await $.ui.mount({
      ...PANE,
      surface: 'desktop',
      props: { ...PANE.props, bodyColumns, scroll: { offset: 0, bodyRows } },
    })
    const sizeOf = async (key: string) =>
      (await ui.find({ key }))?.props as { width: number; height: number }
    const desk = await sizeOf('desk')
    const screen = await sizeOf('screen')
    const rows = isRow ? desk.height : desk.height + screen.height + 1
    const columns = isRow ? desk.width + screen.width + 1 : desk.width
    // All the room there is, less ten rows for buttons and the message box.
    expect(rows).toBe(bodyRows - 10)
    expect(columns).toBe(bodyColumns - 1)
    await ui.unmount()
  }
})

test('the dock icons open their app, and Go live follows again', async ($, on) => {
  const clock = mock.clock(on)
  on('tool.call', () => ({ result: {}, text: 'ok' }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.tool.call({ tool: 'Bash', command: 'first command' })
  await $.tool.call({ tool: 'Bash', command: 'second command' })
  await $.tool.call({ tool: 'Write', file_path: '/a.ts', content: 'the file' })
  await clock.advance(1_001)
  const screen = async () => JSON.stringify((await ui.findAll({ type: 'Svg' }))[1]?.props)
  expect(await screen()).toContain('the file')

  await ui.press({ key: 'app-terminal' })
  expect(await screen()).toContain('second command')
  expect(await ui.find({ text: /Terminal: step 2 of 2/ })).toBeDefined()
  await ui.press({ key: 'back' })
  expect(await screen()).toContain('first command')
  await ui.press({ key: 'app-browser' })
  expect(await screen()).toContain('Nothing in Browser for this task yet')
  await ui.press({ key: 'app-chat' })
  expect(await screen()).toContain('Chat with you')
  await ui.press({ key: 'follow' })
  expect(await screen()).toContain('the file')
  await ui.unmount()
})

test('a command typed in the Terminal runs once, unless the rules deny it', async ($, on) => {
  const clock = mock.clock(on)
  const ran: string[] = []
  on('tool.call', (_, e) => {
    if (e.tool === 'Bash') ran.push(e.command)

    return { result: {}, text: 'three files' }
  })
  on('tool.check', (_, e) => ({
    decision: /rm |curl/.exec(JSON.stringify(e.input))
      ? JSON.stringify(e.input).includes('rm ')
        ? 'deny'
        : 'ask'
      : 'allow',
  }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  const ui = await $.ui.mount({
    ...PANE,
    surface: 'desktop',
    props: { ...PANE.props, bodyColumns: 92, scroll: { offset: 0, bodyRows: 44 } },
  })
  expect(await ui.find({ key: 'run' })).toBeUndefined()
  await ui.press({ key: 'app-terminal' })
  const screen = async () => {
    await clock.advance(1_001)

    return JSON.stringify((await ui.findAll({ type: 'Svg' }))[1]?.props)
  }

  await ui.input({ key: 'run', text: 'ls -la' })
  const shown = await screen()
  expect(shown).toContain('ls -la')
  expect(shown).toContain('three files')
  expect(ran).toEqual(['ls -la'])
  expect(await ui.find({ text: /Terminal: step 1 of 1/ })).toBeDefined()

  await ui.input({ key: 'run', text: 'rm -rf x' })
  expect(await screen()).toContain('Not run')
  // Nobody is there to answer an ask, so it does not run either.
  await ui.input({ key: 'run', text: 'curl x' })
  expect(await screen()).toContain('Not run')
  await ui.input({ key: 'run', text: '   ' })
  expect(ran).toEqual(['ls -la'])
  await ui.unmount()
})
