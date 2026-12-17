import type React from 'react'
import { useEffect, useState } from 'react'
import { PROVIDERS, type ProviderId, type ProviderStatus } from '@shared/types'
import { useUi, act } from '../store'
import Modal from './Modal'

export default function SettingsModal(): React.JSX.Element {
  const settings = useUi((s) => s.game!.settings)
  const [status, setStatus] = useState<ProviderStatus[]>([])
  const [keys, setKeys] = useState<Partial<Record<ProviderId, string>>>({})
  const [results, setResults] = useState<Partial<Record<ProviderId, string>>>({})

  const refresh = (): void => void window.api.providerStatus().then(setStatus)
  useEffect(() => {
    refresh()
  }, [])

  const save = async (id: ProviderId): Promise<void> => {
    await act(() => window.api.setKey(id, keys[id] ?? ''))
    setKeys((k) => ({ ...k, [id]: '' }))
    refresh()
  }
  const test = async (id: ProviderId): Promise<void> => {
    setResults((r) => ({ ...r, [id]: '확인 중…' }))
    try {
      const out = await window.api.testProvider(id, '')
      setResults((r) => ({ ...r, [id]: `✅ ${out}` }))
    } catch (err) {
      setResults((r) => ({ ...r, [id]: `❌ ${String((err as Error).message).replace(/^Error invoking remote method '[^']+': /, '')}` }))
    }
  }

  return (
    <Modal title="⚙️ 설정" wide>
      <h3>AI 연결</h3>
      <p className="hint">API 키는 이 PC의 OS 키체인으로 암호화해서 저장되고, 화면에는 다시 표시되지 않아요. 로컬 CLI는 이 PC에 설치·로그인된 것을 그대로 씁니다.</p>
      <table className="keys">
        <tbody>
          {PROVIDERS.map((p) => {
            const s = status.find((x) => x.id === p.id)
            return (
              <tr key={p.id}>
                <td>
                  <b>{p.label}</b>
                  <div className={s?.configured ? 'ok' : 'warn'}>{s?.detail ?? '…'}</div>
                </td>
                <td>
                  {p.kind === 'api' ? (
                    <div className="row">
                      <input type="password" placeholder={s?.configured ? '새 키로 바꾸기' : 'API 키 붙여넣기'} value={keys[p.id] ?? ''} onChange={(e) => setKeys((k) => ({ ...k, [p.id]: e.target.value }))} />
                      <button onClick={() => void save(p.id)} disabled={!keys[p.id]}>
                        저장
                      </button>
                      {s?.configured && (
                        <button className="danger" onClick={() => void act(() => window.api.setKey(p.id, '')).then(refresh)}>
                          삭제
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="hint">터미널에서 {p.id === 'claude-code' ? 'claude' : 'codex'} 설치 후 로그인</span>
                  )}
                </td>
                <td>
                  <button onClick={() => void test(p.id)} disabled={!s?.configured}>
                    연결 테스트
                  </button>
                  {results[p.id] && <div className="result">{results[p.id]}</div>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <h3>안전장치</h3>
      <div className="row wrap">
        <label>
          프로젝트당 비용 한도 (USD)
          <input type="number" step="0.5" min="0.1" defaultValue={settings.projectCostLimitUsd} onBlur={(e) => void act(() => window.api.updateSettings({ projectCostLimitUsd: Number(e.target.value) }))} />
        </label>
        <label>
          작업당 최대 도구 사용 턴
          <input type="number" min="1" max="50" defaultValue={settings.maxToolTurns} onBlur={(e) => void act(() => window.api.updateSettings({ maxToolTurns: Number(e.target.value) }))} />
        </label>
        <label>
          검수 후 최대 수정 횟수
          <input type="number" min="0" max="5" defaultValue={settings.maxRevisions} onBlur={(e) => void act(() => window.api.updateSettings({ maxRevisions: Number(e.target.value) }))} />
        </label>
      </div>
      <label>
        결과물 저장 폴더
        <input defaultValue={settings.workspaceDir} onBlur={(e) => void act(() => window.api.updateSettings({ workspaceDir: e.target.value }))} />
      </label>
    </Modal>
  )
}
