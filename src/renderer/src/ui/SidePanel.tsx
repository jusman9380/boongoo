import type React from 'react'
import { useUi, type Tab } from '../store'
import StaffTab from './StaffTab'
import ProjectsTab from './ProjectsTab'
import InboxTab from './InboxTab'
import LogTab from './LogTab'

export default function SidePanel(): React.JSX.Element {
  const tab = useUi((s) => s.tab)
  const set = useUi((s) => s.set)
  const game = useUi((s) => s.game)!
  const readReports = useUi((s) => s.readReports)
  const unread = game.projects.filter((p) => p.status === 'done' && !readReports.includes(p.id)).length

  const tabs: { id: Tab; label: string }[] = [
    { id: 'staff', label: '👥 직원' },
    { id: 'projects', label: '🗂️ 프로젝트' },
    { id: 'inbox', label: `📬 보고함${unread ? ` (${unread})` : ''}` },
    { id: 'log', label: '💬 사내 채팅' }
  ]
  return (
    <aside className="side">
      <nav className="tabs">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => set({ tab: t.id })}>
            {t.label}
          </button>
        ))}
      </nav>
      <div className="tabbody">
        {tab === 'staff' && <StaffTab />}
        {tab === 'projects' && <ProjectsTab />}
        {tab === 'inbox' && <InboxTab />}
        {tab === 'log' && <LogTab />}
      </div>
    </aside>
  )
}
