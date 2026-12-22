export type Kind = 'command' | 'file' | 'web' | 'agent' | 'other' | 'chat'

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
  /** The person typed it in the panel's Terminal. */
  isYours?: boolean
  status: 'running' | 'done' | 'failed' | 'stopped'
  format: 'bash' | 'diff' | 'text'
  input: string
  /** The file the step reads or changes; empty for none. */
  path: string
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

/** What Claude is doing in the conversation itself, between its steps. */
export type Chat = {
  phase: 'idle' | 'thinking' | 'writing' | 'preparing'
  asked: string
  /** When the person's current message came; the panel shows its task alone. */
  askedAt: number
  reply: string
  /** When the message or the latest words of the reply came. */
  changedAt: number
}

/** One message: `you`, a helper's id, or empty for Claude, to another. */
export type Talk = {
  id: string
  from: string
  to: string
  text: string
  at: number
}

/** The apps on Claude's computer, by their dock icons. */
export type App = 'chat' | 'terminal' | 'editor' | 'browser' | 'helper' | 'tools'

/** What the panel draws: the live values as they stood at the last paint. */
export type Scene = { steps: Step[]; chat: Chat; talks: Talk[] }

export type Explorer = {
  root: string
  branch: string
  commit: string
  total: number
  files: { path: string; change: string }[]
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
  /** Nothing in the drawings moves. */
  isStill: boolean
  /** The step the Computer tab stands on; empty follows the newest. */
  stepId: string
  /** The app whose icon was pressed; empty to follow Claude from app to app. */
  app: App | ''
}

declare module 'claude-code' {
  interface PluginState {
    'let-me-see': {
      steps: Shaped<Step[]>
      helpers: Shaped<Helper[]>
      chat: Shaped<Chat>
      scene: Shaped<Scene>
      talks: Shaped<Talk[]>
      explorer: Shaped<Explorer>
      temp: Shaped<Temp>
      expanded: Shaped<string[]>
      view: Shaped<View>
    }
  }
}
