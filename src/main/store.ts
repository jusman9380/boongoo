import { app } from 'electron'
import { promises as fs, readFileSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import type { GameState, LogEntry, LogKind } from '@shared/types'

const MAX_LOGS = 500

function defaultState(): GameState {
  const workspaceDir = join(app.getPath('documents'), 'AI Office Tycoon')
  return {
    company: { name: '나의 AI 컴퍼니', coins: 1000, reputation: 0, totalCostUsd: 0 },
    furniture: [
      { id: randomUUID(), kind: 'desk', x: 4, y: 4 },
      { id: randomUUID(), kind: 'desk', x: 8, y: 4 },
      { id: randomUUID(), kind: 'plant', x: 1, y: 1 },
      { id: randomUUID(), kind: 'coffee', x: 17, y: 1 }
    ],
    employees: [],
    projects: [],
    tasks: [],
    logs: [],
    settings: { projectCostLimitUsd: 2, maxToolTurns: 12, maxRevisions: 1, workspaceDir }
  }
}

class Store {
  state: GameState
  private file: string
  private saveTimer: NodeJS.Timeout | null = null
  private listeners = new Set<(s: GameState) => void>()
  private notifyTimer: NodeJS.Timeout | null = null

  constructor() {
    const dir = app.getPath('userData')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    this.file = join(dir, 'state.json')
    this.state = defaultState()
    if (existsSync(this.file)) {
      try {
        const loaded = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<GameState>
        this.state = { ...this.state, ...loaded, settings: { ...this.state.settings, ...loaded.settings } }
      } catch (err) {
        console.error('state.json could not be read, starting fresh', err)
      }
    }
    // Work that was in progress when the app closed cannot resume.
    for (const p of this.state.projects) {
      if (p.status === 'planning' || p.status === 'running' || p.status === 'reporting') {
        p.status = 'stopped'
        p.error = '앱이 종료되어 중단됨'
      }
    }
    for (const e of this.state.employees) {
      e.activity = 'idle'
      e.targetEmployeeId = null
      e.bubble = ''
    }
  }

  subscribe(fn: (s: GameState) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Mutate state, then persist and broadcast (both debounced). */
  update(fn: (s: GameState) => void): void {
    fn(this.state)
    this.scheduleSave()
    this.scheduleNotify()
  }

  log(kind: LogKind, text: string, employeeId: string | null = null, projectId: string | null = null): void {
    const entry: LogEntry = { id: randomUUID(), time: Date.now(), kind, text, employeeId, projectId }
    this.update((s) => {
      s.logs.push(entry)
      if (s.logs.length > MAX_LOGS) s.logs.splice(0, s.logs.length - MAX_LOGS)
    })
  }

  private scheduleNotify(): void {
    if (this.notifyTimer) return
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null
      for (const fn of this.listeners) fn(this.state)
    }, 50)
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => void this.flush(), 500)
  }

  async flush(): Promise<void> {
    const tmp = this.file + '.tmp'
    await fs.writeFile(tmp, JSON.stringify(this.state, null, 1), 'utf8')
    await fs.rename(tmp, this.file)
  }
}

let instance: Store | null = null
export function store(): Store {
  if (!instance) instance = new Store()
  return instance
}
