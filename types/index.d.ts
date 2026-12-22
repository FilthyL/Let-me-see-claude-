export type Kind = 'command' | 'file' | 'web' | 'agent' | 'other'

export type Step = {
  id: string
  tool: string
  kind: Kind
  icon: string
  /** What the step does, in plain words. */
  title: string
  /** Clock time the step started, HH:MM:SS UTC. */
  at: string
  startedAt: number
  /** How long it took; -1 until it ends. */
  ms: number
  /** The helper agent that took the step; empty for Claude itself. */
  agentId: string
  status: 'running' | 'done' | 'failed' | 'stopped'
  format: 'bash' | 'diff' | 'text'
  input: string
  /** Browser actions (clicks, typing, page loads) written in the step's script. */
  actions: string[]
  output: string
}

export type Helper = {
  id: string
  name: string
  task: string
  status: string
  startTime: number
}

export type Temp = {
  total: number
  files: string[]
  /** Pictures in the temp folder, newest first, each with its time. */
  pictures: { path: string; time: string; stamp: string }[]
  error: string
}

export type View = {
  tab: 'computer' | 'live' | 'screen' | 'access' | 'files'
  filter: 'all' | Kind
  isBrief: boolean
  /** The step the Computer tab stands on; empty follows the newest. */
  stepId: string
}

declare module 'claude-code' {
  interface PluginState {
    'let-me-see': {
      steps: Shaped<Step[]>
      helpers: Shaped<Helper[]>
      temp: Shaped<Temp>
      expanded: Shaped<string[]>
      view: Shaped<View>
    }
  }
}
