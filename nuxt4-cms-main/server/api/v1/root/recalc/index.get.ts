import type mongoose from 'mongoose'
import { ContentCategory } from '~~/server/models/ContentCategory'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { Content } from '~~/server/models/Content'
import { Item } from '~~/server/models/Item'
import { userService } from '~~/server/services/user.service'
import { toSlug } from '~~/shared/utils/helper'

export default defineEventHandler(async (event) => {
  // 1. Auth Check - Root only
  const { user } = event.context
  if (!user || !user.isRoot)
    throw createError({ statusCode: 403, message: 'Forbidden: Root access required' })

  // Double check DB via Service
  await userService.ensureRoot(user.userId)

  const results = {
    contentCategories: 0,
    itemCategories: 0,
    contents: 0,
    items: 0,
    errors: [] as string[]
  }

  // Helper function to process categories level by level (for ancestors)
  async function processCategories(Model: mongoose.Model<any>, label: string) {
    const allItems = await Model.find({ isDeleted: { $ne: true } }).select('_id pid').lean()
    const processedIds = new Set<string>()
    let remainingDocs = [...allItems]
    let count = 0
    let round = 1

    while (remainingDocs.length > 0) {
      const toProcess = remainingDocs.filter(doc => {
        if (!doc.pid) return true
        return processedIds.has(doc.pid.toString())
      })

      if (toProcess.length === 0 && remainingDocs.length > 0) {
        toProcess.push(...remainingDocs)
      }

      for (const doc of toProcess) {
        try {
          // Robust Data Repair: Fix corrupted tags (strings instead of objects)
          const rawDoc = await Model.findById(doc._id).lean()
          if (rawDoc && rawDoc.tags) {
            const rawTags = rawDoc.tags
            const needsRepair = typeof rawTags === 'string' || (Array.isArray(rawTags) && rawTags.some((t: any) => typeof t === 'string'))

            if (needsRepair) {
              const tagsArray = Array.isArray(rawTags) ? rawTags : [rawTags]
              const repairedTags = tagsArray.map((t: any) => {
                if (typeof t === 'string') return { title: t, slug: toSlug(t) }
                return t
              })
              await Model.collection.updateOne({ _id: doc._id }, { $set: { tags: repairedTags } })
            }
          }

          const instance = await Model.findById(doc._id)
          if (instance) {
            instance.markModified('pid') // Trigger ancestors & fullPath recalculation
            await instance.save()
            count++
          }
          processedIds.add(doc._id.toString())
        } catch (err: any) {
          results.errors.push(`${label} Error [ID:${doc._id}]: ${err.message}`)
        }
      }

      remainingDocs = remainingDocs.filter(doc => !processedIds.has(doc._id.toString()))
      round++
      if (round > 20) break
    }
    return count
  }

  // Helper function to process content/items (simple one-pass or level-by-level for pages)
  async function processDocuments(Model: mongoose.Model<any>, label: string, parentField: string = 'parent') {
    const allItems = await Model.find({ isDeleted: { $ne: true } }).select(`_id ${parentField} categories`).lean()
    const processedIds = new Set<string>()
    let remainingDocs = [...allItems]
    let count = 0
    let round = 1

    while (remainingDocs.length > 0) {
      // Process if no parent OR parent is already processed
      const toProcess = remainingDocs.filter(doc => {
        const pid = doc[parentField]
        if (!pid) return true
        return processedIds.has(pid.toString())
      })

      if (toProcess.length === 0 && remainingDocs.length > 0) {
        toProcess.push(...remainingDocs)
      }

      for (const doc of toProcess) {
        try {
          // Use lean() to get the raw data from DB to detect corruption bypassed by Mongoose casting
          const rawDoc = await Model.findById(doc._id).lean()
          if (rawDoc && rawDoc.tags) {
            const rawTags = rawDoc.tags
            const needsRepair = typeof rawTags === 'string' || (Array.isArray(rawTags) && rawTags.some((t: any) => typeof t === 'string'))

            if (needsRepair) {
              const tagsArray = Array.isArray(rawTags) ? rawTags : [rawTags]
              const repairedTags = tagsArray.map((t: any) => {
                if (typeof t === 'string') return { title: t, slug: toSlug(t) }
                return t
              })
              // Direct collection update to bypass Mongoose validation while fixing corrupted data
              await Model.collection.updateOne({ _id: doc._id }, { $set: { tags: repairedTags } })
            }
          }

          const instance = await Model.findById(doc._id)
          if (instance) {
            // Document might need to re-calc path based on category or parent
            instance.markModified('slug')
            if (instance.parent) instance.markModified('parent')
            if (instance.categories) instance.markModified('categories')

            await instance.save()
            count++
          }
          processedIds.add(doc._id.toString())
        } catch (err: any) {
          results.errors.push(`${label} Error [ID:${doc._id}]: ${err.message}`)
        }
      }

      remainingDocs = remainingDocs.filter(doc => !processedIds.has(doc._id.toString()))
      round++
      if (round > 20) break
    }
    return count
  }

  const query = getQuery(event)
  const module = query.module

  try {
    if (!module || module === 'all' || module === 'content-categories') {
      results.contentCategories = await processCategories(ContentCategory, 'ContentCategory')
    }
    if (!module || module === 'all' || module === 'item-categories') {
      results.itemCategories = await processCategories(ItemCategory, 'ItemCategory')
    }
    if (!module || module === 'all' || module === 'contents') {
      results.contents = await processDocuments(Content, 'Content', 'parent')
    }
    if (!module || module === 'all' || module === 'items') {
      results.items = await processDocuments(Item, 'Item', '')
    }

    return {
      success: true,
      message: 'Recalculation completed successfully',
      data: results
    }
  } catch (err: any) {
    throw createError({
      statusCode: 500,
      statusMessage: err.message
    })
  }
})
