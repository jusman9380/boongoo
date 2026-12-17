import { Assets, Texture } from 'pixi.js'

// Art made by Codex lives in src/renderer/public/art and is listed in art/manifest.json
// (regenerate with `npm run art:scan`). Anything missing falls back to procedural placeholders.

export type CharAnim = 'front_idle' | 'front_walk' | 'back_idle' | 'back_walk' | 'front_sit'

export interface ArtManifest {
  tiles: { floor?: string; wall_left?: string; wall_right?: string }
  furniture: Record<string, string>
  characters: Record<string, Partial<Record<CharAnim, string[]>>>
  emotes: Record<string, string>
}

export interface Art {
  floor: Texture | null
  wallLeft: Texture | null
  wallRight: Texture | null
  furniture: Map<string, Texture>
  characters: Map<string, Partial<Record<CharAnim, Texture[]>>>
  emotes: Map<string, Texture>
}

// Anchor points, in pixels of the 2x source image. See docs/ART_BRIEF.md.
export const ANCHOR = {
  floor: [64, 32],
  wall: [0, 192], // wall_right; wall_left is mirrored: [64, 192]
  furniture: [128, 192],
  character: [96, 176],
  emote: [32, 32]
} as const

const base = (): string => new URL('art/', document.baseURI).href

async function load(file: string | undefined): Promise<Texture | null> {
  if (!file) return null
  try {
    return await Assets.load<Texture>(base() + file)
  } catch (err) {
    console.warn('art missing', file, err)
    return null
  }
}

export async function loadArt(): Promise<Art> {
  const art: Art = { floor: null, wallLeft: null, wallRight: null, furniture: new Map(), characters: new Map(), emotes: new Map() }
  let manifest: ArtManifest
  try {
    const res = await fetch(base() + 'manifest.json')
    manifest = (await res.json()) as ArtManifest
  } catch {
    return art
  }
  art.floor = await load(manifest.tiles?.floor)
  art.wallLeft = await load(manifest.tiles?.wall_left)
  art.wallRight = await load(manifest.tiles?.wall_right)
  for (const [kind, file] of Object.entries(manifest.furniture ?? {})) {
    const t = await load(file)
    if (t) art.furniture.set(kind, t)
  }
  for (const [id, anims] of Object.entries(manifest.characters ?? {})) {
    const set: Partial<Record<CharAnim, Texture[]>> = {}
    for (const [anim, files] of Object.entries(anims ?? {})) {
      const frames = (await Promise.all((files ?? []).map(load))).filter((t): t is Texture => Boolean(t))
      if (frames.length) set[anim as CharAnim] = frames
    }
    if (Object.keys(set).length) art.characters.set(id, set)
  }
  for (const [name, file] of Object.entries(manifest.emotes ?? {})) {
    const t = await load(file)
    if (t) art.emotes.set(name, t)
  }
  return art
}

/** Pick frames for an animation, falling back to the closest one that exists. */
export function framesFor(set: Partial<Record<CharAnim, Texture[]>> | undefined, anim: CharAnim): { frames: Texture[]; exact: boolean } | null {
  if (!set) return null
  if (set[anim]) return { frames: set[anim]!, exact: true }
  const back = anim.startsWith('back')
  const order: CharAnim[] = back ? ['back_idle', 'front_idle'] : anim === 'front_sit' ? ['front_idle'] : ['front_idle', 'back_idle']
  for (const a of order) if (set[a]) return { frames: set[a]!, exact: false }
  return null
}
