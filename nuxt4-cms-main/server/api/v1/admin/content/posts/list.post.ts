import { contentService } from '~~/server/services/content.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const limit = body.limit || 20
    const cursor = body.cursor
    // Sort logic
    let sort = body.sort || '-publishedAt'
    if (typeof sort === 'object') {
      const key = Object.keys(sort)[0]
      if (key) sort = { [key]: sort[key] }
    } else if (typeof sort === 'string') {
      const isDesc = sort.startsWith('-')
      const key = sort.replace(/^-/, '')
      sort = { [key]: isDesc ? -1 : 1 }
    }

    const toArray = (val: any) => {
      if (!val) return undefined
      return Array.isArray(val) ? val : [val]
    }

    return await contentService.queryPosts({
      type: toArray(body.type) || ['post'],
      limit,
      cursor,
      keyword: body.q,
      status: toArray(body.status),
      categories: toArray(body.category || body.categories),
      tags: toArray(body.tag || body.tags),
      format: toArray(body.format),
      author_id: body.author,
      isDeleted: body.isDeleted !== undefined ? body.isDeleted : body.is_deleted,
      sort,
      projection: body.projection
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
