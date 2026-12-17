import type React from 'react'
import type { ReactNode } from 'react'
import { useUi } from '../store'

export default function Modal({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }): React.JSX.Element {
  const set = useUi((s) => s.set)
  return (
    <div className="backdrop" onMouseDown={() => set({ modal: null })}>
      <div className={`modal ${wide ? 'wide' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="x" onClick={() => set({ modal: null })}>
            ✕
          </button>
        </header>
        <div className="modalbody">{children}</div>
      </div>
    </div>
  )
}
