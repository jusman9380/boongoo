import type React from 'react'
import { useEffect, useState } from 'react'
import type { TaskStatus } from '@shared/types'
import { useUi, act } from '../store'
import Modal from './Modal'
import { STATUS } from './ProjectsTab'

const COLUMNS: { label: string; statuses: TaskStatus[] }[] = [
  { label: '할 일', statuses: ['todo'] },
  { label: '진행 중', statuses: ['doing', 'revising'] },
  { label: '검수', statuses: ['review'] },
  { label: '완료', statuses: ['done', 'failed'] }
]

export default function ProjectDetail({ projectId }: { projectId: string }): React.JSX.Element {
  const game = useUi((s) => s.game)!
  const set = useUi((s) => s.set)
  const project = game.projects.find((p) => p.id === projectId)
  const tasks = game.tasks.filter((t) => t.projectId === projectId).sort((a, b) => a.order - b.order)
  const [files, setFiles] = useState<string[]>([])
  const [view, setView] = useState<{ title: string; text: string } | null>(null)
  const doneCount = tasks.filter((t) => t.status === 'done').length

  useEffect(() => {
    void act(() => window.api.projectFiles(projectId)).then((f) => setFiles(f ?? []))
  }, [projectId, doneCount, project?.status])

  if (!project) return <Modal title="프로젝트">삭제된 프로젝트입니다.</Modal>
  const name = (id: string | null): string => game.employees.find((e) => e.id === id)?.name ?? '(퇴사)'
  const active = project.status === 'planning' || project.status === 'running' || project.status === 'reporting'

  const openFile = async (path: string): Promise<void> => {
    const text = await act(() => window.api.readProjectFile(projectId, path))
    if (text !== undefined) setView({ title: path, text })
  }

  return (
    <Modal title={`${project.title} — ${STATUS[project.status]}`} wide>
      <p className="brief">{project.brief}</p>
      <div className="row">
        <span className="sub">
          PM {name(project.pmId)} · 비용 ${project.costUsd.toFixed(3)}
        </span>
        <span style={{ flex: 1 }} />
        {active && (
          <button className="danger" onClick={() => void act(() => window.api.stopProject(projectId))}>
            ⏹️ 중단
          </button>
        )}
        <button onClick={() => void act(() => window.api.openProjectFolder(projectId))}>📂 폴더 열기</button>
        {!active && (
          <button
            className="danger"
            onClick={() => {
              if (confirm('프로젝트 기록을 지울까요? (폴더의 파일은 남아요)')) void act(() => window.api.deleteProject(projectId)).then(() => set({ modal: null }))
            }}
          >
            기록 삭제
          </button>
        )}
      </div>
      {project.error && <p className="warn">{project.error}</p>}

      <div className="kanban">
        {COLUMNS.map((col) => (
          <div key={col.label} className="col">
            <h4>{col.label}</h4>
            {tasks
              .filter((t) => col.statuses.includes(t.status))
              .map((t) => (
                <div key={t.id} className={`task ${t.status}`} onClick={() => t.output && setView({ title: t.title, text: `${t.output}${t.review ? `\n\n---\n검수 의견: ${t.review}` : ''}` })}>
                  <b>{t.title}</b>
                  <div className="sub">
                    👤 {name(t.assigneeId)}
                    {t.reviewerId && ` · 🔍 ${name(t.reviewerId)}`}
                    {t.status === 'revising' && ' · ✏️ 수정 중'}
                    {t.status === 'failed' && ' · ❌'}
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>

      <div className="split">
        <div className="files">
          <h4>📁 결과물</h4>
          {files.length ? (
            files.map((f) => (
              <button key={f} className="file" onClick={() => void openFile(f)}>
                {f}
              </button>
            ))
          ) : (
            <p className="hint">아직 파일이 없어요.</p>
          )}
          {project.report && (
            <button className="file" onClick={() => setView({ title: '📬 PM 보고서', text: project.report! })}>
              📬 보고서
            </button>
          )}
        </div>
        <pre className="viewer">{view ? `# ${view.title}\n\n${view.text}` : '작업 카드나 파일을 클릭하면 내용이 여기에 보여요.'}</pre>
      </div>
    </Modal>
  )
}
