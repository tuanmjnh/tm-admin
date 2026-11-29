import { ContentCategory } from '~~/server/models/ContentCategory'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    // body is array of { _id, parent, sort }

    if (!Array.isArray(body)) {
      throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Invalid body, expected array' })
    }

    const results = await Promise.all(body.map(async (item) => {
      const doc = await ContentCategory.findById(item._id)
      if (doc) {
        doc.pid = item.pid || null
        doc.sort = item.sort ?? doc.sort
        await doc.save()
        return true
      }
      return false
    }))

    const modifiedCount = results.filter(Boolean).length
    return { success: true, data: modifiedCount }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
