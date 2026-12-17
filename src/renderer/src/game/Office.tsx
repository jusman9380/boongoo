import type React from 'react'
import { useEffect, useRef } from 'react'
import 'pixi.js/unsafe-eval'
import { Application, Container, Graphics, Text, type FederatedPointerEvent } from 'pixi.js'
import type { Employee, Furniture, FurnitureKind, GameState } from '@shared/types'
import { OFFICE_W, OFFICE_H, FURNITURE } from '@shared/types'
import { useUi, act } from '../store'

export const TILE = 44
const W = OFFICE_W * TILE
const H = OFFICE_H * TILE

const ICON: Record<FurnitureKind, string> = {
  desk: '🖥️',
  cabinet: '🗄️',
  phone: '☎️',
  globe: '🌐',
  plant: '🪴',
  coffee: '☕',
  whiteboard: '📋',
  sofa: '🛋️'
}

function drawFloor(g: Graphics): void {
  for (let y = 0; y < OFFICE_H; y++) {
    for (let x = 0; x < OFFICE_W; x++) {
      const wall = y === 0
      const color = wall ? 0x3a3f52 : (x + y) % 2 === 0 ? 0xe9dcc4 : 0xe2d3b8
      g.rect(x * TILE, y * TILE, TILE, TILE).fill(color)
    }
  }
  // windows on the wall
  for (let x = 2; x < OFFICE_W; x += 5) {
    g.roundRect(x * TILE + 4, 8, TILE * 2 - 8, TILE - 16, 4).fill(0x9fd3f0)
  }
}

function furnitureView(f: Furniture, selected: boolean): Container {
  const c = new Container()
  const g = new Graphics()
  const pad = 3
  const base: Record<FurnitureKind, number> = {
    desk: 0x9a6b43,
    cabinet: 0x7d8699,
    phone: 0xc9b37e,
    globe: 0x5c8fd6,
    plant: 0x7fb069,
    coffee: 0x6b4f3a,
    whiteboard: 0xf4f4f4,
    sofa: 0xb25d5d
  }
  g.roundRect(pad, pad + 4, TILE - pad * 2, TILE - pad * 2 - 4, 6).fill({ color: 0x000000, alpha: 0.2 })
  g.roundRect(pad, pad, TILE - pad * 2, TILE - pad * 2 - 4, 6).fill(base[f.kind])
  if (selected) g.roundRect(1, 1, TILE - 2, TILE - 2, 7).stroke({ color: 0xffd34d, width: 3 })
  c.addChild(g)
  const icon = new Text({ text: ICON[f.kind], style: { fontSize: 20 } })
  icon.anchor.set(0.5)
  icon.position.set(TILE / 2, TILE / 2 - 2)
  c.addChild(icon)
  c.position.set(f.x * TILE, f.y * TILE)
  return c
}

interface EmpSprite {
  root: Container
  body: Graphics
  name: Text
  bubble: Text
  bubbleBg: Graphics
  pos: { x: number; y: number }
  wander: { x: number; y: number } | null
  wanderUntil: number
}

function makeEmployee(e: Employee): EmpSprite {
  const root = new Container()
  const body = new Graphics()
  root.addChild(body)
  const name = new Text({ text: e.name, style: { fontSize: 11, fill: 0x1d1f27, fontWeight: '700' } })
  name.anchor.set(0.5, 0)
  name.position.set(0, 14)
  root.addChild(name)
  const bubbleBg = new Graphics()
  const bubble = new Text({ text: '', style: { fontSize: 11, fill: 0x222222, wordWrap: true, wordWrapWidth: 150, breakWords: true } })
  bubble.anchor.set(0.5, 1)
  bubble.position.set(0, -26)
  root.addChild(bubbleBg, bubble)
  root.eventMode = 'static'
  root.cursor = 'pointer'
  root.on('pointerdown', (ev: FederatedPointerEvent) => {
    ev.stopPropagation()
    useUi.getState().set({ selectedEmployeeId: e.id, selectedFurnitureId: null, tab: 'staff' })
  })
  return { root, body, name, bubble, bubbleBg, pos: { x: W / 2, y: H - TILE }, wander: null, wanderUntil: 0 }
}

function drawBody(s: EmpSprite, e: Employee, t: number, selected: boolean): void {
  const g = s.body
  g.clear()
  const bob = e.activity === 'working' || e.activity === 'reviewing' ? Math.sin(t / 120) * 1.5 : 0
  g.ellipse(0, 12, 12, 4).fill({ color: 0x000000, alpha: 0.15 })
  g.roundRect(-10, -4 + bob, 20, 16, 6).fill(e.color)
  g.circle(0, -10 + bob, 9).fill(0xf5d0a9)
  g.circle(-3, -11 + bob, 1.4).fill(0x222222)
  g.circle(3, -11 + bob, 1.4).fill(0x222222)
  if (selected) g.circle(0, 0, 20).stroke({ color: 0xffd34d, width: 2 })
  const statusColor: Record<string, number> = { idle: 0x9aa0a6, working: 0x34c759, meeting: 0x5ac8fa, reviewing: 0xaf52de, reporting: 0xff9500 }
  g.circle(10, -18 + bob, 4).fill(statusColor[e.activity] ?? 0x9aa0a6)
}

function homeOf(e: Employee, state: GameState, s: EmpSprite, now: number): { x: number; y: number } {
  const deskOf = (emp: Employee): Furniture | undefined => state.furniture.find((f) => f.id === emp.deskId)
  if (e.targetEmployeeId) {
    const other = state.employees.find((x) => x.id === e.targetEmployeeId)
    const d = other && deskOf(other)
    if (d) return { x: d.x * TILE + TILE * 1.3, y: d.y * TILE + TILE * 1.4 }
  }
  const desk = deskOf(e)
  if (e.activity !== 'idle' || !desk) {
    s.wander = null
    if (desk) return { x: desk.x * TILE + TILE / 2, y: desk.y * TILE + TILE * 1.3 }
    return { x: TILE * 1.5 + (state.employees.indexOf(e) % 8) * TILE, y: H - TILE * 0.8 }
  }
  // Idle employees sometimes stroll to a coffee machine or sofa.
  if (now > s.wanderUntil) {
    const spots = state.furniture.filter((f) => f.kind === 'coffee' || f.kind === 'sofa')
    if (!s.wander && spots.length && Math.random() < 0.35) {
      const f = spots[Math.floor(Math.random() * spots.length)]
      s.wander = { x: f.x * TILE + TILE / 2 + (Math.random() * 30 - 15), y: f.y * TILE + TILE * 1.3 }
    } else s.wander = null
    s.wanderUntil = now + 8000 + Math.random() * 12000
  }
  return s.wander ?? { x: desk.x * TILE + TILE / 2, y: desk.y * TILE + TILE * 1.3 }
}

export default function Office(): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const app = new Application()
    let destroyed = false
    const sprites = new Map<string, EmpSprite>()
    let lastFurniture: Furniture[] | null = null
    let lastSelectedFurniture: string | null = null
    const furnitureLayer = new Container()
    const ghost = new Graphics()
    const people = new Container()
    let drag: { id: string; moved: boolean } | null = null

    void app.init({ width: W, height: H, background: 0x1d1f27, antialias: true, resolution: window.devicePixelRatio || 1, autoDensity: true }).then(() => {
      if (destroyed) {
        app.destroy(true)
        return
      }
      hostRef.current?.appendChild(app.canvas)
      const floor = new Graphics()
      drawFloor(floor)
      app.stage.addChild(floor, furnitureLayer, ghost, people)
      people.sortableChildren = true
      app.stage.eventMode = 'static'
      app.stage.hitArea = app.screen

      const tileAt = (ev: FederatedPointerEvent): { x: number; y: number } => ({
        x: Math.floor(ev.global.x / TILE),
        y: Math.floor(ev.global.y / TILE)
      })

      app.stage.on('pointermove', (ev: FederatedPointerEvent) => {
        const ui = useUi.getState()
        const { x, y } = tileAt(ev)
        ghost.clear()
        if (ui.tool.mode === 'place' || drag) {
          const ok = y >= 1 && !ui.game?.furniture.some((f) => f.x === x && f.y === y && f.id !== drag?.id)
          ghost.rect(x * TILE, y * TILE, TILE, TILE).fill({ color: ok ? 0x34c759 : 0xff3b30, alpha: 0.35 })
          if (drag) drag.moved = true
        }
      })

      app.stage.on('pointerdown', (ev: FederatedPointerEvent) => {
        const ui = useUi.getState()
        const game = ui.game
        if (!game) return
        const { x, y } = tileAt(ev)
        if (ui.tool.mode === 'place') {
          void act(() => window.api.buyFurniture((ui.tool as { kind: FurnitureKind }).kind, x, y))
          return
        }
        const f = game.furniture.find((ff) => ff.x === x && ff.y === y)
        if (f) {
          // Selected employee + click on a desk = seat them there.
          if (f.kind === 'desk' && ui.selectedEmployeeId) {
            void act(() => window.api.assignDesk(ui.selectedEmployeeId!, f.id))
            ui.notify('자리를 배정했습니다.')
            ui.set({ selectedEmployeeId: null })
            return
          }
          ui.set({ selectedFurnitureId: f.id, selectedEmployeeId: null })
          drag = { id: f.id, moved: false }
        } else {
          ui.set({ selectedFurnitureId: null, selectedEmployeeId: null })
        }
      })

      const endDrag = (ev: FederatedPointerEvent): void => {
        if (drag?.moved) {
          const { x, y } = tileAt(ev)
          const id = drag.id
          void act(() => window.api.moveFurniture(id, x, y))
        }
        drag = null
        ghost.clear()
      }
      app.stage.on('pointerup', endDrag)
      app.stage.on('pointerupoutside', endDrag)

      app.ticker.add((ticker) => {
        const ui = useUi.getState()
        const game = ui.game
        if (!game) return
        const now = performance.now()

        if (game.furniture !== lastFurniture || ui.selectedFurnitureId !== lastSelectedFurniture) {
          lastFurniture = game.furniture
          lastSelectedFurniture = ui.selectedFurnitureId
          furnitureLayer.removeChildren().forEach((c) => c.destroy({ children: true }))
          for (const f of game.furniture) furnitureLayer.addChild(furnitureView(f, f.id === ui.selectedFurnitureId))
        }

        const alive = new Set(game.employees.map((e) => e.id))
        for (const [id, s] of sprites) {
          if (!alive.has(id)) {
            s.root.destroy({ children: true })
            sprites.delete(id)
          }
        }
        for (const e of game.employees) {
          let s = sprites.get(e.id)
          if (!s) {
            s = makeEmployee(e)
            sprites.set(e.id, s)
            people.addChild(s.root)
          }
          const target = homeOf(e, game, s, now)
          const dx = target.x - s.pos.x
          const dy = target.y - s.pos.y
          const dist = Math.hypot(dx, dy)
          const speed = 2.2 * ticker.deltaTime
          if (dist > speed) {
            s.pos.x += (dx / dist) * speed
            s.pos.y += (dy / dist) * speed
          } else {
            s.pos.x = target.x
            s.pos.y = target.y
          }
          const walking = dist > speed
          s.root.position.set(s.pos.x, s.pos.y + (walking ? Math.abs(Math.sin(now / 90)) * -2 : 0))
          s.root.zIndex = s.pos.y
          drawBody(s, e, now, ui.selectedEmployeeId === e.id)
          if (s.name.text !== e.name) s.name.text = e.name
          const text = e.bubble ? (e.bubble.length > 60 ? '…' + e.bubble.slice(-60) : e.bubble) : ''
          if (s.bubble.text !== text) {
            s.bubble.text = text
            s.bubbleBg.clear()
            if (text) {
              const b = s.bubble.getLocalBounds()
              s.bubbleBg
                .roundRect(b.x - 6, s.bubble.y - s.bubble.height - 4, s.bubble.width + 12, s.bubble.height + 8, 8)
                .fill({ color: 0xffffff, alpha: 0.95 })
                .stroke({ color: 0x1d1f27, width: 1, alpha: 0.3 })
            }
          }
        }
      })
    })

    return () => {
      destroyed = true
      try {
        app.destroy(true, { children: true })
      } catch {
        /* init not finished yet */
      }
    }
  }, [])

  return <div className="office" ref={hostRef} />
}

export function furnitureLabel(kind: FurnitureKind): string {
  return FURNITURE.find((f) => f.kind === kind)?.label ?? kind
}
export { ICON as FURNITURE_ICON }
