import { env } from '../config/env'

async function main() {
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
    { headers: { 'x-goog-api-key': env.aiApiKey } }
  )
  const data = await res.json()

  if (!res.ok) {
    console.error(res.status, data)
    return
  }

  for (const model of data.models ?? []) {
    if (model.supportedGenerationMethods?.includes('generateContent')) {
      console.log(model.name.replace('models/', ''))
    }
  }
}

main()