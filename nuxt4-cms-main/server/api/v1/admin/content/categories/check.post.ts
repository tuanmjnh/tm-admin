import { ContentCategory } from '~~/server/models/ContentCategory'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { slug, excludeId } = body
    const result = { slug: false }

    const query: any = { isDeleted: { $ne: true } }
    if (excludeId) query._id = { $ne: excludeId }

    if (slug && typeof slug === 'object') {
      const slugQueries = Object.entries(slug)
        .filter(([_, val]) => !!val)
        .map(([lang, val]) => ({
          [`slug.${lang}`]: val
        }))

      if (slugQueries.length > 0) {
        const exists = await ContentCategory.exists({
          ...query,
          $or: slugQueries
        })
        result.slug = !!exists
      }
    }

    return { success: true, data: result }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
