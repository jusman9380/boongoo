import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'
import { randomUUID } from 'crypto'
import type { Employee, FurnitureKind, ProviderId, ProviderStatus, Role, Settings } from '@shared/types'
import { FURNITURE, OFFICE_W, OFFICE_H, PROVIDERS } from '@shared/types'
import { store } from './store'
import { setKey, hasKey } from './secrets'
import { providers } from './providers'
import { findCli } from './providers/cli'
import { setStreamSink, startProject, stopProject } from './orchestrator'
import { listFiles, safePath } from './orchestrator/tools'

let win: BrowserWindow | null = null

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'AI Office Tycoon',
    backgroundColor: '#1d1f27',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env['ELECTRON_RENDERER_URL']) void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

function occupied(x: number, y: number, ignoreId?: string): boolean {
  return store().state.furniture.some((f) => f.x === x && f.y === y && f.id !== ignoreId)
}

function inBounds(x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 1 && x < OFFICE_W && y < OFFICE_H
}

function registerIpc(): void {
  const s = store()

  ipcMain.handle('state:get', () => s.state)

  ipcMain.handle('company:rename', (_e, name: string) => {
    s.update((st) => {
      st.company.name = String(name).slice(0, 40) || st.company.name
    })
  })

  ipcMain.handle('settings:update', (_e, patch: Partial<Settings>) => {
    s.update((st) => {
      const cur = st.settings
      if (typeof patch.projectCostLimitUsd === 'number' && patch.projectCostLimitUsd > 0) cur.projectCostLimitUsd = patch.projectCostLimitUsd
      if (typeof patch.maxToolTurns === 'number' && patch.maxToolTurns >= 1) cur.maxToolTurns = Math.min(50, Math.round(patch.maxToolTurns))
      if (typeof patch.maxRevisions === 'number' && patch.maxRevisions >= 0) cur.maxRevisions = Math.min(5, Math.round(patch.maxRevisions))
      if (typeof patch.workspaceDir === 'string' && patch.workspaceDir.trim()) cur.workspaceDir = patch.workspaceDir.trim()
    })
  })

  ipcMain.handle('furniture:buy', (_e, kind: FurnitureKind, x: number, y: number) => {
    const spec = FURNITURE.find((f) => f.kind === kind)
    if (!spec) throw new Error('알 수 없는 가구')
    if (!inBounds(x, y) || occupied(x, y)) throw new Error('그 자리에는 놓을 수 없습니다.')
    if (s.state.company.coins < spec.price) throw new Error('코인이 부족합니다.')
    s.update((st) => {
      st.company.coins -= spec.price
      st.furniture.push({ id: randomUUID(), kind, x, y })
    })
  })

  ipcMain.handle('furniture:move', (_e, id: string, x: number, y: number) => {
    if (!inBounds(x, y) || occupied(x, y, id)) throw new Error('그 자리에는 놓을 수 없습니다.')
    s.update((st) => {
      const f = st.furniture.find((ff) => ff.id === id)
      if (f) Object.assign(f, { x, y })
    })
  })

  ipcMain.handle('furniture:sell', (_e, id: string) => {
    s.update((st) => {
      const f = st.furniture.find((ff) => ff.id === id)
      if (!f) return
      const spec = FURNITURE.find((sp) => sp.kind === f.kind)
      st.company.coins += Math.floor((spec?.price ?? 0) / 2)
      st.furniture = st.furniture.filter((ff) => ff.id !== id)
      for (const e of st.employees) if (e.deskId === id) e.deskId = null
    })
  })

  ipcMain.handle('employee:hire', (_e, input: { name: string; provider: ProviderId; model: string; role: Role }) => {
    const spec = PROVIDERS.find((p) => p.id === input.provider)
    if (!spec) throw new Error('알 수 없는 AI 종류')
    const freeDesk = s.state.furniture.find((f) => f.kind === 'desk' && !s.state.employees.some((e) => e.deskId === f.id))
    const employee: Employee = {
      id: randomUUID(),
      name: String(input.name).slice(0, 20) || spec.label,
      provider: input.provider,
      model: String(input.model || spec.defaultModel).trim(),
      role: input.role,
      deskId: freeDesk?.id ?? null,
      color: spec.color,
      activity: 'idle',
      targetEmployeeId: null,
      bubble: '',
      tasksDone: 0,
      costUsd: 0,
      hiredAt: Date.now()
    }
    s.update((st) => {
      st.employees.push(employee)
    })
    s.log('system', `🤝 ${employee.name}(${spec.label}) 입사!${freeDesk ? '' : ' — 빈 책상이 없어 서서 대기 중'}`, employee.id)
  })

  ipcMain.handle('employee:update', (_e, id: string, patch: Partial<Pick<Employee, 'name' | 'model' | 'role'>>) => {
    s.update((st) => {
      const e = st.employees.find((x) => x.id === id)
      if (!e) return
      if (patch.name) e.name = String(patch.name).slice(0, 20)
      if (patch.model) e.model = String(patch.model).trim()
      if (patch.role) e.role = patch.role
    })
  })

  ipcMain.handle('employee:fire', (_e, id: string) => {
    s.update((st) => {
      st.employees = st.employees.filter((e) => e.id !== id)
    })
  })

  ipcMain.handle('employee:assignDesk', (_e, id: string, deskId: string | null) => {
    s.update((st) => {
      for (const e of st.employees) if (deskId && e.deskId === deskId) e.deskId = null
      const e = st.employees.find((x) => x.id === id)
      if (e) e.deskId = deskId
    })
  })

  ipcMain.handle('provider:setKey', (_e, id: ProviderId, key: string) => setKey(id, String(key).trim()))

  ipcMain.handle('provider:status', async (): Promise<ProviderStatus[]> =>
    Promise.all(
      PROVIDERS.map(async (p) => {
        if (p.kind === 'cli') {
          const path = await findCli(p.id === 'claude-code' ? 'claude' : 'codex')
          return { id: p.id, configured: Boolean(path), detail: path ?? '설치되지 않음' }
        }
        const ok = hasKey(p.id)
        return { id: p.id, configured: ok, detail: ok ? 'API 키 저장됨' : 'API 키 없음' }
      })
    )
  )

  ipcMain.handle('provider:test', async (_e, id: ProviderId, model: string) => {
    const spec = PROVIDERS.find((p) => p.id === id)!
    return providers[id].test(model || spec.defaultModel)
  })

  ipcMain.handle('project:start', (_e, title: string, brief: string, pmId: string) => startProject(String(title), String(brief), pmId))
  ipcMain.handle('project:stop', (_e, id: string) => stopProject(id))

  function projectFolder(id: string): string {
    const p = s.state.projects.find((x) => x.id === id)
    if (!p) throw new Error('프로젝트 없음')
    return p.folder
  }
  ipcMain.handle('project:files', (_e, id: string) => listFiles(projectFolder(id)))
  ipcMain.handle('project:readFile', async (_e, id: string, path: string) => {
    const text = await fs.readFile(safePath(projectFolder(id), path), 'utf8')
    return text.length > 200_000 ? text.slice(0, 200_000) + '\n...(잘림)' : text
  })
  ipcMain.handle('project:openFolder', (_e, id: string) => shell.openPath(projectFolder(id)))
  ipcMain.handle('project:delete', (_e, id: string) => {
    stopProject(id)
    s.update((st) => {
      st.projects = st.projects.filter((p) => p.id !== id)
      st.tasks = st.tasks.filter((t) => t.projectId !== id)
    })
  })
}

app.whenReady().then(() => {
  registerIpc()
  store().subscribe((state) => win?.webContents.send('state:changed', state))
  setStreamSink((ev) => win?.webContents.send('stream', ev))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  void store().flush()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
