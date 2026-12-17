import { promises as fs } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { z } from 'zod'
import type { ActivityKind, Employee, Project, StreamEvent, Task } from '@shared/types'
import { ROLES, PROVIDERS, roleLabel } from '@shared/types'
import { store } from '../store'
import { providers } from '../providers'
import type { ToolDef } from '../providers/types'
import { estimateCost } from '../pricing'
import { fileTools, listFiles } from './tools'

type StreamSink = (ev: StreamEvent) => void
let streamSink: StreamSink = () => {}
export function setStreamSink(fn: StreamSink): void {
  streamSink = fn
}

const controllers = new Map<string, AbortController>()
// One job at a time per employee: later jobs wait in line.
const employeeQueue = new Map<string, Promise<unknown>>()

function emp(id: string): Employee {
  const e = store().state.employees.find((x) => x.id === id)
  if (!e) throw new Error('직원을 찾을 수 없습니다 (해고되었을 수 있음).')
  return e
}

function project(id: string): Project {
  const p = store().state.projects.find((x) => x.id === id)
  if (!p) throw new Error('프로젝트를 찾을 수 없습니다.')
  return p
}

function setEmp(id: string, patch: Partial<Employee>): void {
  store().update((s) => {
    const e = s.employees.find((x) => x.id === id)
    if (e) Object.assign(e, patch)
  })
}

function setTask(id: string, patch: Partial<Task>): void {
  store().update((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (t) Object.assign(t, patch)
  })
}

function setProject(id: string, patch: Partial<Project>): void {
  store().update((s) => {
    const p = s.projects.find((x) => x.id === id)
    if (p) Object.assign(p, patch)
  })
}

function hasFurniture(kind: string): boolean {
  return store().state.furniture.some((f) => f.kind === kind)
}

function systemPrompt(e: Employee): string {
  const company = store().state.company.name
  const role = ROLES.find((r) => r.id === e.role)?.prompt ?? ''
  return `너의 이름은 ${e.name}이고, "${company}"의 ${roleLabel(e.role)}다. ${role}
대표(사용자)가 회사에 맡긴 프로젝트를 동료 AI들과 협업해서 처리한다.
한국어로 일하고, 결과는 실제로 쓸 수 있는 수준으로 만든다. 군더더기 없이 핵심부터 쓴다.`
}

function roster(): string {
  return store()
    .state.employees.map((e) => {
      const p = PROVIDERS.find((x) => x.id === e.provider)
      return `- id: ${e.id} | ${e.name} | ${roleLabel(e.role)} | ${p?.label ?? e.provider}${p?.kind === 'cli' ? ' (내 PC에서 파일·코드 직접 작업 가능)' : ''}`
    })
    .join('\n')
}

function shorten(text: string, n: number): string {
  const t = text.trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}

interface RunOpts {
  projectId: string
  prompt: string
  activity: ActivityKind
  targetEmployeeId?: string | null
  withTools?: boolean
  /** Fixed speech-bubble text instead of the streamed output (e.g. while writing JSON). */
  bubble?: string
}

/** Run one employee on one prompt, with animation state, streaming, cost tracking and the cost limit. */
async function runEmployee(employeeId: string, o: RunOpts): Promise<string> {
  const prev = employeeQueue.get(employeeId) ?? Promise.resolve()
  const job = prev.catch(() => {}).then(() => runEmployeeNow(employeeId, o))
  employeeQueue.set(employeeId, job)
  return job
}

async function runEmployeeNow(employeeId: string, o: RunOpts): Promise<string> {
  const ctrl = controllers.get(o.projectId)
  if (!ctrl || ctrl.signal.aborted) throw new Error('중단됨')
  const e = emp(employeeId)
  const p = project(o.projectId)
  const s = store().state
  const provider = providers[e.provider]
  const isCli = PROVIDERS.find((x) => x.id === e.provider)?.kind === 'cli'

  setEmp(employeeId, { activity: o.activity, targetEmployeeId: o.targetEmployeeId ?? null, bubble: o.bubble ?? '…' })

  let tools: ToolDef[] = []
  if (o.withTools && !isCli) {
    tools = fileTools(p.folder, {
      canRead: hasFurniture('cabinet'),
      onWrite: (path) => store().log('system', `📄 ${e.name}: ${path} 저장`, employeeId, p.id)
    })
    if (hasFurniture('phone')) tools.push(askColleagueTool(employeeId, p.id))
  }

  let bubble = ''
  try {
    const result = await provider.run({
      model: e.model,
      system: systemPrompt(e),
      prompt: o.prompt,
      tools,
      cwd: p.folder,
      maxTurns: s.settings.maxToolTurns,
      webSearch: Boolean(o.withTools) && hasFurniture('globe'),
      signal: ctrl.signal,
      onText(delta) {
        if (!o.bubble) {
          bubble = (bubble + delta).slice(-80)
          setEmp(employeeId, { bubble: bubble.replace(/\s+/g, ' ').trim() })
        }
        streamSink({ employeeId, projectId: p.id, delta })
      }
    })
    const cost = result.costUsd ?? estimateCost(e.model, result.inputTokens, result.outputTokens)
    store().update((st) => {
      const ee = st.employees.find((x) => x.id === employeeId)
      if (ee) ee.costUsd += cost
      const pp = st.projects.find((x) => x.id === p.id)
      if (pp) pp.costUsd += cost
      st.company.totalCostUsd += cost
    })
    if (project(p.id).costUsd > s.settings.projectCostLimitUsd) {
      ctrl.abort()
      throw new Error(`프로젝트 비용 한도($${s.settings.projectCostLimitUsd}) 초과로 중단`)
    }
    return result.text.trim()
  } finally {
    setEmp(employeeId, { activity: 'idle', targetEmployeeId: null, bubble: '' })
  }
}

function askColleagueTool(askerId: string, projectId: string): ToolDef {
  return {
    name: 'ask_colleague',
    description: '사내 전화로 동료 직원에게 질문하고 답을 받는다. 다른 전문 분야의 의견이 필요할 때 쓴다.',
    parameters: {
      type: 'object',
      properties: {
        colleague_id: { type: 'string', description: `질문할 동료의 id. 직원 목록:\n${roster()}` },
        question: { type: 'string', description: '질문 내용' }
      },
      required: ['colleague_id', 'question']
    },
    async run(input) {
      const target = store().state.employees.find((x) => x.id === String(input.colleague_id))
      if (!target || target.id === askerId) return '그런 동료가 없습니다.'
      const asker = emp(askerId)
      store().log('handoff', `📞 ${asker.name} → ${target.name}: ${shorten(String(input.question), 120)}`, askerId, projectId)
      setEmp(askerId, { activity: 'meeting', targetEmployeeId: target.id })
      // The colleague answers without tools, so a call can never start another call.
      const answer = await runEmployeeNow(target.id, {
        projectId,
        activity: 'meeting',
        prompt: `동료 ${asker.name}(${roleLabel(asker.role)})가 전화로 물어본다. 짧고 구체적으로 답해라.\n\n질문: ${String(input.question)}`
      })
      setEmp(askerId, { activity: 'working', targetEmployeeId: null })
      store().log('chat', `${target.name}: ${shorten(answer, 300)}`, target.id, projectId)
      return answer
    }
  }
}

const PlanSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string(),
        description: z.string(),
        assigneeId: z.string(),
        reviewerId: z.string().nullable().optional()
      })
    )
    .min(1)
    .max(12)
})

const ReviewSchema = z.object({ approved: z.boolean(), feedback: z.string() })

function extractJson(text: string): unknown {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1])
  const candidates = [...fenced.reverse(), text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)]
  for (const c of candidates) {
    try {
      return JSON.parse(c)
    } catch {
      /* try next */
    }
  }
  return null
}

function slug(text: string): string {
  return (
    text
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 40) || 'project'
  )
}

export async function startProject(title: string, brief: string, pmId: string): Promise<string> {
  const s = store().state
  if (!s.employees.some((e) => e.id === pmId)) throw new Error('PM을 선택하세요.')
  const id = randomUUID()
  const stamp = new Date().toISOString().slice(0, 10)
  const folder = join(s.settings.workspaceDir, `${stamp}-${slug(title)}-${id.slice(0, 6)}`)
  await fs.mkdir(folder, { recursive: true })
  const proj: Project = {
    id,
    title,
    brief,
    pmId,
    status: 'planning',
    folder,
    createdAt: Date.now(),
    finishedAt: null,
    report: null,
    costUsd: 0,
    error: null
  }
  store().update((st) => {
    st.projects.push(proj)
  })
  controllers.set(id, new AbortController())
  store().log('system', `📋 새 프로젝트 "${title}" 시작 — 담당 PM: ${emp(pmId).name}`, pmId, id)
  void runProject(id).catch((err) => {
    const stopped = controllers.get(id)?.signal.aborted
    setProject(id, { status: stopped && !String(err).includes('한도') ? 'stopped' : 'failed', error: String(err?.message ?? err), finishedAt: Date.now() })
    store().log('error', `❌ "${title}" ${stopped ? '중단' : '실패'}: ${String(err?.message ?? err)}`, null, id)
  }).finally(() => controllers.delete(id))
  return id
}

export function stopProject(id: string): void {
  controllers.get(id)?.abort()
}

async function planTasks(p: Project): Promise<Task[]> {
  const prompt = `대표가 새 프로젝트를 맡겼다.

제목: ${p.title}
요청: ${p.brief}

우리 회사 직원 목록:
${roster()}

너는 이 프로젝트의 PM이다. 일을 2~6개의 작업으로 쪼개고, 각 작업을 가장 잘 맞는 직원에게 맡겨라.
작업은 순서대로 진행되고, 뒤 작업 담당자는 앞 작업 결과를 볼 수 있다.
중요한 작업에는 다른 직원을 검수자(reviewerId)로 지정해라. 검수가 필요 없으면 null.
같은 사람에게 몰지 말고 각자의 강점을 살려라. PM 자신도 맡을 수 있다.

반드시 아래 형식의 JSON 하나만 \`\`\`json 블록으로 답해라:
{"tasks":[{"title":"...","description":"무엇을 어떤 파일로 만들지 구체적으로","assigneeId":"직원 id","reviewerId":"직원 id 또는 null"}]}`

  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await runEmployee(p.pmId, { projectId: p.id, prompt, activity: 'working', bubble: '📝 업무 계획 짜는 중…' })
    const parsed = PlanSchema.safeParse(extractJson(text))
    if (!parsed.success) continue
    const ids = new Set(store().state.employees.map((e) => e.id))
    return parsed.data.tasks.map((t, i) => ({
      id: randomUUID(),
      projectId: p.id,
      order: i,
      title: t.title,
      description: t.description,
      assigneeId: ids.has(t.assigneeId) ? t.assigneeId : p.pmId,
      reviewerId: t.reviewerId && ids.has(t.reviewerId) && t.reviewerId !== t.assigneeId ? t.reviewerId : null,
      status: 'todo',
      output: null,
      review: null
    }))
  }
  throw new Error('PM이 작업 계획을 올바른 형식으로 만들지 못했습니다.')
}

function previousWork(p: Project, upTo: number): string {
  const done = store()
    .state.tasks.filter((t) => t.projectId === p.id && t.order < upTo && t.output)
    .sort((a, b) => a.order - b.order)
  if (!done.length) return '(아직 없음)'
  return done.map((t) => `### ${t.title} — ${emp(t.assigneeId).name}\n${shorten(t.output ?? '', 2500)}`).join('\n\n')
}

async function runTask(p: Project, task: Task): Promise<void> {
  const assignee = emp(task.assigneeId)
  const maxRevisions = store().state.settings.maxRevisions + (hasFurniture('whiteboard') ? 1 : 0)
  setTask(task.id, { status: 'doing' })
  store().log('handoff', `➡️ ${emp(p.pmId).name} → ${assignee.name}: "${task.title}"`, p.pmId, p.id)

  const base = `프로젝트: ${p.title}
대표의 요청: ${p.brief}

앞선 동료들의 작업 결과:
${previousWork(p, task.order)}

현재 파일: ${(await listFiles(p.folder)).join(', ') || '(없음)'}

## 네가 맡은 작업: ${task.title}
${task.description}

결과물은 write_file 도구로 파일에 저장하고(도구가 없다면 답변 본문에 전부 작성), 마지막에 무엇을 했는지 3줄 이내로 요약해라.`

  let output = await runEmployee(task.assigneeId, { projectId: p.id, prompt: base, activity: 'working', withTools: true })
  setTask(task.id, { output })
  store().log('chat', `${assignee.name}: ${shorten(output, 300)}`, assignee.id, p.id)

  for (let round = 0; task.reviewerId && round <= maxRevisions; round++) {
    const reviewer = emp(task.reviewerId)
    setTask(task.id, { status: 'review' })
    store().log('handoff', `🔍 ${reviewer.name}가 "${task.title}" 검수 중`, reviewer.id, p.id)
    const reviewText = await runEmployee(task.reviewerId, {
      projectId: p.id,
      activity: 'reviewing',
      targetEmployeeId: task.assigneeId,
      withTools: true,
      bubble: '🔍 꼼꼼히 보는 중…',
      prompt: `동료 ${assignee.name}의 작업을 검수해라. 필요하면 read_file로 파일을 직접 열어 봐라.

프로젝트 요청: ${p.brief}
작업: ${task.title}
작업 지시: ${task.description}
작업자 보고:
${shorten(output, 6000)}

반드시 아래 JSON 하나만 \`\`\`json 블록으로 답해라:
{"approved": true 또는 false, "feedback": "고칠 점을 구체적으로 (통과면 칭찬 한 줄)"}`
    })
    const review = ReviewSchema.safeParse(extractJson(reviewText))
    const approved = review.success ? review.data.approved : true
    const feedback = review.success ? review.data.feedback : shorten(reviewText, 500)
    setTask(task.id, { review: feedback })
    store().log('chat', `${reviewer.name}: ${approved ? '✅ 통과' : '✏️ 수정 요청'} — ${shorten(feedback, 300)}`, reviewer.id, p.id)
    if (approved || round === maxRevisions) break

    setTask(task.id, { status: 'revising' })
    output = await runEmployee(task.assigneeId, {
      projectId: p.id,
      activity: 'working',
      withTools: true,
      prompt: `${base}\n\n## 검수자 ${reviewer.name}의 피드백\n${feedback}\n\n피드백을 반영해서 결과물 파일을 고쳐라. 마지막에 무엇을 고쳤는지 요약해라.`
    })
    setTask(task.id, { output })
    store().log('chat', `${assignee.name}: (수정) ${shorten(output, 300)}`, assignee.id, p.id)
  }

  // Walk over to the PM to hand the work in.
  if (task.assigneeId !== p.pmId) {
    setEmp(task.assigneeId, { activity: 'reporting', targetEmployeeId: p.pmId, bubble: '완료했습니다!' })
    await new Promise((r) => setTimeout(r, 4000))
    setEmp(task.assigneeId, { activity: 'idle', targetEmployeeId: null, bubble: '' })
  }
  store().update((s) => {
    const e = s.employees.find((x) => x.id === task.assigneeId)
    if (e) e.tasksDone += 1
  })
  setTask(task.id, { status: 'done' })
}

async function runProject(id: string): Promise<void> {
  let p = project(id)
  const tasks = await planTasks(p)
  store().update((s) => {
    s.tasks.push(...tasks)
  })
  store().log('system', `🗂️ ${emp(p.pmId).name}가 작업 ${tasks.length}개로 나눔: ${tasks.map((t) => `${t.title}(${emp(t.assigneeId).name})`).join(', ')}`, p.pmId, id)
  setProject(id, { status: 'running' })

  for (const task of tasks) {
    try {
      await runTask(p, task)
    } catch (err) {
      setTask(task.id, { status: 'failed', review: String((err as Error)?.message ?? err) })
      throw err
    }
  }

  p = project(id)
  setProject(id, { status: 'reporting' })
  const files = await listFiles(p.folder)
  const report = await runEmployee(p.pmId, {
    projectId: id,
    activity: 'working',
    prompt: `프로젝트가 끝났다. 대표에게 보낼 보고 메일을 써라.

프로젝트: ${p.title}
요청: ${p.brief}

팀원들의 작업 결과:
${previousWork(p, 999)}

만들어진 파일: ${files.join(', ') || '(없음)'}

형식: 제목 한 줄, 핵심 성과 요약, 파일별 설명, 남은 과제·다음 제안. 마크다운으로.`
  })
  await fs.writeFile(join(p.folder, 'REPORT.md'), report, 'utf8')
  const reward = 100 + 50 * tasks.length
  store().update((s) => {
    s.company.coins += reward
    s.company.reputation += 1
  })
  setProject(id, { status: 'done', report, finishedAt: Date.now() })
  store().log('system', `🎉 "${p.title}" 완료! 보고서가 도착했습니다. +${reward} 코인`, p.pmId, id)
}
