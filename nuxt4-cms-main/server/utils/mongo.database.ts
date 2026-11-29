import mongoose from 'mongoose'
import { attachDatabasePool } from '@vercel/functions'

// Define a global interface to persist connection state across HMR reloads
interface GlobalMongoose {
  isConnected?: boolean
  connectionPromise?: Promise<mongoose.Mongoose> | null
}

// Cast globalThis to our interface
const globalMongoose = globalThis as unknown as GlobalMongoose

// Initialize globals if they don't exist
if (globalMongoose.isConnected === undefined) {
  globalMongoose.isConnected = false
  globalMongoose.connectionPromise = null
}

export const createConnectionHelper = async (uri: string, dbName: string, name: string = 'default') => {
  try {
    const conn = mongoose.createConnection(uri, {
      dbName: dbName,
      bufferCommands: false,
      maxPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 15000,
      connectTimeoutMS: 10000,
      heartbeatFrequencyMS: 10000,
      retryWrites: true,
      authSource: 'admin'
    })

    // Wait for the connection to be established or fail
    await conn.asPromise()

    console.log(`[${dbName}] [${name}] MongoDB connected successfully`)
    return conn
  } catch (error) {
    console.error(`[${dbName}] [${name}] MongoDB connection error:`, error)
    throw error
  }
}

export const connectMongoDB = async () => {
  // Check global state instead of local variable
  if (globalMongoose.isConnected && mongoose.connection.readyState === 1) return

  if (globalMongoose.connectionPromise) return globalMongoose.connectionPromise

  globalMongoose.connectionPromise = (async () => {
    try {
      const config = useRuntimeConfig()
      const uri = config.mongodb_uri || process.env.MONGODB_URI
      const dbName = config.mongodb_name || process.env.MONGODB_NAME

      if (!uri) throw new Error('MONGODB_URI is not defined')

      // Anti-hanging configuration for Vercel/Serverless
      mongoose.set('strictQuery', true)

      // Use the helper for the main connection (to mongoose.connection)
      // Note: mongoose.connect uses the primary connection
      const instance = await mongoose.connect(uri, {
        dbName: dbName,
        bufferCommands: false, // Disable buffering to avoid request hangs during connection failures.
        maxPoolSize: 1, // Serverless should keep the pool size low (1-5)
        serverSelectionTimeoutMS: 5000, // Fail fast if can't connect
        socketTimeoutMS: 15000, // Close sockets after 15 seconds of inactivity (Vercel has 10s/60s limits)
        connectTimeoutMS: 10000, // Give up initial connection after 10 seconds
        heartbeatFrequencyMS: 10000,
        retryWrites: true
      })

      // Register with Vercel to release memory when the function pauses
      try {
        // REGISTER POOL WITH VERCEL
        // Get the root client from Mongoose for Vercel to manage the lifecycle
        const client = instance.connection.getClient()
        // In case the type definition has not been updated
        attachDatabasePool(client)
      } catch (error) {
        console.error('Error attaching database pool:', error)
      }
      globalMongoose.isConnected = true
      console.log(`[${dbName}] [PID: ${process.pid}] MongoDB connected successfully`)
      return instance
    } catch (error) {
      globalMongoose.connectionPromise = null // Reset promise if error to retry later
      console.error('MongoDB connection error:', error)
      throw error
    }
  })()

  return globalMongoose.connectionPromise
}

export const disconnectMongoDB = async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
      globalMongoose.isConnected = false
      globalMongoose.connectionPromise = null
      console.log('MongoDB connection closed')
    }
  } catch (e) {
    console.error('Error while disconnecting MongoDB:', e)
  }
}
