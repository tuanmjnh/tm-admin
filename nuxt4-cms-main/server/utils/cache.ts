import { SystemConfig } from '../models/SystemConfig'

/**
 * Increment the global cache version in DB.
 * This will bust the cache for all cachedEventHandlerDB handlers in the website.
 */
export async function incrementCacheVersion() {
  try {
    await SystemConfig.findOneAndUpdate(
      { key: 'cache_version' },
      {
        $inc: { value: 1 },
        $setOnInsert: { type: 'number', isPublic: true, group: 'system' }
      },
      { upsert: true, new: true }
    )
    // console.log('Cache version incremented')
  } catch (e) {
    console.error('Failed to increment cache version:', e)
  }
}
