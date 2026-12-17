// Shared data model between Electron main and the renderer.

export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'xai' | 'claude-code' | 'codex'

export type Role = 'pm' | 'planner' | 'developer' | 'designer' | 'writer' | 'marketer' | 'reviewer'

export type FurnitureKind =
  | 'desk'
  | 'cabinet' // 서류함: 다른 사람이 만든 파일을 읽을 수 있음
  | 'phone' // 사내 전화: 동료에게 질문 가능
  | 'globe' // 인터넷 단말기: 웹 검색 (Claude API 직원)
  | 'plant'
  | 'coffee'
  | 'whiteboard'
  | 'sofa'

export interface Furniture {
  id: string
  kind: FurnitureKind
  x: number // tile coords
  y: number
}

export type ActivityKind = 'idle' | 'working' | 'meeting' | 'reviewing' | 'reporting'

export interface Employee {
  id: string
  name: string
  provider: ProviderId
  model: string
  role: Role
  deskId: string | null
  color: number
  activity: ActivityKind
  targetEmployeeId: string | null // walk over to this colleague
  bubble: string // speech bubble text shown above the head
  tasksDone: number
  costUsd: number
  hiredAt: number
}

export type ProjectStatus = 'planning' | 'running' | 'reporting' | 'done' | 'failed' | 'stopped'

export interface Project {
  id: string
  title: string
  brief: string
  pmId: string
  status: ProjectStatus
  folder: string
  createdAt: number
  finishedAt: number | null
  report: string | null
  costUsd: number
  error: string | null
}

export type TaskStatus = 'todo' | 'doing' | 'review' | 'revising' | 'done' | 'failed'

export interface Task {
  id: string
  projectId: string
  order: number
  title: string
  description: string
  assigneeId: string
  reviewerId: string | null
  status: TaskStatus
  output: string | null
  review: string | null
}

export type LogKind = 'chat' | 'system' | 'handoff' | 'error'

export interface LogEntry {
  id: string
  time: number
  kind: LogKind
  employeeId: string | null
  projectId: string | null
  text: string
}

export interface Company {
  name: string
  coins: number
  reputation: number
  totalCostUsd: number
}

export interface Settings {
  projectCostLimitUsd: number // stop a project when its estimated API cost passes this
  maxToolTurns: number // per employee per task
  maxRevisions: number
  workspaceDir: string
}

export interface GameState {
  company: Company
  furniture: Furniture[]
  employees: Employee[]
  projects: Project[]
  tasks: Task[]
  logs: LogEntry[]
  settings: Settings
}

export interface ProviderStatus {
  id: ProviderId
  configured: boolean // API key stored, or CLI found
  detail: string
}

export interface StreamEvent {
  employeeId: string
  projectId: string
  delta: string
}

export const OFFICE_W = 20
export const OFFICE_H = 14

export interface FurnitureSpec {
  kind: FurnitureKind
  label: string
  price: number
  description: string
}

export const FURNITURE: FurnitureSpec[] = [
  { kind: 'desk', label: '책상', price: 100, description: '직원 한 명이 앉아 일하는 자리. 파일 쓰기 가능' },
  { kind: 'cabinet', label: '서류함', price: 150, description: '모든 직원이 프로젝트 폴더의 파일을 읽을 수 있음' },
  { kind: 'phone', label: '사내 전화', price: 200, description: '직원이 일하다가 동료에게 질문할 수 있음' },
  { kind: 'globe', label: '인터넷 단말기', price: 250, description: 'Claude API 직원이 웹 검색을 사용할 수 있음' },
  { kind: 'whiteboard', label: '화이트보드', price: 80, description: 'PM이 계획할 때 더 꼼꼼해짐 (리뷰 1회 추가)' },
  { kind: 'plant', label: '화분', price: 20, description: '장식' },
  { kind: 'coffee', label: '커피머신', price: 60, description: '장식 (직원들이 쉬러 옴)' },
  { kind: 'sofa', label: '소파', price: 90, description: '장식' }
]

export interface ProviderSpec {
  id: ProviderId
  label: string
  kind: 'api' | 'cli'
  defaultModel: string
  modelHint: string
  color: number
}

// Model IDs for non-Anthropic providers change often; they are editable when hiring.
export const PROVIDERS: ProviderSpec[] = [
  { id: 'anthropic', label: 'Claude (API)', kind: 'api', defaultModel: 'claude-opus-5-5', modelHint: 'claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5', color: 0xd97757 },
  { id: 'openai', label: 'GPT (API)', kind: 'api', defaultModel: 'gpt-5', modelHint: 'OpenAI 대시보드의 모델 ID', color: 0x10a37f },
  { id: 'gemini', label: 'Gemini (API)', kind: 'api', defaultModel: 'gemini-2.5-pro', modelHint: 'Google AI Studio의 모델 ID', color: 0x4285f4 },
  { id: 'xai', label: 'Grok (API)', kind: 'api', defaultModel: 'grok-4', modelHint: 'xAI 콘솔의 모델 ID', color: 0x9b9b9b },
  { id: 'claude-code', label: 'Claude Code (로컬 CLI)', kind: 'cli', defaultModel: 'default', modelHint: '내 PC에 설치·로그인된 claude 명령 사용', color: 0xe8a33d },
  { id: 'codex', label: 'Codex (로컬 CLI)', kind: 'cli', defaultModel: 'default', modelHint: '내 PC에 설치·로그인된 codex 명령 사용', color: 0x6e56cf }
]

export const ROLES: { id: Role; label: string; prompt: string }[] = [
  { id: 'pm', label: 'PM', prompt: '너는 프로젝트 매니저다. 일을 쪼개고, 맞는 사람에게 맡기고, 결과를 종합해 대표에게 보고한다.' },
  { id: 'planner', label: '기획자', prompt: '너는 기획자다. 목표·대상·구성을 명확한 문서로 정리한다.' },
  { id: 'developer', label: '개발자', prompt: '너는 개발자다. 동작하는 코드를 파일로 작성하고 실행 방법을 남긴다.' },
  { id: 'designer', label: '디자이너', prompt: '너는 디자이너다. 시각 컨셉, 색, 레이아웃, 이미지 생성용 프롬프트를 구체적으로 만든다.' },
  { id: 'writer', label: '작가', prompt: '너는 작가다. 읽기 쉽고 매력적인 글을 쓴다.' },
  { id: 'marketer', label: '마케터', prompt: '너는 마케터다. SNS 게시물, 캡션, 해시태그, 홍보 전략을 만든다.' },
  { id: 'reviewer', label: '검수자', prompt: '너는 검수자다. 결과물의 오류와 빠진 점을 날카롭게 찾고 구체적으로 고칠 점을 말한다.' }
]

export function roleLabel(role: Role): string {
  return ROLES.find((r) => r.id === role)?.label ?? role
}
