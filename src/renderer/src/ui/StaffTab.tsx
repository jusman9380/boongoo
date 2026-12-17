import type React from 'react'
import { PROVIDERS, ROLES, roleLabel, type Role } from '@shared/types'
import { useUi, act } from '../store'

const ACTIVITY: Record<string, string> = { idle: '대기', working: '작업 중', meeting: '통화 중', reviewing: '검수 중', reporting: '보고 중' }

export default function StaffTab(): React.JSX.Element {
  const game = useUi((s) => s.game)!
  const selectedId = useUi((s) => s.selectedEmployeeId)
  const live = useUi((s) => s.live)
  const set = useUi((s) => s.set)

  if (!game.employees.length) {
    return (
      <div className="empty">
        <p>아직 직원이 없어요.</p>
        <p>⚙️ 설정에서 API 키를 넣거나 로컬 CLI를 확인한 뒤, 🤝 고용으로 AI 직원을 뽑아보세요.</p>
        <button className="primary" onClick={() => set({ modal: 'hire' })}>
          첫 직원 고용하기
        </button>
      </div>
    )
  }

  return (
    <div className="list">
      {game.employees.map((e) => {
        const p = PROVIDERS.find((x) => x.id === e.provider)
        const open = selectedId === e.id
        return (
          <div key={e.id} className={`card ${open ? 'open' : ''}`} onClick={() => set({ selectedEmployeeId: open ? null : e.id, selectedFurnitureId: null })}>
            <div className="row">
              <span className="dot" style={{ background: `#${e.color.toString(16).padStart(6, '0')}` }} />
              <b>{e.name}</b>
              <span className="tag">{roleLabel(e.role)}</span>
              <span className={`status ${e.activity}`}>{ACTIVITY[e.activity]}</span>
            </div>
            <div className="sub">
              {p?.label} · {e.model} · 완료 {e.tasksDone}건 · ${e.costUsd.toFixed(3)}
              {!e.deskId && <span className="warn"> · 자리 없음</span>}
            </div>
            {open && (
              <div className="detail" onClick={(ev) => ev.stopPropagation()}>
                <label>
                  역할
                  <select value={e.role} onChange={(ev) => void act(() => window.api.updateEmployee(e.id, { role: ev.target.value as Role }))}>
                    {ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  모델
                  <input defaultValue={e.model} onBlur={(ev) => ev.target.value !== e.model && void act(() => window.api.updateEmployee(e.id, { model: ev.target.value }))} />
                </label>
                <p className="hint">사무실에서 책상을 클릭하면 이 직원의 자리로 배정돼요.</p>
                <div className="live">{live[e.id] ? live[e.id].slice(-1200) : '실시간 작업 내용이 여기에 표시됩니다.'}</div>
                <div className="row">
                  <button onClick={() => void act(() => window.api.assignDesk(e.id, null))}>자리 비우기</button>
                  <button
                    className="danger"
                    onClick={() => {
                      if (confirm(`${e.name}을(를) 해고할까요?`)) void act(() => window.api.fire(e.id)).then(() => set({ selectedEmployeeId: null }))
                    }}
                  >
                    해고
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
