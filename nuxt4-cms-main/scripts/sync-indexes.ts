/**
 * Syncs the MongoDB indexes of the content/catalog collections with the current
 * Mongoose schemas.
 *
 * Why: Mongoose only creates indexes that are missing, it never changes an
 * existing one. Older versions declared `{ barcode: 1 }` as `unique + sparse`,
 * and a sparse unique index still indexes `''` / `null`. Importing products
 * without a barcode therefore failed on the second item with:
 *
 *   E11000 duplicate key error ... index: barcode_1 dup key: { barcode: "" }
 *
 * The current schemas use partial indexes (`$gt: ''`) which skip empty values.
 * This script drops the stale indexes and recreates them from the schema.
 *
 * Usage: npx jiti scripts/sync-indexes.ts
 */
import mongoose from 'mongoose'
import path from 'node:path'
import * as dotenv from 'dotenv'
import { createJiti } from 'jiti'

dotenv.config()

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017'
const MONGODB_NAME = process.env.MONGODB_NAME || 'nuxt4-cms'

// The models are written for Nuxt, so `~~/...` aliases must be resolved when
// this script runs outside of Nuxt.
const rootDir = path.resolve(__dirname, '..')
const jiti = createJiti(__filename, {
  alias: {
    '~~': rootDir,
    '@@': rootDir,
    '~': rootDir,
    '@': path.join(rootDir, 'app')
  }
})

async function loadModels() {
  const [item, itemCategory, content, contentCategory] = await Promise.all([
    jiti.import<any>(path.join(rootDir, 'server/models/Item.ts')),
    jiti.import<any>(path.join(rootDir, 'server/models/ItemCategory.ts')),
    jiti.import<any>(path.join(rootDir, 'server/models/Content.ts')),
    jiti.import<any>(path.join(rootDir, 'server/models/ContentCategory.ts'))
  ])
  return [
    { model: item.Item, name: 'Item' },
    { model: itemCategory.ItemCategory, name: 'ItemCategory' },
    { model: content.Content, name: 'Content' },
    { model: contentCategory.ContentCategory, name: 'ContentCategory' }
  ]
}

async function syncModel(Model: mongoose.Model<any>, name: string) {
  console.log(`--- Syncing indexes for ${name} (${Model.collection.name}) ---`)

  try {
    const dropped = await Model.syncIndexes()
    console.log(`  dropped: ${dropped.length ? dropped.join(', ') : '(none)'}`)
    console.log(`  indexes now: ${(await Model.listIndexes()).map((i: any) => i.name).join(', ')}`)
    return true
  } catch (error: any) {
    console.error(`  FAILED: ${error.message}`)
    return false
  }
}

async function run() {
  try {
    console.log(`Connecting to MongoDB: ${MONGODB_URI} (db: ${MONGODB_NAME})`)
    await mongoose.connect(MONGODB_URI, { dbName: MONGODB_NAME })
    console.log('Connected successfully.')

    const models = await loadModels()
    const results: boolean[] = []
    for (const entry of models) {
      results.push(await syncModel(entry.model, entry.name))
    }

    const ok = results.every(Boolean)
    console.log(ok ? 'All done!' : 'Finished with errors.')
    await mongoose.disconnect()
    process.exit(ok ? 0 : 1)
  } catch (error: any) {
    console.error('Sync failed:', error.message)
    process.exit(1)
  }
}

run()
