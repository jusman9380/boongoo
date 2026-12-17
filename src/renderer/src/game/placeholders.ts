import { Container, Graphics, Text } from 'pixi.js'
import type { FurnitureKind } from '@shared/types'
import { OFFICE_W, OFFICE_H } from '@shared/types'
import { TW, TH, WALL_H, diamond, toScreen } from './iso'

// Procedural stand-ins used until Codex art is in public/art.

export const ICON: Record<FurnitureKind, string> = {
  desk: '🖥️',
  cabinet: '🗄️',
  phone: '☎️',
  globe: '🌐',
  plant: '🪴',
  coffee: '☕',
  whiteboard: '📋',
  sofa: '🛋️'
}

function shade(color: number, f: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 255) * f))
  const g = Math.min(255, Math.round(((color >> 8) & 255) * f))
  const b = Math.min(255, Math.round((color & 255) * f))
  return (r << 16) | (g << 8) | b
}

export function drawFloor(g: Graphics): void {
  for (let y = 0; y < OFFICE_H; y++) {
    for (let x = 0; x < OFFICE_W; x++) {
      g.poly(diamond(x, y)).fill((x + y) % 2 === 0 ? 0xeadfca : 0xe1d3b9)
    }
  }
}

export function drawWalls(g: Graphics): void {
  const right = 0xcfd8e6
  const left = 0xb9c4d6
  // back-right wall along y = 0
  for (let x = 0; x < OFFICE_W; x++) {
    const a = toScreen(x, 0)
    const b = toScreen(x + 1, 0)
    g.poly([a.x, a.y, b.x, b.y, b.x, b.y - WALL_H, a.x, a.y - WALL_H]).fill(x % 2 ? right : shade(right, 0.97))
    if (x % 5 === 2) {
      g.poly([a.x + 6, a.y - 30, b.x + 26, b.y - 30 + 10, b.x + 26, b.y - 76 + 10, a.x + 6, a.y - 76]).fill(0x9fd3f0)
    }
  }
  // back-left wall along x = 0
  for (let y = 0; y < OFFICE_H; y++) {
    const a = toScreen(0, y)
    const b = toScreen(0, y + 1)
    g.poly([a.x, a.y, b.x, b.y, b.x, b.y - WALL_H, a.x, a.y - WALL_H]).fill(y % 2 ? left : shade(left, 0.97))
  }
  const top = toScreen(0, 0)
  g.rect(top.x - 2, top.y - WALL_H, 4, WALL_H).fill(0x8d99ad)
  // skirting
  const r0 = toScreen(0, 0)
  const r1 = toScreen(OFFICE_W, 0)
  const l1 = toScreen(0, OFFICE_H)
  g.moveTo(l1.x, l1.y).lineTo(r0.x, r0.y).lineTo(r1.x, r1.y).stroke({ color: 0x6f7a8f, width: 3 })
}

const BOX: Record<FurnitureKind, { color: number; h: number; s: number }> = {
  desk: { color: 0xb07a4f, h: 16, s: 0.9 },
  cabinet: { color: 0x8a94a8, h: 40, s: 0.6 },
  phone: { color: 0xd8c08a, h: 18, s: 0.45 },
  globe: { color: 0x5c8fd6, h: 30, s: 0.5 },
  plant: { color: 0xa4764b, h: 14, s: 0.4 },
  coffee: { color: 0x6b4f3a, h: 34, s: 0.55 },
  whiteboard: { color: 0xf0f0f0, h: 46, s: 0.7 },
  sofa: { color: 0xc06666, h: 18, s: 0.9 }
}

/** An isometric box standing on the tile, centred at (0,0) = tile centre. */
export function furniturePlaceholder(kind: FurnitureKind): Container {
  const c = new Container()
  const { color, h, s } = BOX[kind]
  const hw = (TW / 2) * s
  const hh = (TH / 2) * s
  const g = new Graphics()
  g.ellipse(0, 2, hw + 4, hh + 2).fill({ color: 0x000000, alpha: 0.12 })
  g.poly([-hw, 0, 0, hh, 0, hh - h, -hw, -h]).fill(shade(color, 0.8))
  g.poly([0, hh, hw, 0, hw, -h, 0, hh - h]).fill(shade(color, 0.65))
  g.poly([0, -hh - h, hw, -h, 0, hh - h, -hw, -h]).fill(color)
  if (kind === 'desk') {
    g.roundRect(-10, -h - 26, 22, 16, 2).fill(0x2b2f3a)
    g.rect(0, -h - 10, 2, 6).fill(0x2b2f3a)
  }
  if (kind === 'plant') {
    g.circle(0, -h - 14, 12).fill(0x6fae5a)
    g.circle(-7, -h - 8, 8).fill(0x5d9a4b)
    g.circle(8, -h - 9, 8).fill(0x7cbf66)
  }
  c.addChild(g)
  if (kind !== 'plant') {
    const icon = new Text({ resolution: 3, text: ICON[kind], style: { fontSize: 16 } })
    icon.anchor.set(0.5)
    icon.position.set(0, -h - (kind === 'desk' ? 18 : 4))
    c.addChild(icon)
  }
  return c
}

export type Facing = 'front' | 'back'
export type Pose = 'stand' | 'walk' | 'sit'

/** Chibi stand-in: big head, small body. Feet at (0,0). */
export function drawChibi(g: Graphics, color: number, facing: Facing, pose: Pose, t: number, working: boolean): void {
  g.clear()
  const hair = shade(color, 0.55)
  const skin = 0xffdcc0
  const step = pose === 'walk' ? Math.sin(t / 90) : 0
  const bob = pose === 'walk' ? Math.abs(step) * -2 : working ? Math.sin(t / 110) * 1 : 0
  if (pose !== 'sit') {
    g.ellipse(0, 0, 13, 4).fill({ color: 0x000000, alpha: 0.18 })
    // legs
    g.roundRect(-7 + step * 2, -12, 6, 12, 3).fill(0x3e4a66)
    g.roundRect(1 - step * 2, -12, 6, 12, 3).fill(0x3e4a66)
  }
  const by = (pose === 'sit' ? -14 : -10) + bob
  // body
  g.roundRect(-10, by - 16, 20, 18, 7).fill(color)
  // arms
  const swing = pose === 'walk' ? step * 3 : working ? Math.sin(t / 70) * 2 : 0
  g.roundRect(-14, by - 14 + swing, 5, 12, 3).fill(shade(color, 0.85))
  g.roundRect(9, by - 14 - swing, 5, 12, 3).fill(shade(color, 0.85))
  // head
  const hy = by - 32
  g.circle(0, hy, 17).fill(skin)
  if (facing === 'front') {
    g.ellipse(0, hy - 9, 18, 11).fill(hair) // fringe
    g.ellipse(-15, hy - 1, 5, 10).fill(hair)
    g.ellipse(15, hy - 1, 5, 10).fill(hair)
    g.ellipse(-6, hy + 3, 3, 4.5).fill(0x2a2233)
    g.ellipse(6, hy + 3, 3, 4.5).fill(0x2a2233)
    g.circle(-5, hy + 1.5, 1.2).fill(0xffffff)
    g.circle(7, hy + 1.5, 1.2).fill(0xffffff)
    g.ellipse(-10, hy + 9, 3, 1.6).fill({ color: 0xff8a8a, alpha: 0.6 })
    g.ellipse(10, hy + 9, 3, 1.6).fill({ color: 0xff8a8a, alpha: 0.6 })
    g.moveTo(-2, hy + 10).quadraticCurveTo(0, hy + 12, 2, hy + 10).stroke({ color: 0x8a4b4b, width: 1.2 })
  } else {
    g.circle(0, hy - 1, 17.5).fill(hair)
  }
}

export const CHAR_HEIGHT = 62 // head top above feet, for bubbles and name tags
