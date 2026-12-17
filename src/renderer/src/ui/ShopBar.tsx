import type React from 'react'
import { FURNITURE } from '@shared/types'
import { useUi, act } from '../store'
import { FURNITURE_ICON, furnitureLabel } from '../game/Office'

export default function ShopBar(): React.JSX.Element {
  const tool = useUi((s) => s.tool)
  const set = useUi((s) => s.set)
  const coins = useUi((s) => s.game!.company.coins)
  const selectedFurnitureId = useUi((s) => s.selectedFurnitureId)
  const furniture = useUi((s) => s.game!.furniture)
  const selected = furniture.find((f) => f.id === selectedFurnitureId)

  if (tool.mode === 'place') {
    return (
      <div className="shopbar">
        {FURNITURE.map((f) => (
          <button
            key={f.kind}
            className={tool.kind === f.kind ? 'item on' : 'item'}
            disabled={coins < f.price}
            title={f.description}
            onClick={() => set({ tool: { mode: 'place', kind: f.kind } })}
          >
            <span className="icon">{FURNITURE_ICON[f.kind]}</span>
            <span>{f.label}</span>
            <small>🪙{f.price}</small>
          </button>
        ))}
        <span className="hint">바닥을 클릭해 배치 · ESC로 종료</span>
      </div>
    )
  }

  if (selected) {
    const spec = FURNITURE.find((f) => f.kind === selected.kind)
    return (
      <div className="shopbar">
        <span>
          {FURNITURE_ICON[selected.kind]} <b>{furnitureLabel(selected.kind)}</b> — {spec?.description}
        </span>
        <span className="hint">드래그해서 옮기기</span>
        <button onClick={() => void act(() => window.api.sellFurniture(selected.id)).then(() => set({ selectedFurnitureId: null }))}>
          팔기 (🪙{Math.floor((spec?.price ?? 0) / 2)})
        </button>
      </div>
    )
  }

  return (
    <div className="shopbar muted">
      직원을 클릭한 뒤 책상을 클릭하면 자리 배정 · 가구는 드래그해서 옮길 수 있어요 · 서류함/전화/인터넷 단말기를 놓으면 직원들이 그 도구를 쓸 수 있어요
    </div>
  )
}
