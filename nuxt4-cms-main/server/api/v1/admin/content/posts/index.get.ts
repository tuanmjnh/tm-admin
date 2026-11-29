import { contentService } from '~~/server/services/content.service'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)

    return await contentService.queryPosts({
      type: query.type ? [query.type as string] : ['post'],
      limit: query.limit ? Number(query.limit) : 10,
      cursor: query.cursor as string,
      keyword: query.search as string,
      status: query.status ? [query.status as string] : undefined,
      category_ids: query.category ? [query.category as string] : undefined,
      tag_ids: query.tag ? [query.tag as string] : undefined,
      author_id: query.author as string,
      sort: query.sort ? { [String(query.sort).replace(/^-/, '')]: (String(query.sort).startsWith('-') ? -1 : 1) } : undefined,
      projection: query.fields as string
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
