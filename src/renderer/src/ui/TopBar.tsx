import type React from 'react'
import { useUi, act } from '../store'

export default function TopBar(): React.JSX.Element {
  const game = useUi((s) => s.game)!
  const set = useUi((s) => s.set)
  const tool = useUi((s) => s.tool)
  const { company } = game
  const running = game.projects.filter((p) => p.status === 'planning' || p.status === 'running' || p.status === 'reporting').length

  const rename = (): void => {
    const name = prompt('회사 이름', company.name)
    if (name) void act(() => window.api.renameCompany(name))
  }

  return (
    <header className="topbar">
      <button className="company" onClick={rename} title="회사 이름 바꾸기">
        🏢 {company.name}
      </button>
      <div className="stats">
        <span title="게임 코인: 가구 구매에 사용, 프로젝트를 끝내면 받음">🪙 {company.coins.toLocaleString()}</span>
        <span title="완료한 프로젝트 수">⭐ {company.reputation}</span>
        <span title="실제 API 사용 비용 추정치 (CLI 직원은 CLI가 알려준 값)">💸 ${company.totalCostUsd.toFixed(3)}</span>
        <span>👥 {game.employees.length}명</span>
        {running > 0 && <span className="pulse">⚙️ 진행 중 {running}</span>}
      </div>
      <div className="actions">
        <button onClick={() => set({ tool: tool.mode === 'place' ? { mode: 'select' } : { mode: 'place', kind: 'desk' } })} className={tool.mode === 'place' ? 'on' : ''}>
          🛒 상점
        </button>
        <button onClick={() => set({ modal: 'hire' })}>🤝 고용</button>
        <button className="primary" onClick={() => set({ modal: 'project' })} disabled={!game.employees.length}>
          📋 새 프로젝트
        </button>
        <button onClick={() => set({ modal: 'settings' })}>⚙️ 설정</button>
      </div>
    </header>
  )
}
