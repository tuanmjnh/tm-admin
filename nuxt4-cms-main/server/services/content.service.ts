import { Content, type IContentDocument } from '~~/server/models/Content'
import { historyService } from '~~/server/services/history.service'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'
import { normalizeProjection } from '~~/server/utils/mongo.helper'
import { toNormalize, escapeRegExp } from '~~/shared/utils/helper'
import { Types, type QueryFilter } from 'mongoose'

interface ContentFilterOptions {
  limit?: number
  skip?: number
  cursor?: string // Keyset Pagination
  keyword?: string // Search text
  lang?: string // Current language context
  type?: string[] // ['post', 'page', ...]
  status?: string[] // ['published', 'draft']
  categories?: string[]
  tags?: string[]
  format?: string[]
  author_id?: string
  isDeleted?: boolean
  published_before?: number
  sort?: Record<string, 1 | -1>
  projection?: string | string[]
}

export const contentService = {
  /**
   * Centralized Content Creation (Pages, Posts, etc)
   */
  async createContent(type: 'page' | 'post', data: any, currentUser: any, ip: string | null = null) {
    const dataToSave = { ...data, type }

    // Sync keywords/tags
    if (dataToSave.seo?.keywords) {
      dataToSave.seo.keywords = await keywordService.syncKeywords(dataToSave.seo.keywords, 'content')
    }
    if (dataToSave.tags && dataToSave.tags.length > 0) {
      dataToSave.tags = await keywordService.syncTags(dataToSave.tags, 'content')
    }

    // Sync attributes
    if (dataToSave.attributes && dataToSave.attributes.length > 0) {
      await attributeService.syncAttributes(dataToSave.attributes, 'content')
    }

    // Author snapshot
    if (!dataToSave.author) {
      dataToSave.author = {
        userId: currentUser?.userId,
        name: currentUser?.profile?.fullName || currentUser?.username,
        avatar: typeof currentUser?.profile?.avatar === 'string' ? currentUser.profile.avatar : currentUser?.profile?.avatar?.url,
        url: ''
      }
    }

    // Publishing logic
    if (dataToSave.status === 'published' && !dataToSave.publishedAt) {
      dataToSave.publishedAt = Date.now()
    }

    const item = await Content.create(dataToSave)

    // Log history
    await historyService.logChange({
      model: Content,
      docId: item._id.toString(),
      actor: currentUser,
      ip,
      before: null,
      after: item.toObject(),
      action: 'create'
    })

    return item
  },

  /**
   * Centralized Content Update
   */
  async updateContent(id: string, data: any, currentUser: any, ip: string | null = null) {
    const existing = await Content.findById(id)
    if (!existing) throw createError({ statusCode: 404, message: 'Content not found' })

    const before = existing.toObject()
    const updateData = { ...data }

    // Logic from API: force date if status changed to published
    if (updateData.status === 'published' && existing.status !== 'published' && !updateData.publishedAt) {
      updateData.publishedAt = Date.now()
    }

    // Protection: Remove system fields
    delete updateData._id
    delete updateData.__v
    delete updateData.createdAt
    delete updateData.updatedAt
    delete updateData.history

    // Sync keywords/tags
    if (updateData.seo?.keywords) {
      updateData.seo.keywords = await keywordService.syncKeywords(updateData.seo.keywords, 'content')
    }
    if (updateData.tags && updateData.tags.length > 0) {
      updateData.tags = await keywordService.syncTags(updateData.tags, 'content')
    }

    // Sync attributes
    if (updateData.attributes && updateData.attributes.length > 0) {
      await attributeService.syncAttributes(updateData.attributes, 'content')
    }

    existing.set(updateData)
    const item = await existing.save()

    if (!item) throw createError({ statusCode: 404, message: 'Content not found' })

    await item.populate([
      { path: 'categories', select: 'title slug' }
    ])

    // Log history (already fetched 'before' on line 84)
    await historyService.logChange({
      model: Content,
      docId: id,
      actor: currentUser,
      ip,
      before,
      after: item.toObject(),
      action: 'update'
    })

    return item
  },

  /**
   * Get Individual Content (by ID or Slug)
   */
  async getContent(idOrSlug: string, type?: 'page' | 'post') {
    const filter: any = { isDeleted: false }
    if (type) filter.type = type

    if (idOrSlug.match(/^[0-9a-fA-F]{24}$/)) {
      filter._id = idOrSlug
    } else {
      filter.$or = [
        { 'slug.en': idOrSlug },
        { 'slug.vi': idOrSlug }
      ]
    }

    const qb = Content.findOne(filter).select('-history')
    qb.populate('author', 'username profile.fullName profile.avatar')
    qb.populate('categories', 'title slug description')
    qb.populate('parent', 'title slug')

    const item = await qb.lean()
    if (!item) throw createError({ statusCode: 404, message: 'Content not found' })
    return item
  },

  /**
   * Soft Delete Content
   */
  async deleteContent(id: string, currentUser: any, ip: string | null = null) {
    const existing = await Content.findById(id)
    if (!existing) throw createError({ statusCode: 404, message: 'Content not found' })

    const before = existing.toObject()
    const item = await Content.findByIdAndUpdate(
      id,
      { isDeleted: true, deletedAt: Date.now() },
      { returnDocument: 'after' }
    )

    if (!item) throw createError({ statusCode: 404, message: 'Content not found' })

    // Log history
    await historyService.logChange({
      model: Content,
      docId: id,
      actor: currentUser,
      ip,
      before,
      after: null, // Mark as deleted in final state
      action: 'delete'
    })

    return item
  },

  /**
   * Bulk Toggle Soft Delete or Permanent Hard Delete
   */
  async bulkDelete(ids: string[], isDeleted: boolean, currentUser: any, ip: string | null = null, permanently = false) {
    if (permanently) {
      const res = await Content.deleteMany({ _id: { $in: ids } })
      return { count: res.deletedCount }
    }

    const res = await Content.updateMany(
      { _id: { $in: ids } },
      {
        $set: {
          isDeleted,
          deletedAt: isDeleted ? Date.now() : null
        }
      }
    )

    return { count: res.modifiedCount }
  },

  /**
   * Bulk Update Status
   */
  async bulkUpdateStatus(ids: string[], status: string, currentUser: any, ip: string | null = null) {
    const updateData: any = { status }
    if (status === 'published') updateData.publishedAt = Date.now()

    const res = await Content.updateMany(
      { _id: { $in: ids } },
      { $set: updateData }
    )
    return { count: res.modifiedCount }
  },

  /**
   * Check if slug exists
   */
  async checkSlug(slugs: Record<string, string>, type?: string, excludeId?: string) {
    const query: any = { isDeleted: false }
    if (type) query.type = type
    if (excludeId) query._id = { $ne: excludeId }

    const slugQueries = Object.entries(slugs)
      .filter(([_, val]) => !!val)
      .map(([lang, val]) => ({
        [`slug.${lang}`]: val
      }))

    if (slugQueries.length === 0) return false

    const exists = await Content.exists({
      ...query,
      $or: slugQueries
    })
    return !!exists
  },

  /**
   * Bulk Update Hierarchy & Sort Order
   */
  async bulkUpdateOrder(updates: { _id: string, parent?: string | null, sort?: number }[], type?: 'page' | 'post') {
    const operations = updates.map(update => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(update._id), ...(type ? { type } : {}) },
        update: {
          $set: {
            parent: update.parent ? new Types.ObjectId(update.parent) : (update.parent === null ? null : undefined),
            sort: update.sort
          }
        }
      }
    }))

    if (operations.length === 0) return { count: 0 }
    const result = await Content.bulkWrite(operations)
    return { count: result.modifiedCount }
  },

  /**
   * Query posts with advanced filtering, sorting and keyset pagination
   */
  async queryPosts(options: ContentFilterOptions) {
    const limit = Math.max(1, Math.min(50, options.limit || 10))
    const query: QueryFilter<IContentDocument> = {}

    // 1. Basic Filters
    query.isDeleted = options.isDeleted !== undefined ? options.isDeleted : false

    if (options.type && options.type.length > 0) {
      query.type = { $in: options.type }
    }

    if (options.status && options.status.length > 0) {
      query.status = { $in: options.status }
    }

    if (options.categories && options.categories.length > 0) {
      query.categories = { $in: options.categories }
    }

    if (options.tags && options.tags.length > 0) {
      query['tags.slug'] = { $in: options.tags }
    }

    if (options.format && options.format.length > 0) {
      query.format = { $in: options.format }
    }

    if (options.author_id) {
      query['author.userId'] = options.author_id
    }

    if (options.published_before) {
      query.publishedAt = { $lte: options.published_before }
    }

    // 2. Optimized Text Search using searchString
    if (options.keyword) {
      const normalizedKeyword = toNormalize(options.keyword)
      if (normalizedKeyword) {
        query.searchString = { $regex: escapeRegExp(normalizedKeyword), $options: 'i' }
      }
    }

    // 3. Keyset Pagination Logic
    const sort: Record<string, 1 | -1> = (options.sort && Object.keys(options.sort).length) ? options.sort : { createdAt: -1, _id: -1 }
    const sortKeys = Object.keys(sort)
    const primaryKey = sortKeys[0] || 'createdAt'
    const sortDir = primaryKey ? sort[primaryKey] : -1

    let isCursorApplied = false
    if (options.cursor && (primaryKey === 'publishedAt' || primaryKey === 'createdAt')) {
      try {
        const decoded = Buffer.from(options.cursor, 'base64').toString('utf-8')
        const [lastValStr, lastId] = decoded.split('_')
        const lastVal = Number(lastValStr)

        if (!isNaN(lastVal) && lastId) {
          if (sortDir === -1) {
            query.$or = [
              { [primaryKey]: { $lt: lastVal } },
              { [primaryKey]: lastVal, _id: { $lt: new Types.ObjectId(lastId) } }
            ]
          } else {
            query.$or = [
              { [primaryKey]: { $gt: lastVal } },
              { [primaryKey]: lastVal, _id: { $gt: new Types.ObjectId(lastId) } }
            ]
          }
          isCursorApplied = true
        }
      } catch (e) {
        console.warn('Invalid cursor:', options.cursor)
      }
    }

    // Execute Query
    const qb = Content.find(query).sort(sort)
    const projection = normalizeProjection(options.projection) || '-history'
    qb.select(projection)

    if (!isCursorApplied && options.skip) {
      qb.skip(options.skip)
    }

    // Auto-populate for pages/posts
    qb.populate('author', 'name avatar')
    qb.populate('categories', 'title slug color icon')

    const data = await qb.limit(limit).lean()

    // Generate Next Cursor
    let nextCursor: string | null = null
    if (data.length === limit) {
      const lastItem = data[data.length - 1] as any
      const lastVal = lastItem[primaryKey] || 0
      const cursorString = `${lastVal}_${lastItem._id}`
      nextCursor = Buffer.from(cursorString).toString('base64')
    }

    return {
      success: true,
      data,
      nextCursor,
      hasMore: data.length === limit
    }
  }
}
