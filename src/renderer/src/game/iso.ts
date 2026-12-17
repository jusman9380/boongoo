import { OFFICE_W, OFFICE_H } from '@shared/types'

// 2:1 isometric projection. Art is drawn at 2x and displayed at half size.
export const TW = 64 // tile width on screen
export const TH = 32 // tile height on screen
export const WALL_H = 96 // wall height on screen
export const ART_SCALE = 0.5
const MARGIN = 24

export const ORIGIN_X = OFFICE_H * (TW / 2) + MARGIN
export const ORIGIN_Y = WALL_H + MARGIN
export const WORLD_W = (OFFICE_W + OFFICE_H) * (TW / 2) + MARGIN * 2
export const WORLD_H = (OFFICE_W + OFFICE_H) * (TH / 2) + WALL_H + MARGIN * 2

/** Screen position of a point in tile space (tile corner = integer coords). */
export function toScreen(x: number, y: number): { x: number; y: number } {
  return { x: ORIGIN_X + (x - y) * (TW / 2), y: ORIGIN_Y + (x + y) * (TH / 2) }
}

/** Tile containing a screen point (in world coordinates). */
export function toTile(sx: number, sy: number): { x: number; y: number } {
  const a = (sx - ORIGIN_X) / (TW / 2)
  const b = (sy - ORIGIN_Y) / (TH / 2)
  return { x: Math.floor((a + b) / 2), y: Math.floor((b - a) / 2) }
}

export function inside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < OFFICE_W && y < OFFICE_H
}

/** Points of the floor diamond of tile (x, y). */
export function diamond(x: number, y: number): number[] {
  const t = toScreen(x, y)
  const r = toScreen(x + 1, y)
  const b = toScreen(x + 1, y + 1)
  const l = toScreen(x, y + 1)
  return [t.x, t.y, r.x, r.y, b.x, b.y, l.x, l.y]
}
