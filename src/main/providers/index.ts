import type { ProviderId } from '@shared/types'
import { anthropicProvider } from './anthropic'
import { openaiProvider, xaiProvider } from './openaiCompat'
import { geminiProvider } from './gemini'
import { claudeCodeProvider, codexProvider } from './cli'
import type { Provider } from './types'
import { demoProvider } from './demo'

const real: Record<ProviderId, Provider> = {
  anthropic: anthropicProvider,
  openai: openaiProvider,
  gemini: geminiProvider,
  xai: xaiProvider,
  'claude-code': claudeCodeProvider,
  codex: codexProvider
}

const demo = process.env.AIOT_DEMO === '1'

export const providers: Record<ProviderId, Provider> = demo
  ? (Object.fromEntries(Object.keys(real).map((k) => [k, demoProvider])) as Record<ProviderId, Provider>)
  : real
