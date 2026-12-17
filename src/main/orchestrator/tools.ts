import { promises as fs } from 'fs'
import { join, resolve, relative, isAbsolute, dirname } from 'path'
import type { ToolDef } from '../providers/types'

/** Resolve a model-supplied path inside root, refusing anything that escapes it. */
export function safePath(root: string, p: string): string {
  const full = resolve(root, p)
  const rel = relative(root, full)
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`프로젝트 폴더 밖의 경로는 쓸 수 없습니다: ${p}`)
  return full
}

export async function listFiles(root: string, dir = ''): Promise<string[]> {
  const out: string[] = []
  let entries: import('fs').Dirent[]
  try {
    entries = await fs.readdir(join(root, dir), { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    const rel = dir ? `${dir}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...(await listFiles(root, rel)))
    else out.push(rel)
  }
  return out
}

const MAX_READ = 60_000

export function fileTools(root: string, opts: { canRead: boolean; onWrite(path: string): void }): ToolDef[] {
  const tools: ToolDef[] = [
    {
      name: 'write_file',
      description: '프로젝트 폴더 안에 텍스트 파일을 만들거나 덮어쓴다. 결과물(문서, 코드, 원고 등)은 반드시 이 도구로 저장한다.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '프로젝트 폴더 기준 상대 경로, 예: docs/plan.md' },
          contents: { type: 'string', description: '파일 전체 내용' }
        },
        required: ['path', 'contents']
      },
      async run(input) {
        const path = String(input.path)
        const full = safePath(root, path)
        await fs.mkdir(dirname(full), { recursive: true })
        await fs.writeFile(full, String(input.contents), 'utf8')
        opts.onWrite(path)
        return `저장함: ${path} (${String(input.contents).length}자)`
      }
    },
    {
      name: 'list_files',
      description: '프로젝트 폴더에 있는 파일 목록을 본다.',
      parameters: { type: 'object', properties: {}, required: [] },
      async run() {
        const files = await listFiles(root)
        return files.length ? files.join('\n') : '(비어 있음)'
      }
    }
  ]
  if (opts.canRead) {
    tools.push({
      name: 'read_file',
      description: '프로젝트 폴더의 파일 내용을 읽는다 (동료가 만든 결과물 확인용).',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: '프로젝트 폴더 기준 상대 경로' } },
        required: ['path']
      },
      async run(input) {
        const text = await fs.readFile(safePath(root, String(input.path)), 'utf8')
        return text.length > MAX_READ ? text.slice(0, MAX_READ) + '\n...(잘림)' : text
      }
    })
  }
  return tools
}
