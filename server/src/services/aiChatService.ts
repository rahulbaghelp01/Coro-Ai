import { listMessages, createAiMessage } from './MessageService'
import { generateReply } from './aiProvider'
import { assertMember } from './chatService'

export async function handleAiChat(
  chatId: string,
  userId: string,
  userMessage: string,
) {
  await assertMember(chatId, userId)

  const messages = await listMessages(chatId, userId)

  const history = messages.map((message) => ({
    role: message.senderType === 'ai' ? 'assistant' as const : 'user' as const,
    content: message.text,
  }))

  const reply = await generateReply(
    'You are Coro AI, a helpful assistant in a group chat. Use the chat history to understand the conversation and answer the latest message. Be concise and helpful.',
    history,
  )

  return createAiMessage(chatId, userId, reply)
}