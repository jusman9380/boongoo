import type { Provider, RunRequest, RunResult } from './types'

// Scripted stand-in used when AIOT_DEMO=1: lets you watch the whole pipeline
// (plan → work → review → report) without API keys or cost.

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new Error('중단됨'))
    }, { once: true })
  })
}

async function say(req: RunRequest, text: string): Promise<string> {
  for (const chunk of text.match(/.{1,6}/gs) ?? []) {
    await sleep(40, req.signal)
    req.onText(chunk)
  }
  return text
}

export const demoProvider: Provider = {
  id: 'anthropic',
  async run(req: RunRequest): Promise<RunResult> {
    let text: string
    if (req.prompt.includes('{"tasks"')) {
      const ids = [...req.prompt.matchAll(/- id: ([0-9a-f-]{36})/g)].map((m) => m[1])
      const a = ids[1] ?? ids[0]
      const b = ids[0]
      text = await say(req, '계획을 세웠습니다.\n```json\n' + JSON.stringify({
        tasks: [
          { title: '기획안 작성', description: 'plan.md에 구성 정리', assigneeId: b, reviewerId: null },
          { title: '본문 작성', description: 'draft.md에 본문 작성', assigneeId: a, reviewerId: b }
        ]
      }) + '\n```')
    } else if (req.prompt.includes('"approved"')) {
      text = await say(req, '```json\n{"approved": true, "feedback": "구성이 깔끔합니다."}\n```')
    } else if (req.prompt.includes('보고 메일')) {
      text = await say(req, '# 프로젝트 완료 보고\n\n- plan.md: 기획안\n- draft.md: 본문\n\n다음 제안: 이미지 추가')
    } else {
      const write = req.tools.find((t) => t.name === 'write_file')
      const file = req.prompt.includes('draft.md') ? 'draft.md' : 'plan.md'
      if (write) await write.run({ path: file, contents: `# ${file}\n\n데모 결과물입니다.\n` })
      text = await say(req, `${file}를 작성했습니다.`)
    }
    return { text, inputTokens: 1000, outputTokens: 200 }
  },
  async test(): Promise<string> {
    return '데모 모드'
  }
}
