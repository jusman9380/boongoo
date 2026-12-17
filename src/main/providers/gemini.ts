import { GoogleGenAI, type Content, type FunctionDeclaration, type Part } from '@google/genai'
import { getKey } from '../secrets'
import { checkInput, type Provider, type RunRequest, type RunResult } from './types'

function client(): GoogleGenAI {
  const apiKey = getKey('gemini')
  if (!apiKey) throw new Error('Gemini API 키가 설정되지 않았습니다 (설정 화면).')
  return new GoogleGenAI({ apiKey })
}

export const geminiProvider: Provider = {
  id: 'gemini',

  async run(req: RunRequest): Promise<RunResult> {
    const ai = client()
    const functionDeclarations: FunctionDeclaration[] = req.tools.map((t) => ({
      name: t.name,
      description: t.description,
      parametersJsonSchema: t.parameters
    }))
    const contents: Content[] = [{ role: 'user', parts: [{ text: req.prompt }] }]
    let text = ''
    let inputTokens = 0
    let outputTokens = 0

    for (let turn = 0; turn < req.maxTurns; turn++) {
      if (req.signal.aborted) throw new Error('중단됨')
      const stream = await ai.models.generateContentStream({
        model: req.model,
        contents,
        config: {
          systemInstruction: req.system,
          abortSignal: req.signal,
          ...(functionDeclarations.length ? { tools: [{ functionDeclarations }] } : {})
        }
      })
      const modelParts: Part[] = []
      for await (const chunk of stream) {
        const parts = chunk.candidates?.[0]?.content?.parts ?? []
        for (const part of parts) {
          modelParts.push(part)
          if (part.text && !part.thought) {
            text += part.text
            req.onText(part.text)
          }
        }
        if (chunk.usageMetadata) {
          inputTokens = Math.max(inputTokens, chunk.usageMetadata.promptTokenCount ?? 0)
          outputTokens = Math.max(outputTokens, chunk.usageMetadata.candidatesTokenCount ?? 0)
        }
      }
      const calls = modelParts.filter((p) => p.functionCall)
      if (calls.length === 0) break
      contents.push({ role: 'model', parts: modelParts })
      const responses: Part[] = []
      for (const part of calls) {
        const call = part.functionCall!
        const tool = req.tools.find((t) => t.name === call.name)
        let output: string
        if (!tool) output = `unknown tool ${call.name}`
        else {
          const input = checkInput(tool, call.args ?? {})
          if (typeof input === 'string') output = `INVALID_JSON: ${input}`
          else {
            try {
              output = await tool.run(input)
            } catch (err) {
              output = `ERROR: ${String(err)}`
            }
          }
        }
        responses.push({ functionResponse: { id: call.id, name: call.name, response: { output } } })
      }
      contents.push({ role: 'user', parts: responses })
      text += '\n'
    }
    return { text, inputTokens, outputTokens }
  },

  async test(model: string): Promise<string> {
    const res = await client().models.generateContent({ model, contents: '한 문장으로 출근 인사를 해줘.' })
    return res.text ?? ''
  }
}
