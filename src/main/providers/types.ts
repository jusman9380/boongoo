import type { ProviderId } from '@shared/types'

export interface ToolDef {
  name: string
  description: string
  /** JSON schema for the tool input (object). */
  parameters: { type: 'object'; properties: Record<string, unknown>; required: string[] }
  run(input: Record<string, unknown>): Promise<string>
}

export interface RunRequest {
  model: string
  system: string
  prompt: string
  tools: ToolDef[]
  /** Folder the employee works in (used by CLI employees as cwd). */
  cwd: string
  maxTurns: number
  /** Let Claude API employees use the server-side web search tool. */
  webSearch: boolean
  signal: AbortSignal
  onText(delta: string): void
}

export interface RunResult {
  text: string
  inputTokens: number
  outputTokens: number
  /** Cost reported by the provider itself (CLI), if any; otherwise estimated from tokens. */
  costUsd?: number
}

export interface Provider {
  id: ProviderId
  run(req: RunRequest): Promise<RunResult>
  /** Quick connectivity check for the settings screen. */
  test(model: string): Promise<string>
}

/** Validate a model-supplied tool input against the tool's required string fields. */
export function checkInput(tool: ToolDef, input: unknown): Record<string, unknown> | string {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'input must be an object'
  const obj = input as Record<string, unknown>
  for (const key of tool.parameters.required) {
    if (!(key in obj)) return `missing field: ${key}`
  }
  return obj
}
