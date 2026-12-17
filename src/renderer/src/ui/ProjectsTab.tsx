import type React from 'react'
import { useUi } from '../store'
import type { ProjectStatus } from '@shared/types'

export const STATUS: Record<ProjectStatus, string> = {
  planning: '📝 계획 중',
  running: '⚙️ 진행 중',
  reporting: '✉️ 보고서 작성',
  done: '✅ 완료',
  failed: '❌ 실패',
  stopped: '⏹️ 중단'
}

export default function ProjectsTab(): React.JSX.Element {
  const game = useUi((s) => s.game)!
  const set = useUi((s) => s.set)
  const projects = [...game.projects].sort((a, b) => b.createdAt - a.createdAt)
  if (!projects.length) {
    return (
      <div className="empty">
        <p>진행한 프로젝트가 없어요.</p>
        <button className="primary" onClick={() => set({ modal: 'project' })} disabled={!game.employees.length}>
          📋 새 프로젝트 지시하기
        </button>
      </div>
    )
  }
  return (
    <div className="list">
      {projects.map((p) => {
        const tasks = game.tasks.filter((t) => t.projectId === p.id)
        const done = tasks.filter((t) => t.status === 'done').length
        return (
          <div key={p.id} className="card" onClick={() => set({ modal: { projectId: p.id } })}>
            <div className="row">
              <b>{p.title}</b>
              <span className="status">{STATUS[p.status]}</span>
            </div>
            <div className="progress">
              <div style={{ width: tasks.length ? `${(done / tasks.length) * 100}%` : '0%' }} />
            </div>
            <div className="sub">
              작업 {done}/{tasks.length} · ${p.costUsd.toFixed(3)} · {new Date(p.createdAt).toLocaleString()}
            </div>
            {p.error && <div className="sub warn">{p.error}</div>}
          </div>
        )
      })}
    </div>
  )
}
