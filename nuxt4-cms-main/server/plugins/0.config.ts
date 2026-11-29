import { configService } from '../services/config.service'
import { routeService } from '../services/route.service'

export default defineNitroPlugin(async (nitroApp) => {
  const isBuilding = import.meta.prerender || process.env.PRERENDER === 'true' || process.env.BUILD === 'true'
  try {
    // Only perform heavy tasks during real-time (Runtime), not during build time.
    if (!isBuilding) {
      // Check if the build/prerender process is underway; if so, you can skip the more complex steps.
      // Ensure DB is connected
      await connectMongoDB()
      await configService.load() // Load config into RAM
      // if (process.env.NODE_ENV === 'development') await seedDatabase('drop') // Seed Database
      await routeService.load() // Load Routes into RAM (After seed to pick up new routes)
      console.log('System configuration loaded successfully')
    } else {
      console.log('Building detected: Skipping heavy service loading to save RAM')
    }
    // Hook to close connection when server is shut down (Useful for local dev, less useful on Serverless but still recommended)
    // if (process.env.NODE_ENV === 'development') nitroApp.hooks.hook('close', async () => { await disconnectMongoDB() })
  } catch (error) {
    console.error('Failed to load system configuration:', error)
    // In a production environment, you might want to throw an error to stop the app if the configuration fails.
    // if (!isBuilding) throw error
  }
})
