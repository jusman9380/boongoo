import type React from 'react'
import { useEffect, useRef } from 'react'
import 'pixi.js/unsafe-eval'
import { Application, Container, Graphics, Sprite, Text, type FederatedPointerEvent, type Texture } from 'pixi.js'
import type { Employee, Furniture, FurnitureKind, GameState } from '@shared/types'
import { FURNITURE, OFFICE_W, OFFICE_H } from '@shared/types'
import { useUi, act } from '../store'
import { ART_SCALE, WORLD_W, WORLD_H, diamond, inside, toScreen, toTile } from './iso'
import { ANCHOR, framesFor, loadArt, type Art, type CharAnim } from './art'
import { CHAR_HEIGHT, ICON, drawChibi, drawFloor, drawWalls, furniturePlaceholder, type Facing, type Pose } from './placeholders'

export { ICON as FURNITURE_ICON }
export function furnitureLabel(kind: FurnitureKind): string {
  return FURNITURE.find((f) => f.kind === kind)?.label ?? kind
}

const SPEED = 0.045 // tiles per frame at 60 fps

interface Seat {
  x: number
  y: number
  facing: Facing
  flip: boolean
}

/** Where an employee sits at a desk: behind it, facing the camera, if there is room. */
function seatOf(desk: Furniture, furniture: Furniture[]): Seat {
  const blocked = (x: number, y: number): boolean => furniture.some((f) => f.x === x && f.y === y)
  if (desk.y >= 1 && !blocked(desk.x, desk.y - 1)) return { x: desk.x + 0.5, y: desk.y - 0.3, facing: 'front', flip: true }
  return { x: desk.x + 0.5, y: desk.y + 1.3, facing: 'back', flip: false }
}

function depth(x: number, y: number): number {
  return (x + y) * 10
}

function furnitureView(f: Furniture, art: Art): Container {
  const tex = art.furniture.get(f.kind)
  let view: Container
  if (tex) {
    const s = new Sprite(tex)
    s.anchor.set(ANCHOR.furniture[0] / tex.width, ANCHOR.furniture[1] / tex.height)
    s.scale.set(ART_SCALE)
    view = new Container()
    view.addChild(s)
  } else {
    view = furniturePlaceholder(f.kind)
  }
  const p = toScreen(f.x + 0.5, f.y + 0.5)
  view.position.set(p.x, p.y)
  view.zIndex = depth(f.x + 0.5, f.y + 0.5) + 1
  return view
}

interface EmpView {
  body: Container
  sprite: Sprite
  chibi: Graphics
  label: Container
  name: Text
  bubble: Text
  bubbleBg: Graphics
  status: Graphics
  emote: Sprite
  pos: { x: number; y: number }
  facing: Facing
  flip: boolean
  wander: { x: number; y: number } | null
  wanderUntil: number
}

function makeEmployee(e: Employee, start: { x: number; y: number }): EmpView {
  const body = new Container()
  const sprite = new Sprite()
  sprite.anchor.set(ANCHOR.character[0] / 192, ANCHOR.character[1] / 192)
  sprite.scale.set(ART_SCALE)
  const chibi = new Graphics()
  body.addChild(chibi, sprite)
  body.eventMode = 'static'
  body.cursor = 'pointer'
  body.on('pointerdown', (ev: FederatedPointerEvent) => {
    ev.stopPropagation()
    useUi.getState().set({ selectedEmployeeId: e.id, selectedFurnitureId: null, tab: 'staff' })
  })

  const label = new Container()
  const name = new Text({ resolution: 3, text: e.name, style: { fontSize: 11, fill: 0xffffff, fontWeight: '700', stroke: { color: 0x1d1f27, width: 3 } } })
  name.anchor.set(0.5, 0)
  name.position.set(0, 4)
  const status = new Graphics()
  const emote = new Sprite()
  emote.anchor.set(0.5)
  emote.scale.set(ART_SCALE)
  const bubbleBg = new Graphics()
  const bubble = new Text({ resolution: 3, text: '', style: { fontSize: 11, fill: 0x222222, wordWrap: true, wordWrapWidth: 150, breakWords: true } })
  bubble.anchor.set(0.5, 1)
  label.addChild(name, status, emote, bubbleBg, bubble)
  return { body, sprite, chibi, label, name, bubble, bubbleBg, status, emote, pos: { ...start }, facing: 'front', flip: false, wander: null, wanderUntil: 0 }
}

/** Where the employee wants to be right now, and whether they sit there. */
function targetOf(e: Employee, state: GameState, v: EmpView, now: number): { x: number; y: number; seat?: Seat } {
  const desk = state.furniture.find((f) => f.id === e.deskId && f.kind === 'desk')
  if (e.targetEmployeeId) {
    const other = state.employees.find((x) => x.id === e.targetEmployeeId)
    const d = other && state.furniture.find((f) => f.id === other.deskId)
    if (d) {
      const s = seatOf(d, state.furniture)
      return { x: Math.min(OFFICE_W - 0.5, s.x + 1), y: s.y }
    }
  }
  if (!desk) {
    const i = state.employees.indexOf(e)
    return { x: OFFICE_W - 1.5 - (i % 10), y: OFFICE_H - 0.6 }
  }
  const seat = seatOf(desk, state.furniture)
  if (e.activity !== 'idle') {
    v.wander = null
    return { ...seat, seat }
  }
  // Idle employees sometimes stroll over to the coffee machine or the sofa.
  if (now > v.wanderUntil) {
    const spots = state.furniture.filter((f) => f.kind === 'coffee' || f.kind === 'sofa')
    if (!v.wander && spots.length && Math.random() < 0.35) {
      const f = spots[Math.floor(Math.random() * spots.length)]
      v.wander = { x: f.x + 0.5 + (Math.random() * 0.4 - 0.2), y: Math.min(OFFICE_H - 0.5, f.y + 1.4) }
    } else v.wander = null
    v.wanderUntil = now + 8000 + Math.random() * 12000
  }
  return v.wander ?? { ...seat, seat }
}

const STATUS_COLOR: Record<string, number> = { idle: 0x9aa0a6, working: 0x34c759, meeting: 0x5ac8fa, reviewing: 0xaf52de, reporting: 0xff9500 }

export default function Office(): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current!
    const app = new Application()
    let destroyed = false
    let ready = false

    void (async () => {
      await app.init({ resizeTo: host, background: 0x1d1f27, antialias: true, resolution: window.devicePixelRatio || 1, autoDensity: true })
      if (destroyed) {
        app.destroy(true)
        return
      }
      ready = true
      host.appendChild(app.canvas)
      const art = await loadArt()

      const world = new Container()
      const floor = new Container()
      const marks = new Graphics()
      const objects = new Container()
      objects.sortableChildren = true
      const overlay = new Container()
      world.addChild(floor, marks, objects, overlay)
      app.stage.addChild(world)

      // Floor and walls: Codex art if present, otherwise procedural.
      const walls = new Graphics()
      drawWalls(walls)
      if (art.wallLeft || art.wallRight) {
        walls.clear()
        for (let x = 0; x < OFFICE_W && art.wallRight; x++) {
          const s = new Sprite(art.wallRight)
          s.anchor.set(ANCHOR.wall[0] / art.wallRight.width, ANCHOR.wall[1] / art.wallRight.height)
          s.scale.set(ART_SCALE)
          const p = toScreen(x, 0)
          s.position.set(p.x, p.y)
          floor.addChild(s)
        }
        for (let y = 0; y < OFFICE_H && art.wallLeft; y++) {
          const s = new Sprite(art.wallLeft)
          s.anchor.set((art.wallLeft.width - ANCHOR.wall[0]) / art.wallLeft.width, ANCHOR.wall[1] / art.wallLeft.height)
          s.scale.set(ART_SCALE)
          const p = toScreen(0, y)
          s.position.set(p.x, p.y)
          floor.addChild(s)
        }
      }
      if (art.floor) {
        for (let y = 0; y < OFFICE_H; y++) {
          for (let x = 0; x < OFFICE_W; x++) {
            const s = new Sprite(art.floor)
            s.anchor.set(ANCHOR.floor[0] / art.floor.width, ANCHOR.floor[1] / art.floor.height)
            s.scale.set(ART_SCALE)
            const p = toScreen(x + 0.5, y + 0.5)
            s.position.set(p.x, p.y)
            floor.addChild(s)
          }
        }
      } else {
        const g = new Graphics()
        drawFloor(g)
        floor.addChild(g)
      }
      floor.addChildAt(walls, 0)

      // Fit the office into the available space.
      const fit = (): void => {
        const s = Math.min(app.screen.width / WORLD_W, app.screen.height / WORLD_H)
        world.scale.set(s)
        world.position.set((app.screen.width - WORLD_W * s) / 2, (app.screen.height - WORLD_H * s) / 2)
      }
      fit()
      app.renderer.on('resize', fit)

      app.stage.eventMode = 'static'
      app.stage.hitArea = app.screen
      const tileAt = (ev: FederatedPointerEvent): { x: number; y: number } => {
        const p = ev.getLocalPosition(world)
        return toTile(p.x, p.y)
      }

      let hover: { x: number; y: number } | null = null
      let drag: { id: string; moved: boolean } | null = null

      app.stage.on('pointermove', (ev: FederatedPointerEvent) => {
        hover = tileAt(ev)
        if (drag) drag.moved = true
      })
      app.stage.on('pointerleave', () => {
        hover = null
      })

      app.stage.on('pointerdown', (ev: FederatedPointerEvent) => {
        const ui = useUi.getState()
        const game = ui.game
        if (!game) return
        const { x, y } = tileAt(ev)
        if (!inside(x, y)) return
        if (ui.tool.mode === 'place') {
          const kind = ui.tool.kind
          void act(() => window.api.buyFurniture(kind, x, y))
          return
        }
        const f = game.furniture.find((ff) => ff.x === x && ff.y === y)
        if (f) {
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
          const f = useUi.getState().game?.furniture.find((ff) => ff.id === id)
          if (f && (f.x !== x || f.y !== y)) void act(() => window.api.moveFurniture(id, x, y))
        }
        drag = null
      }
      app.stage.on('pointerup', endDrag)
      app.stage.on('pointerupoutside', endDrag)

      const furnitureViews = new Map<string, { view: Container; ref: Furniture }>()
      const people = new Map<string, EmpView>()

      app.ticker.add((ticker) => {
        const ui = useUi.getState()
        const game = ui.game
        if (!game) return
        const now = performance.now()

        // Furniture: rebuild views whose data changed.
        const alive = new Set<string>()
        for (const f of game.furniture) {
          alive.add(f.id)
          const cur = furnitureViews.get(f.id)
          if (cur && cur.ref.x === f.x && cur.ref.y === f.y && cur.ref.kind === f.kind) continue
          cur?.view.destroy({ children: true })
          const view = furnitureView(f, art)
          objects.addChild(view)
          furnitureViews.set(f.id, { view, ref: { ...f } })
        }
        for (const [id, v] of furnitureViews) {
          if (!alive.has(id)) {
            v.view.destroy({ children: true })
            furnitureViews.delete(id)
          }
        }

        // Tile highlights: selection, placement ghost, drag target.
        marks.clear()
        const sel = game.furniture.find((f) => f.id === ui.selectedFurnitureId)
        if (sel) marks.poly(diamond(sel.x, sel.y)).stroke({ color: 0xffd34d, width: 3 })
        if (hover && inside(hover.x, hover.y) && (ui.tool.mode === 'place' || drag?.moved)) {
          const taken = game.furniture.some((f) => f.x === hover!.x && f.y === hover!.y && f.id !== drag?.id)
          marks.poly(diamond(hover.x, hover.y)).fill({ color: taken ? 0xff3b30 : 0x34c759, alpha: 0.4 })
        }

        // Employees
        const aliveEmp = new Set(game.employees.map((e) => e.id))
        for (const [id, v] of people) {
          if (!aliveEmp.has(id)) {
            v.body.destroy({ children: true })
            v.label.destroy({ children: true })
            people.delete(id)
          }
        }
        for (const e of game.employees) {
          let v = people.get(e.id)
          if (!v) {
            v = makeEmployee(e, { x: OFFICE_W - 1.5, y: OFFICE_H - 0.5 })
            people.set(e.id, v)
            objects.addChild(v.body)
            overlay.addChild(v.label)
          }
          const target = targetOf(e, game, v, now)

          // Walk along the grid axes: x first, then y.
          const step = SPEED * ticker.deltaTime
          const dx = target.x - v.pos.x
          const dy = target.y - v.pos.y
          let moving = false
          if (Math.abs(dx) > 0.01) {
            v.pos.x += Math.sign(dx) * Math.min(step, Math.abs(dx))
            v.facing = dx > 0 ? 'front' : 'back'
            v.flip = dx < 0
            moving = true
          } else if (Math.abs(dy) > 0.01) {
            v.pos.x = target.x
            v.pos.y += Math.sign(dy) * Math.min(step, Math.abs(dy))
            v.facing = dy > 0 ? 'front' : 'back'
            v.flip = dy > 0
            moving = true
          } else {
            v.pos.x = target.x
            v.pos.y = target.y
          }
          const seated = !moving && Boolean(target.seat)
          if (seated) {
            v.facing = target.seat!.facing
            v.flip = target.seat!.flip
          } else if (!moving && e.targetEmployeeId) {
            v.facing = 'back'
            v.flip = true // face the colleague on the left
          }
          const working = e.activity === 'working' || e.activity === 'reviewing'
          const pose: Pose = moving ? 'walk' : seated && v.facing === 'front' ? 'sit' : 'stand'

          const p = toScreen(v.pos.x, v.pos.y)
          v.body.position.set(p.x, p.y)
          v.body.zIndex = depth(v.pos.x, v.pos.y) + (seated && v.facing === 'back' ? 2 : 0)

          // Codex art if this provider (or 'default') has it, otherwise the chibi stand-in.
          const set = art.characters.get(e.provider) ?? art.characters.get('default')
          const anim: CharAnim = pose === 'sit' ? 'front_sit' : `${v.facing}_${moving ? 'walk' : 'idle'}`
          const picked = framesFor(set, anim)
          if (picked) {
            const fps = moving ? 8 : pose === 'sit' && working ? 4 : 2
            const frame = picked.frames[Math.floor((now / 1000) * fps) % picked.frames.length]
            v.sprite.texture = frame as Texture
            v.sprite.visible = true
            v.chibi.visible = false
            v.sprite.scale.x = (v.flip ? -1 : 1) * ART_SCALE
            // Bob a little when only a still frame exists.
            v.sprite.y = picked.exact || picked.frames.length > 1 ? 0 : moving ? -Math.abs(Math.sin(now / 90)) * 2 : 0
          } else {
            v.sprite.visible = false
            v.chibi.visible = true
            drawChibi(v.chibi, e.color, v.facing, pose, now, working)
            v.chibi.scale.x = v.flip ? -1 : 1
          }
          if (ui.selectedEmployeeId === e.id && v.chibi.visible) v.chibi.ellipse(0, 0, 18, 7).stroke({ color: 0xffd34d, width: 2 })

          // Name tag under the feet; status and speech bubble over the head.
          const headY = -CHAR_HEIGHT - (pose === 'sit' ? 0 : 4)
          v.label.position.set(p.x, p.y)
          if (v.name.text !== e.name) v.name.text = e.name
          v.name.style.fill = ui.selectedEmployeeId === e.id ? 0xffd34d : 0xffffff
          const emoteTex = art.emotes.get(e.activity)
          v.emote.visible = Boolean(emoteTex) && e.activity !== 'idle'
          if (emoteTex) {
            v.emote.texture = emoteTex
            v.emote.position.set(16, headY - 6 + Math.sin(now / 300) * 2)
          }
          v.status.clear()
          if (!v.emote.visible) v.status.circle(14, headY + 2, 4).fill(STATUS_COLOR[e.activity] ?? 0x9aa0a6)
          const text = e.bubble ? (e.bubble.length > 60 ? '…' + e.bubble.slice(-60) : e.bubble) : ''
          v.bubble.position.set(0, headY - 8)
          if (v.bubble.text !== text) {
            v.bubble.text = text
            v.bubbleBg.clear()
            if (text) {
              const w = v.bubble.width + 12
              const h = v.bubble.height + 8
              v.bubbleBg
                .roundRect(-w / 2, headY - 8 - h + 4, w, h, 8)
                .fill({ color: 0xffffff, alpha: 0.95 })
                .stroke({ color: 0x1d1f27, width: 1, alpha: 0.3 })
              v.bubbleBg.poly([-5, headY - 4, 5, headY - 4, 0, headY + 2]).fill({ color: 0xffffff, alpha: 0.95 })
            }
          }
        }
      })
    })()

    return () => {
      destroyed = true
      if (ready) app.destroy(true, { children: true })
    }
  }, [])

  return <div className="office" ref={hostRef} />
}

