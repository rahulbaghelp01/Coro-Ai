
import { CronJob } from 'cron'
import http from 'node:http'
import https from 'node:https'

const job = new CronJob('*/14 * * * *', () => {
  const base = process.env.RENDER_APP_URL

  if (!base) {
    console.log('RENDER_APP_URL is missing')
    return
  }

  const url = new URL('/health', base).href
  const client = url.startsWith('https:') ? https : http

  client
    .get(url, (res) => {
      if (res.statusCode === 200) {
        console.log('Keep-alive request successful')
      } else {
        console.log('Keep-alive request failed:', res.statusCode)
      }

      res.resume()
    })
    .on('error', (error) => {
      console.error('Keep-alive error:', error.message)
    })
})

export default job
