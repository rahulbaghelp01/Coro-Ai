
import { createServer } from 'http'
import { app } from './app'
import { env } from './config/env'
import { connectDB } from './config/db'
import { initSocket } from './sockets'
import keepAliveCron from './utils/keepAliveCron'

async function start() {
  await connectDB()

  const httpServer = createServer(app)

  initSocket(httpServer)

  httpServer.listen(env.port, () => {
    console.log(`Server on port ${env.port}`)

    if (process.env.NODE_ENV === 'production') {
      keepAliveCron.start()
      console.log('Keep-alive cron started')
    }
  })
}

start()
