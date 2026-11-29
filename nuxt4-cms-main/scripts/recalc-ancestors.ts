import mongoose from 'mongoose'
import path from 'node:path'
import * as dotenv from 'dotenv'
import { createJiti } from 'jiti'

dotenv.config()

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017'
const MONGODB_NAME = process.env.MONGODB_NAME || 'nuxt4-cms'

async function recalcAncestors(Model: mongoose.Model<any>, name: string) {
  console.log(`--- Recalculating ancestors for ${name} ---`)

  // 1. Get all documents
  const docs = await Model.find({ isDeleted: { $ne: true } }).lean()
  console.log(`Found ${docs.length} documents.`)

  // 2. Build a tree or just process level by level to ensure correct calculation
  // Since pre-save hook fetches parent.ancestors, we MUST process parents before children.

  const processedIds = new Set<string>()
  let remainingDocs = [...docs]
  let round = 1

  while (remainingDocs.length > 0) {
    const toProcess = remainingDocs.filter(doc => {
      if (!doc.pid) return true // Root elements can always be processed
      return processedIds.has(doc.pid.toString()) // Children can be processed if parent is done
    })

    if (toProcess.length === 0 && remainingDocs.length > 0) {
      console.error(`Circular dependency or missing parents detected for ${remainingDocs.length} items. Processing them anyway as roots...`)
      toProcess.push(...remainingDocs)
    }

    console.log(`Round ${round}: Processing ${toProcess.length} items...`)

    for (const doc of toProcess) {
      const instance = await Model.findById(doc._id)
      if (instance) {
        // Mark pid as modified to trigger ancestors calculation in pre-save hook
        instance.markModified('pid')
        await instance.save()
        processedIds.add(doc._id.toString())
      }
    }

    remainingDocs = remainingDocs.filter(doc => !processedIds.has(doc._id.toString()))
    round++

    if (round > 20) { // Safety break
      console.error('Too many rounds, breaking safety loop.')
      break
    }
  }

  console.log(`--- Finished ${name} ---`)
}

async function run() {
  try {
    console.log(`Connecting to MongoDB: ${MONGODB_URI}/${MONGODB_NAME}`)
    await mongoose.connect(MONGODB_URI, { dbName: MONGODB_NAME })
    console.log('Connected successfully.')

    // The models are written for Nuxt, so `~~/...` aliases must be resolved when
    // this script runs outside of Nuxt.
    const rootDir = path.resolve(__dirname, '..')
    const jiti = createJiti(__filename, {
      alias: { '~~': rootDir, '@@': rootDir, '~': rootDir, '@': path.join(rootDir, 'app') }
    })
    const { ContentCategory } = await jiti.import<any>(path.join(rootDir, 'server/models/ContentCategory.ts'))
    const { ItemCategory } = await jiti.import<any>(path.join(rootDir, 'server/models/ItemCategory.ts'))

    await recalcAncestors(ContentCategory, 'ContentCategory')
    await recalcAncestors(ItemCategory, 'ItemCategory')

    console.log('All done!')
    process.exit(0)
  } catch (err) {
    console.error('Error running script:', err)
    process.exit(1)
  }
}

run()
