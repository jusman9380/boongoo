import type React from 'react'
import { useUi } from '../store'

export default function InboxTab(): React.JSX.Element {
  const game = useUi((s) => s.game)!
  const readReports = useUi((s) => s.readReports)
  const set = useUi((s) => s.set)
  const reports = game.projects.filter((p) => p.status === 'done' && p.report).sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))

  const open = (id: string): void => {
    const next = [...new Set([...readReports, id])]
    localStorage.setItem('readReports', JSON.stringify(next))
    set({ readReports: next, modal: { projectId: id } })
  }

  if (!reports.length) return <div className="empty">프로젝트가 끝나면 PM이 보고 메일을 보내요.</div>
  return (
    <div className="list">
      {reports.map((p) => {
        const pm = game.employees.find((e) => e.id === p.pmId)
        const firstLine = (p.report ?? '').split('\n').find((l) => l.trim())?.replace(/^#+\s*/, '') ?? p.title
        return (
          <div key={p.id} className={`card mail ${readReports.includes(p.id) ? '' : 'unread'}`} onClick={() => open(p.id)}>
            <div className="row">
              <b>{pm?.name ?? 'PM'}</b>
              <span className="sub">{new Date(p.finishedAt ?? 0).toLocaleString()}</span>
            </div>
            <div>{firstLine}</div>
          </div>
        )
      })}
    </div>
  )
}
