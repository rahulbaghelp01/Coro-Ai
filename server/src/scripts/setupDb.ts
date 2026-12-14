
import mongoose from 'mongoose'
import { env } from '../config/env'
import { User } from '../models/user'
import { Chat } from '../models/chat'
import { Message } from '../models/Message'

async function setupDatabase() {
  try {
    await mongoose.connect(env.mongoUri)

    console.log('MongoDB connected')

    for (const Model of [User, Chat, Message]) {
      await Model.createCollection()
      await Model.syncIndexes()

      console.log(`${Model.collection.name} created with indexes`)
    }

    console.log('Database setup completed')
  } catch (error) {
    console.error('Database setup failed:', error)
  } finally {
    await mongoose.disconnect()
  }
}

setupDatabase()
