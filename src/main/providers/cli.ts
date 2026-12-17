import { spawn, execFile } from 'child_process'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'
import type { Provider, RunRequest, RunResult } from './types'

// CLI employees run the user's own installed and logged-in CLI in the project folder.
// The app never signs in on the user's behalf.

const isWin = process.platform === 'win32'

export function findCli(cmd: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(isWin ? 'where' : 'which', [cmd], (err, stdout) => {
      if (err) return resolve(null)
      const lines = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      // On Windows `where` also lists extensionless shell scripts that cmd cannot run.
      const pick = isWin ? lines.find((l) => /\.(cmd|exe|bat)$/i.test(l)) : lines[0]
      resolve(pick ?? null)
    })
  })
}

interface SpawnOpts {
  cmd: string
  args: string[]
  stdin: string
  cwd: string
  signal: AbortSignal
  onLine(line: string): void
}

function runProcess(o: SpawnOpts): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve, reject) => {
    // Prompt goes through stdin so no user text is ever placed on a shell command line.
    const child = spawn(isWin && o.cmd.includes(' ') ? `"${o.cmd}"` : o.cmd, o.args, { cwd: o.cwd, shell: isWin, windowsHide: true })
    let buf = ''
    let stderr = ''
    const onAbort = (): void => {
      child.kill()
    }
    o.signal.addEventListener('abort', onAbort, { once: true })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      buf += chunk
      let idx: number
      while ((idx = buf.indexOf('\n')) >= 0) {
        o.onLine(buf.slice(0, idx))
        buf = buf.slice(idx + 1)
      }
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (c: string) => {
      stderr = (stderr + c).slice(-4000)
    })
    child.on('error', (err) => {
      o.signal.removeEventListener('abort', onAbort)
      reject(err)
    })
    child.on('close', (code) => {
      o.signal.removeEventListener('abort', onAbort)
      if (buf) o.onLine(buf)
      if (o.signal.aborted) reject(new Error('중단됨'))
      else resolve({ code: code ?? 0, stderr })
    })
    child.stdin.end(o.stdin)
  })
}

function fullPrompt(req: RunRequest): string {
  return `${req.system}\n\n---\n\n${req.prompt}\n\n(작업 폴더: 현재 디렉터리. 결과물은 이 폴더 안에 파일로 저장하고, 마지막에 한 일을 요약해서 답해라.)`
}

export const claudeCodeProvider: Provider = {
  id: 'claude-code',
  async run(req: RunRequest): Promise<RunResult> {
    const cmd = await findCli('claude')
    if (!cmd) throw new Error('claude 명령을 찾을 수 없습니다. Claude Code를 설치하고 로그인하세요.')
    let text = ''
    let finalText = ''
    let cost: number | undefined
    let inputTokens = 0
    let outputTokens = 0
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--max-turns', String(req.maxTurns * 3)]
    if (req.model && req.model !== 'default') args.push('--model', req.model)
    const { code, stderr } = await runProcess({
      cmd,
      args,
      stdin: fullPrompt(req),
      cwd: req.cwd,
      signal: req.signal,
      onLine(line) {
        let ev: { type?: string; message?: { content?: { type: string; text?: string }[] }; result?: string; total_cost_usd?: number; usage?: { input_tokens?: number; output_tokens?: number } }
        try {
          ev = JSON.parse(line)
        } catch {
          return
        }
        if (ev.type === 'assistant') {
          for (const block of ev.message?.content ?? []) {
            if (block.type === 'text' && block.text) {
              text += block.text + '\n'
              req.onText(block.text + '\n')
            }
          }
        } else if (ev.type === 'result') {
          finalText = ev.result ?? ''
          cost = ev.total_cost_usd
          inputTokens = ev.usage?.input_tokens ?? 0
          outputTokens = ev.usage?.output_tokens ?? 0
        }
      }
    })
    if (code !== 0 && !finalText) throw new Error(`Claude Code 종료 코드 ${code}: ${stderr.trim()}`)
    return { text: finalText || text, inputTokens, outputTokens, costUsd: cost }
  },
  async test(): Promise<string> {
    const cmd = await findCli('claude')
    return cmd ? `설치됨: ${cmd}` : 'claude 명령을 찾을 수 없음'
  }
}

export const codexProvider: Provider = {
  id: 'codex',
  async run(req: RunRequest): Promise<RunResult> {
    const cmd = await findCli('codex')
    if (!cmd) throw new Error('codex 명령을 찾을 수 없습니다. Codex CLI를 설치하고 로그인하세요.')
    const outFile = join(tmpdir(), `codex-${randomUUID()}.txt`)
    let text = ''
    const args = ['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '--output-last-message', outFile]
    if (req.model && req.model !== 'default') args.push('--model', req.model)
    args.push('-') // read prompt from stdin
    const { code, stderr } = await runProcess({
      cmd,
      args,
      stdin: fullPrompt(req),
      cwd: req.cwd,
      signal: req.signal,
      onLine(line) {
        text += line + '\n'
        req.onText(line + '\n')
      }
    })
    let final = ''
    try {
      final = await fs.readFile(outFile, 'utf8')
      await fs.unlink(outFile)
    } catch {
      /* no last-message file */
    }
    if (code !== 0 && !final) throw new Error(`Codex 종료 코드 ${code}: ${stderr.trim()}`)
    return { text: final || text, inputTokens: 0, outputTokens: 0, costUsd: 0 }
  },
  async test(): Promise<string> {
    const cmd = await findCli('codex')
    return cmd ? `설치됨: ${cmd}` : 'codex 명령을 찾을 수 없음'
  }
}
