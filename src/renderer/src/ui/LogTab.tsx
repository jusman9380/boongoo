import type React from 'react'
import { useEffect, useRef } from 'react'
import { useUi } from '../store'

export default function LogTab(): React.JSX.Element {
  const game = useUi((s) => s.game)!
  const endRef = useRef<HTMLDivElement>(null)
  const logs = game.logs.slice(-200)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [logs.length])
  const name = (id: string | null): string => game.employees.find((e) => e.id === id)?.name ?? ''
  return (
    <div className="log">
      {logs.map((l) => (
        <div key={l.id} className={`logline ${l.kind}`}>
          <span className="time">{new Date(l.time).toLocaleTimeString()}</span>
          {l.kind === 'chat' && l.employeeId && !l.text.startsWith(name(l.employeeId)) && <b>{name(l.employeeId)}: </b>}
          <span>{l.text}</span>
        </div>
      ))}
      <div ref={endRef} />
    </div>
  )
}
