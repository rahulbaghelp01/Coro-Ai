import { z } from 'zod'

export const aiMessageSchema = z.object({
  chatId: z.string().min(1),
  message: z.string().trim().min(1).max(2000),
})

export type AiMessageDto = z.infer<typeof aiMessageSchema>