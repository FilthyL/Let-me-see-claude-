export type Step = {
  id: string
  tool: string
  /** Clock time the step started, HH:MM:SS UTC. */
  at: string
  isSubagent: boolean
  status: 'running' | 'done' | 'failed' | 'stopped'
  input: string
  output: string
}

export type Temp = { total: number; files: string[]; error: string }

declare module 'claude-code' {
  interface PluginState {
    'let-me-see': {
      steps: Shaped<Step[]>
      temp: Shaped<Temp>
      expanded: Shaped<string[]>
    }
  }
}
