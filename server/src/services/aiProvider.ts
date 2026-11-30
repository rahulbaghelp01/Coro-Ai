import { env } from '../config/env'
import { AppError } from '../utils/AppError'

export type AiTurn = { role: 'user' | 'assistant'; content: string }

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const TIMEOUT_MS = 20_000

export async function generateReply(systemPrompt: string, history: AiTurn[]): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const res = await fetch(`${BASE_URL}/${env.aiModel}:generateContent`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.aiApiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: history.map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.content }],
        })),
      }),
    })

    if (!res.ok) {
      console.error('AI provider error:', res.status, await res.text())
      throw new AppError('Coro could not answer right now', 502)
    }

    const data = await res.json()
    const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? []
    const text = parts.map((part) => part.text ?? '').join('').trim()

    if (!text) throw new AppError('Coro did not have an answer', 502)
    return text
  } catch (err) {
    if (err instanceof AppError) throw err
    console.error('AI request failed:', err)
    throw new AppError('Coro could not answer right now', 502)
  } finally {
    clearTimeout(timer)
  }
}