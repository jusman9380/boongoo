// Scans src/renderer/public/art, checks image sizes against docs/ART_BRIEF.md,
// and writes art/manifest.json so the game picks up every image present.
// Usage: npm run art:scan
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'fs'
import { join, relative } from 'path'

const ROOT = new URL('../src/renderer/public/art/', import.meta.url).pathname
const SIZES = { tiles: { floor: [128, 64], wall_left: [64, 224], wall_right: [64, 224] }, furniture: [256, 256], characters: [192, 192], emotes: [64, 64] }
const FURNITURE = ['desk', 'cabinet', 'phone', 'globe', 'plant', 'coffee', 'whiteboard', 'sofa']
const CHARACTERS = ['anthropic', 'openai', 'gemini', 'xai', 'claude-code', 'codex', 'default']
const ANIMS = ['front_idle', 'front_walk', 'back_idle', 'back_walk', 'front_sit']
const EMOTES = ['working', 'meeting', 'reviewing', 'reporting']

const problems = []
const manifest = { tiles: {}, furniture: {}, characters: {}, emotes: {} }

function png(file) {
  const buf = readFileSync(file)
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG 파일이 아님')
  const colorType = buf[25]
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), alpha: colorType === 6 || colorType === 4 }
}

function check(file, [w, h]) {
  const rel = relative(ROOT, file)
  try {
    const info = png(file)
    if (info.w !== w || info.h !== h) problems.push(`${rel}: ${info.w}x${info.h} — ${w}x${h} 이어야 함`)
    if (!info.alpha) problems.push(`${rel}: 투명 배경(알파 채널)이 없음`)
  } catch (err) {
    problems.push(`${rel}: ${err.message}`)
  }
  return rel
}

const list = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.png')).sort() : [])

for (const name of Object.keys(SIZES.tiles)) {
  const f = join(ROOT, 'tiles', `${name}.png`)
  if (existsSync(f)) manifest.tiles[name] = check(f, SIZES.tiles[name])
}
for (const kind of FURNITURE) {
  const f = join(ROOT, 'furniture', `${kind}.png`)
  if (existsSync(f)) manifest.furniture[kind] = check(f, SIZES.furniture)
}
const charRoot = join(ROOT, 'characters')
const charDirs = existsSync(charRoot) ? readdirSync(charRoot).filter((d) => statSync(join(charRoot, d)).isDirectory()) : []
for (const id of charDirs) {
  if (!CHARACTERS.includes(id)) problems.push(`characters/${id}: 알 수 없는 캐릭터 id (${CHARACTERS.join(', ')})`)
  const files = list(join(charRoot, id))
  const anims = {}
  for (const anim of ANIMS) {
    const frames = files.filter((f) => new RegExp(`^${anim}_\\d+\\.png$`).test(f)).sort((a, b) => Number(a.match(/(\d+)\.png$/)[1]) - Number(b.match(/(\d+)\.png$/)[1]))
    if (frames.length) anims[anim] = frames.map((f) => check(join(charRoot, id, f), SIZES.characters))
  }
  for (const f of files) if (!ANIMS.some((a) => new RegExp(`^${a}_\\d+\\.png$`).test(f))) problems.push(`characters/${id}/${f}: 파일 이름 규칙에 맞지 않음`)
  if (!anims.front_idle) problems.push(`characters/${id}: front_idle_0.png 는 반드시 있어야 함`)
  if (Object.keys(anims).length) manifest.characters[id] = anims
}
for (const name of EMOTES) {
  const f = join(ROOT, 'emotes', `${name}.png`)
  if (existsSync(f)) manifest.emotes[name] = check(f, SIZES.emotes)
}

writeFileSync(join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
const count = Object.keys(manifest.tiles).length + Object.keys(manifest.furniture).length + Object.keys(manifest.emotes).length + Object.values(manifest.characters).reduce((n, a) => n + Object.values(a).flat().length, 0)
console.log(`manifest.json 갱신: 이미지 ${count}개`)
if (problems.length) {
  console.log('\n확인 필요:')
  for (const p of problems) console.log(' - ' + p)
  process.exitCode = 1
}
