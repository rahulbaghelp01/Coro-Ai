import { generateReply } from '../services/aiProvider'



generateReply('You are a helpful assistant. Reply briefly.', [
  { role: 'user', content: 'Say hello in five words.' },
])
  .then(console.log)
  .catch(console.error)