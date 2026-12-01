import type { Request, Response, NextFunction } from 'express'
import { aiMessageSchema } from '../validators/ai.dto'
import { generateReply } from '../services/aiProvider'

export async function generateAiMessage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { chatId, message } = aiMessageSchema.parse(req.body)

    const reply = await generateReply(
      'You are Coro AI, a helpful assistant in a group chat. Use the provided chat history to answer the user. Be concise and helpful.',
      [{ role: 'user', content: message }],
    )

    res.status(200).json({ reply })
  } catch (error) {
    next(error)
  }
}