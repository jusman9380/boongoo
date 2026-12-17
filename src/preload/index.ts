import { contextBridge, ipcRenderer } from 'electron'
import type { Employee, FurnitureKind, GameState, ProviderId, ProviderStatus, Role, Settings, StreamEvent } from '@shared/types'

const api = {
  getState: (): Promise<GameState> => ipcRenderer.invoke('state:get'),
  onState(fn: (s: GameState) => void): () => void {
    const h = (_: unknown, s: GameState): void => fn(s)
    ipcRenderer.on('state:changed', h)
    return () => ipcRenderer.removeListener('state:changed', h)
  },
  onStream(fn: (ev: StreamEvent) => void): () => void {
    const h = (_: unknown, ev: StreamEvent): void => fn(ev)
    ipcRenderer.on('stream', h)
    return () => ipcRenderer.removeListener('stream', h)
  },
  renameCompany: (name: string): Promise<void> => ipcRenderer.invoke('company:rename', name),
  updateSettings: (patch: Partial<Settings>): Promise<void> => ipcRenderer.invoke('settings:update', patch),
  buyFurniture: (kind: FurnitureKind, x: number, y: number): Promise<void> => ipcRenderer.invoke('furniture:buy', kind, x, y),
  moveFurniture: (id: string, x: number, y: number): Promise<void> => ipcRenderer.invoke('furniture:move', id, x, y),
  sellFurniture: (id: string): Promise<void> => ipcRenderer.invoke('furniture:sell', id),
  hire: (input: { name: string; provider: ProviderId; model: string; role: Role }): Promise<void> => ipcRenderer.invoke('employee:hire', input),
  updateEmployee: (id: string, patch: Partial<Pick<Employee, 'name' | 'model' | 'role'>>): Promise<void> => ipcRenderer.invoke('employee:update', id, patch),
  fire: (id: string): Promise<void> => ipcRenderer.invoke('employee:fire', id),
  assignDesk: (id: string, deskId: string | null): Promise<void> => ipcRenderer.invoke('employee:assignDesk', id, deskId),
  setKey: (id: ProviderId, key: string): Promise<void> => ipcRenderer.invoke('provider:setKey', id, key),
  providerStatus: (): Promise<ProviderStatus[]> => ipcRenderer.invoke('provider:status'),
  testProvider: (id: ProviderId, model: string): Promise<string> => ipcRenderer.invoke('provider:test', id, model),
  startProject: (title: string, brief: string, pmId: string): Promise<string> => ipcRenderer.invoke('project:start', title, brief, pmId),
  stopProject: (id: string): Promise<void> => ipcRenderer.invoke('project:stop', id),
  deleteProject: (id: string): Promise<void> => ipcRenderer.invoke('project:delete', id),
  projectFiles: (id: string): Promise<string[]> => ipcRenderer.invoke('project:files', id),
  readProjectFile: (id: string, path: string): Promise<string> => ipcRenderer.invoke('project:readFile', id, path),
  openProjectFolder: (id: string): Promise<string> => ipcRenderer.invoke('project:openFolder', id)
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
