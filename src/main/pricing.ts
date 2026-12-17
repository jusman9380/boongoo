// Rough USD per 1M tokens, used for the in-game "API 지출" meter only.
// Anthropic rates are list prices; other providers use a conservative estimate.
const RATES: Record<string, [number, number]> = {
  'claude-fable-5-2': [8, 40],
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5]
}

const FALLBACK: [number, number] = [3, 15]

export function estimateCost(model: string, inputTokens: number, outputTokens: number): number {
  const [inRate, outRate] = RATES[model] ?? FALLBACK
  return (inputTokens * inRate + outputTokens * outRate) / 1_000_000
}
