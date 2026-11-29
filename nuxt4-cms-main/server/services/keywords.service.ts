import { Keywords } from '~~/server/models/Keywords'
import { toSlug } from '~~/shared/utils/helper'
import { configService } from '~~/server/services/config.service'
import { mongoService, normalizeProjection } from '~~/server/utils/mongo.helper'
import { historyService } from '~~/server/services/history.service'

export const keywordService = {
  async getKeywordsList(query: any) {
    let limit = 20
    if (query.limit) limit = parseInt(query.limit as string)
    const page = parseInt(query.page as string) || 1
    const skip = (page - 1) * limit
    const projection = normalizeProjection(query.fields as string) || '-history'
    const filter: any = { isDeleted: false }
    if (query.type) filter.type = query.type
    if (query.search) filter.$text = { $search: query.search }

    // Scope Logic: 'item' includes ['item', 'all']
    if (query.scope) {
      if (query.scope === 'item') filter.scope = { $in: ['item', 'share'] }
      else if (query.scope === 'content') filter.scope = { $in: ['content', 'share'] }
      else filter.scope = query.scope
    }

    const [keywords, total] = await Promise.all([
      Keywords.find(filter)
        .select(projection)
        .sort({ count: -1, createdAt: -1 }) // Popular first
        .skip(skip)
        .limit(limit)
        .lean(),
      Keywords.countDocuments(filter)
    ])

    return {
      success: true,
      data: keywords,
      pagination: {
        total,
        page,
        limit,
        pages: limit > 0 ? Math.ceil(total / limit) : 1
      }
    }
  },

  async getKeywords(body: any) {
    const filter: any = { isDeleted: body.isDeleted ?? false }
    const q = body.q || body.search
    if (q) {
      filter.title = { $regex: q, $options: 'i' }
    }
    if (body.type) filter.type = body.type

    // Scope Logic: supports string or array. 'item' includes ['item', 'share'], 'content' includes ['content', 'share']
    if (body.scope && body.scope !== 'all') {
      const inputScopes = Array.isArray(body.scope) ? body.scope : [body.scope]
      const expandedScopes = new Set<string>()

      for (const s of inputScopes) {
        if (!s || s === 'all') continue
        if (s === 'item') {
          expandedScopes.add('item')
          expandedScopes.add('share')
        } else if (s === 'content') {
          expandedScopes.add('content')
          expandedScopes.add('share')
        } else {
          expandedScopes.add(s)
        }
      }

      if (expandedScopes.size > 0) {
        filter.scope = { $in: Array.from(expandedScopes) }
      }
    }

    const [res, total] = await Promise.all([
      mongoService.getPaginationList({
        model: Keywords,
        query: filter,
        fields: body.fields || body.projection || '-history',
        sort: body.sort || '-createdAt',
        limit: body.limit,
        cursor: body.cursor
      }),
      Keywords.countDocuments(filter)
    ])

    return {
      ...res,
      total
    }
  },

  async getKeyword(id: string) {
    const item = await Keywords.findById(id).lean()
    if (!item) throw createError({ statusCode: 404, message: 'Keyword not found', statusMessage: 'error.not_found' })
    return item
  },

  async createKeyword(data: any, user: any, ip: string | null) {
    const slug = data.slug || toSlug(data.title)
    const keyword = await Keywords.create({ ...data, slug })

    await historyService.logChange({
      model: Keywords,
      docId: keyword._id,
      actor: user,
      ip,
      before: null,
      after: keyword.toObject(),
      action: 'create'
    })

    return keyword
  },

  async updateKeyword(id: string, data: any, user: any, ip: string | null) {
    const before = await Keywords.findById(id).lean()
    if (!before) throw createError({ statusCode: 404, message: 'Keyword not found', statusMessage: 'error.not_found' })

    const item = await Keywords.findByIdAndUpdate(
      id,
      { $set: data },
      { returnDocument: 'after' }
    ).lean()

    if (!item) throw createError({ statusCode: 404, message: 'Keyword not found', statusMessage: 'error.not_found' })

    await historyService.logChange({
      model: Keywords,
      docId: id,
      actor: user,
      ip,
      before,
      after: item,
      action: 'update'
    })

    return item
  },

  async updateKeywordsStatus(ids: string | string[], isDeleted: boolean, user: any, ip: string | null) {
    const idList = Array.isArray(ids) ? ids : [ids]
    const targetIsDeleted = isDeleted
    const actorId = user?.userId || user?._id || 'system'

    const docs = await Keywords.find({ _id: { $in: idList } }).lean()

    const result = await Keywords.updateMany(
      { _id: { $in: idList } },
      {
        $set: {
          isDeleted: targetIsDeleted,
          deletedAt: targetIsDeleted ? Date.now() : null
        }
      }
    )

    for (const doc of docs) {
      await historyService.logChange({
        model: Keywords,
        docId: doc._id,
        actor: user,
        ip,
        before: doc,
        after: { ...doc, isDeleted: targetIsDeleted },
        action: targetIsDeleted ? 'delete' : 'restore'
      })
    }

    return result
  },

  async deleteKeywords(ids: string | string[]) {
    const idList = Array.isArray(ids) ? ids : [ids]
    return await Keywords.deleteMany({ _id: { $in: idList } })
  },

  async syncKeywords<T extends string[] | Record<string, string[]>>(keywords: T, scope: 'content' | 'item' | 'share' = 'share'): Promise<T> {
    if (!keywords) return keywords

    const resolveItem = async (val: string) => {
      if (val.match(/^[0-9a-fA-F]{24}$/)) {
        const kw = await Keywords.findOne({ _id: val, type: 'keyword' }).lean()
        if (kw) return kw.title
      }
      return val
    }

    const processList = async (list: string[]) => {
      const resolved = await Promise.all(list.map(k => resolveItem(k)))
      return [...new Set(resolved.filter(k => k && typeof k === 'string'))]
    }

    let sanitized: any = keywords
    let allToSync: string[] = []

    if (Array.isArray(keywords)) {
      sanitized = await processList(keywords)
      allToSync = sanitized
    } else if (typeof keywords === 'object') {
      sanitized = {} as any
      for (const [lang, list] of Object.entries(keywords)) {
        if (Array.isArray(list)) {
          const processed = await processList(list)
          sanitized[lang] = processed
          allToSync.push(...processed)
        }
      }
      allToSync = [...new Set(allToSync)]
    }

    if (configService.get('sync_keywords_mode') === 'db' && allToSync.length > 0) {
      const operations = allToSync.map(keyword => {
        const slug = toSlug(keyword)
        return {
          updateOne: {
            filter: { slug, type: 'keyword' as const },
            update: {
              $setOnInsert: {
                title: keyword,
                slug,
                type: 'keyword' as const,
                scope,
                createdAt: Date.now()
              },
              $inc: { count: 1 },
              $set: { updatedAt: Date.now() }
            },
            upsert: true
          }
        }
      })
      await Keywords.bulkWrite(operations)
    }

    return sanitized as T
  },

  async syncTags(tags: any[], scope: 'content' | 'item' | 'share' = 'share', type: 'tag' | 'hashtag' = 'tag'): Promise<{ title: string, slug: string }[]> {
    if (!tags || tags.length === 0) return []

    const resultTags: { title: string, slug: string }[] = []
    const seenSlugs = new Set<string>()
    const toSync: { title: string, slug: string }[] = []

    for (const tagInput of tags) {
      let title = typeof tagInput === 'string' ? tagInput : undefined
      let slug = ''

      if (typeof tagInput === 'object' && tagInput !== null) {
        title = tagInput.title || tagInput.value || tagInput.name
        slug = tagInput.slug || ''

        // If missing title but has primitive _id value, fallback to it
        if (!title && tagInput._id) title = tagInput._id.toString()
      }

      if (!title || typeof title !== 'string') continue

      // Resolve if value is an ObjectId (Old array items or input fallback)
      if (title.match(/^[0-9a-fA-F]{24}$/)) {
        const exists = await Keywords.findOne({ _id: title, type }).lean() as Models.Keywords | null
        if (exists) {
          title = exists.title
          slug = exists.slug
        } else {
          continue // Invalid ID
        }
      }

      if (!slug) slug = toSlug(title as string)

      if (seenSlugs.has(slug)) continue
      seenSlugs.add(slug)

      resultTags.push({ title, slug })
      toSync.push({ title, slug })
    }

    if (configService.get('sync_keywords_mode') === 'db' && toSync.length > 0) {
      const operations = toSync.map(t => ({
        updateOne: {
          filter: { slug: t.slug, type },
          update: {
            $setOnInsert: {
              title: t.title,
              slug: t.slug,
              type,
              scope,
              createdAt: Date.now()
            },
            $inc: { count: 1 },
            $set: { updatedAt: Date.now() }
          },
          upsert: true
        }
      }))
      await Keywords.bulkWrite(operations).catch(() => { })
    }

    return resultTags
  }
}
