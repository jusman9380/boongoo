import OpenAI from 'openai'
import type { ProviderId } from '@shared/types'
import { getKey } from '../secrets'
import { checkInput, type Provider, type RunRequest, type RunResult } from './types'

// OpenAI and xAI (Grok) share the Chat Completions wire format.
function makeProvider(id: 'openai' | 'xai', label: string, baseURL?: string): Provider {
  function client(): OpenAI {
    const apiKey = getKey(id as ProviderId)
    if (!apiKey) throw new Error(`${label} API 키가 설정되지 않았습니다 (설정 화면).`)
    return new OpenAI({ apiKey, baseURL })
  }

  return {
    id,
    async run(req: RunRequest): Promise<RunResult> {
      const c = client()
      const tools: OpenAI.Chat.ChatCompletionTool[] = req.tools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.parameters }
      }))
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: 'system', content: req.system },
        { role: 'user', content: req.prompt }
      ]
      let text = ''
      let inputTokens = 0
      let outputTokens = 0

      for (let turn = 0; turn < req.maxTurns; turn++) {
        const stream = c.chat.completions.stream(
          {
            model: req.model,
            messages,
            ...(tools.length ? { tools } : {}),
            stream_options: { include_usage: true }
          },
          { signal: req.signal }
        )
        stream.on('content', (delta) => {
          text += delta
          req.onText(delta)
        })
        const completion = await stream.finalChatCompletion()
        inputTokens += completion.usage?.prompt_tokens ?? 0
        outputTokens += completion.usage?.completion_tokens ?? 0
        const msg = completion.choices[0]?.message
        const calls = (msg?.tool_calls ?? []).filter((c) => c.type === 'function')
        if (!msg || calls.length === 0) break

        messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: calls })
        for (const call of calls) {
          const tool = req.tools.find((t) => t.name === call.function.name)
          let content: string
          if (!tool) {
            content = `unknown tool ${call.function.name}`
          } else {
            let parsed: unknown
            try {
              parsed = JSON.parse(call.function.arguments || '{}')
            } catch {
              parsed = null
            }
            const input = checkInput(tool, parsed)
            if (typeof input === 'string') content = `INVALID_JSON: ${input}`
            else {
              try {
                content = await tool.run(input)
              } catch (err) {
                content = `ERROR: ${String(err)}`
              }
            }
          }
          messages.push({ role: 'tool', tool_call_id: call.id, content })
        }
        text += '\n'
      }
      return { text, inputTokens, outputTokens }
    },

    async test(model: string): Promise<string> {
      const res = await client().chat.completions.create({
        model,
        messages: [{ role: 'user', content: '한 문장으로 출근 인사를 해줘.' }]
      })
      return res.choices[0]?.message.content ?? ''
    }
  }
}

export const openaiProvider = makeProvider('openai', 'OpenAI')
export const xaiProvider = makeProvider('xai', 'xAI', 'https://api.x.ai/v1')
