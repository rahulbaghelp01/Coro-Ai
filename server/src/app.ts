
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import path from 'path'
import authRoutes from './routes/authRouer'
import chatRoutes from './routes/ChatRoutes'
import { errorHandler } from './middleware/errorhandler'

export const app = express()

// CORS is needed only during local development
if (process.env.NODE_ENV !== 'production') {
  app.use(
    cors({
      origin: 'http://localhost:5173',
      credentials: true,
    }),
  )
}

app.use(express.json())
app.use(cookieParser())

// Serve the built React frontend
const clientPath = path.join(__dirname, '../../client/dist')

app.use(express.static(clientPath))

// API routes
app.use('/api/auth', authRoutes)
app.use('/api/chats', chatRoutes)

// Unknown API routes should return JSON, not the React app
app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'API route not found' })
})

// React Router fallback: serve React for frontend routes
app.get('/{*splat}', (_req, res, next) => {
  res.sendFile(path.join(clientPath, 'index.html'), (err) => {
    if (err) next(err)
  })
})

// Error handler must stay last
app.use(errorHandler)
