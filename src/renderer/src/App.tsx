import type React from 'react'
import { useEffect } from 'react'
import { useUi } from './store'
import Office from './game/Office'
import TopBar from './ui/TopBar'
import ShopBar from './ui/ShopBar'
import SidePanel from './ui/SidePanel'
import HireModal from './ui/HireModal'
import SettingsModal from './ui/SettingsModal'
import NewProjectModal from './ui/NewProjectModal'
import ProjectDetail from './ui/ProjectDetail'

export default function App(): React.JSX.Element {
  const game = useUi((s) => s.game)
  const modal = useUi((s) => s.modal)
  const toast = useUi((s) => s.toast)

  useEffect(() => {
    const ui = useUi.getState()
    void window.api.getState().then((g) => ui.set({ game: g }))
    const offState = window.api.onState((g) => useUi.getState().set({ game: g }))
    const offStream = window.api.onStream((ev) => useUi.getState().appendLive(ev.employeeId, ev.delta))
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') useUi.getState().set({ tool: { mode: 'select' }, modal: null, selectedEmployeeId: null, selectedFurnitureId: null })
    }
    window.addEventListener('keydown', onKey)
    return () => {
      offState()
      offStream()
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  if (!game) return <div className="loading">사무실 여는 중…</div>

  return (
    <div className="app">
      <TopBar />
      <div className="main">
        <div className="stage">
          <Office />
          <ShopBar />
        </div>
        <SidePanel />
      </div>
      {modal === 'hire' && <HireModal />}
      {modal === 'settings' && <SettingsModal />}
      {modal === 'project' && <NewProjectModal />}
      {modal && typeof modal === 'object' && <ProjectDetail projectId={modal.projectId} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
