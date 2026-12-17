import Anthropic from '@anthropic-ai/sdk'
import { getKey } from '../secrets'
import { checkInput, type Provider, type RunRequest, type RunResult } from './types'

function client(): Anthropic {
  const apiKey = getKey('anthropic')
  if (!apiKey) throw new Error('Claude API 키가 설정되지 않았습니다 (설정 화면).')
  return new Anthropic({ apiKey })
}

// Server-side refusal fallback is supported on these models; elsewhere it is left off.
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5'])

export const anthropicProvider: Provider = {
  id: 'anthropic',

  async run(req: RunRequest): Promise<RunResult> {
    const c = client()
    const tools: Anthropic.Beta.BetaToolUnion[] = req.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters,
      eager_input_streaming: true
    }))
    if (req.webSearch) tools.push({ type: 'web_search_20260318', name: 'web_search', max_uses: 5 })

    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: req.prompt }]
    let text = ''
    let inputTokens = 0
    let outputTokens = 0
    let jsonRetries = 0
    const useFallback = FALLBACK_MODELS.has(req.model)

    for (let turn = 0; turn < req.maxTurns; turn++) {
      const stream = c.beta.messages.stream(
        {
          model: req.model,
          max_tokens: 32000,
          system: req.system,
          output_config: { effort: 'medium' },
          tools,
          messages,
          ...(useFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {})
        },
        { signal: req.signal }
      )
      stream.on('text', (delta) => {
        text += delta
        req.onText(delta)
      })

      let message: Anthropic.Beta.BetaMessage
      try {
        message = await stream.finalMessage()
        jsonRetries = 0
      } catch (err) {
        if (err instanceof Anthropic.APIError || req.signal.aborted || jsonRetries++ >= 2) throw err
        continue // unparseable tool input or dropped connection: re-issue the turn
      }
      inputTokens += message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0)
      outputTokens += message.usage.output_tokens

      if (message.stop_reason === 'refusal') throw new Error('Claude가 이 요청을 거절했습니다.')
      if (message.stop_reason === 'pause_turn') {
        messages.push({ role: 'assistant', content: message.content })
        continue
      }
      const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
      if (toolUses.length === 0) break
      if (message.stop_reason === 'max_tokens') throw new Error('응답이 너무 길어 도구 입력이 잘렸습니다.')

      messages.push({ role: 'assistant', content: message.content })
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = await Promise.all(
        toolUses.map(async (use) => {
          const tool = req.tools.find((t) => t.name === use.name)
          if (!tool) return { type: 'tool_result' as const, tool_use_id: use.id, content: `unknown tool ${use.name}`, is_error: true }
          const input = checkInput(tool, use.input)
          if (typeof input === 'string') return { type: 'tool_result' as const, tool_use_id: use.id, content: `INVALID_JSON: ${input}`, is_error: true }
          try {
            return { type: 'tool_result' as const, tool_use_id: use.id, content: await tool.run(input) }
          } catch (err) {
            return { type: 'tool_result' as const, tool_use_id: use.id, content: String(err), is_error: true }
          }
        })
      )
      messages.push({ role: 'user', content: results })
      text += '\n'
    }
    return { text, inputTokens, outputTokens }
  },

  async test(model: string): Promise<string> {
    const res = await client().messages.create({
      model,
      max_tokens: 256,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: '한 문장으로 출근 인사를 해줘.' }]
    })
    if (res.stop_reason === 'refusal') return '(거절됨)'
    return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
  }
}
