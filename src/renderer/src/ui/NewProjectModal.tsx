import type React from 'react'
import { useState } from 'react'
import { roleLabel } from '@shared/types'
import { useUi, act } from '../store'
import Modal from './Modal'

const EXAMPLES = [
  { title: '회사 소개 블로그 글', brief: '우리 AI 회사를 소개하는 블로그 글을 써줘. 기획 → 작성 → 검수 순서로, 최종본은 blog.md로.' },
  { title: '인스타 게시물 1주일치', brief: '디저트 계정용 인스타 게시물 7개 기획. 각 게시물마다 캡션, 해시태그, 이미지 생성 프롬프트를 posts.md로 정리.' },
  { title: '미니 웹게임', brief: '브라우저에서 바로 돌아가는 간단한 피하기 게임을 index.html 하나로 만들어줘. 기획서도 같이.' }
]

export default function NewProjectModal(): React.JSX.Element {
  const game = useUi((s) => s.game)!
  const set = useUi((s) => s.set)
  const defaultPm = game.employees.find((e) => e.role === 'pm') ?? game.employees[0]
  const [title, setTitle] = useState('')
  const [brief, setBrief] = useState('')
  const [pmId, setPmId] = useState(defaultPm?.id ?? '')
  const [busy, setBusy] = useState(false)

  const start = async (): Promise<void> => {
    setBusy(true)
    const id = await act(() => window.api.startProject(title.trim(), brief.trim(), pmId))
    setBusy(false)
    if (id) set({ modal: null, tab: 'log' })
  }

  return (
    <Modal title="📋 새 프로젝트 지시">
      <div className="row wrap">
        {EXAMPLES.map((ex) => (
          <button
            key={ex.title}
            className="chip"
            onClick={() => {
              setTitle(ex.title)
              setBrief(ex.brief)
            }}
          >
            {ex.title}
          </button>
        ))}
      </div>
      <label>
        프로젝트 이름
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 신메뉴 홍보 캠페인" />
      </label>
      <label>
        무엇을 해야 하나요?
        <textarea rows={6} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="목표, 원하는 결과물(파일), 톤, 참고사항을 자유롭게" />
      </label>
      <label>
        담당 PM
        <select value={pmId} onChange={(e) => setPmId(e.target.value)}>
          {game.employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} ({roleLabel(e.role)} · {e.model})
            </option>
          ))}
        </select>
        <small>PM이 일을 쪼개서 직원들에게 나눠 주고, 검수자를 정하고, 끝나면 보고 메일을 보냅니다. PM은 API 직원을 추천해요.</small>
      </label>
      <p className="hint">
        비용 한도: 프로젝트당 ${game.settings.projectCostLimitUsd} (설정에서 변경)
      </p>
      <footer>
        <button onClick={() => set({ modal: null })}>취소</button>
        <button className="primary" disabled={busy || !title.trim() || !brief.trim() || !pmId} onClick={() => void start()}>
          {busy ? '시작 중…' : '지시하기'}
        </button>
      </footer>
    </Modal>
  )
}
