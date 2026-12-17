import type React from 'react'
import { useEffect, useState } from 'react'
import { PROVIDERS, ROLES, type ProviderId, type ProviderStatus, type Role } from '@shared/types'
import { useUi, act } from '../store'
import Modal from './Modal'

const NAMES = ['하늘', '보리', '모카', '토리', '누리', '라임', '도담', '솔', '별', '구름', '마루', '다온']

export default function HireModal(): React.JSX.Element {
  const set = useUi((s) => s.set)
  const [status, setStatus] = useState<ProviderStatus[]>([])
  const [provider, setProvider] = useState<ProviderId>('anthropic')
  const [model, setModel] = useState(PROVIDERS[0].defaultModel)
  const [role, setRole] = useState<Role>('pm')
  const [name, setName] = useState(NAMES[Math.floor(Math.random() * NAMES.length)])

  useEffect(() => {
    void window.api.providerStatus().then(setStatus)
  }, [])

  const pick = (id: ProviderId): void => {
    setProvider(id)
    setModel(PROVIDERS.find((p) => p.id === id)!.defaultModel)
  }
  const spec = PROVIDERS.find((p) => p.id === provider)!
  const st = status.find((s) => s.id === provider)

  const hire = async (): Promise<void> => {
    await act(() => window.api.hire({ name, provider, model, role }))
    set({ modal: null, tab: 'staff' })
  }

  return (
    <Modal title="🤝 AI 직원 고용">
      <div className="grid">
        {PROVIDERS.map((p) => {
          const s = status.find((x) => x.id === p.id)
          return (
            <button key={p.id} className={`pick ${provider === p.id ? 'on' : ''}`} onClick={() => pick(p.id)}>
              <span className="dot" style={{ background: `#${p.color.toString(16).padStart(6, '0')}` }} />
              <b>{p.label}</b>
              <small className={s?.configured ? 'ok' : 'warn'}>{s ? (s.configured ? '준비됨' : p.kind === 'cli' ? '미설치' : '키 없음') : '…'}</small>
            </button>
          )
        })}
      </div>
      {st && !st.configured && (
        <p className="warn">
          {spec.kind === 'cli' ? '이 PC에서 명령을 찾지 못했어요. 설치·로그인 후 사용하세요.' : '설정에서 API 키를 먼저 넣어야 일을 할 수 있어요. (고용은 지금 해도 됩니다)'}
        </p>
      )}
      <label>
        이름
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        역할
        <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label} — {r.prompt.replace(/^너는 [^.]+다\. /, '')}
            </option>
          ))}
        </select>
      </label>
      <label>
        모델
        <input value={model} onChange={(e) => setModel(e.target.value)} />
        <small>{spec.modelHint}</small>
      </label>
      <footer>
        <button onClick={() => set({ modal: null })}>취소</button>
        <button className="primary" onClick={() => void hire()} disabled={!name.trim()}>
          고용하기
        </button>
      </footer>
    </Modal>
  )
}
