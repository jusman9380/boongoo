import { create } from 'zustand'
import type { FurnitureKind, GameState } from '@shared/types'

export type Tool = { mode: 'select' } | { mode: 'place'; kind: FurnitureKind }
export type Modal = null | 'hire' | 'settings' | 'project' | { projectId: string }
export type Tab = 'staff' | 'projects' | 'inbox' | 'log'

interface UiState {
  game: GameState | null
  tool: Tool
  selectedEmployeeId: string | null
  selectedFurnitureId: string | null
  modal: Modal
  tab: Tab
  live: Record<string, string> // employeeId -> recent streamed text
  toast: string | null
  readReports: string[]
  set(patch: Partial<UiState>): void
  appendLive(employeeId: string, delta: string): void
  notify(msg: string): void
}

export const useUi = create<UiState>((set) => ({
  game: null,
  tool: { mode: 'select' },
  selectedEmployeeId: null,
  selectedFurnitureId: null,
  modal: null,
  tab: 'staff',
  live: {},
  toast: null,
  readReports: JSON.parse(localStorage.getItem('readReports') ?? '[]') as string[],
  set: (patch) => set(patch),
  appendLive: (employeeId, delta) =>
    set((s) => ({ live: { ...s.live, [employeeId]: ((s.live[employeeId] ?? '') + delta).slice(-4000) } })),
  notify: (msg) => {
    set({ toast: msg })
    setTimeout(() => set((s) => (s.toast === msg ? { toast: null } : {})), 3500)
  }
}))

/** Call an API method and show its error as a toast instead of throwing. */
export async function act<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch (err) {
    const msg = String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
    useUi.getState().notify(msg)
    return undefined
  }
}
