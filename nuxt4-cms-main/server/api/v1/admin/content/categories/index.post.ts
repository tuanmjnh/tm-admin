import { ContentCategory } from '~~/server/models/ContentCategory'
import { createContentCategorySchema } from '~~/shared/schemas/contentCategory'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)

    // Normalize type to post based on previous request to consistently represent 'post' content
    body.type = body.type || 'post'
    const data = createContentCategorySchema((k: string) => k).parse(body) as any

    // Process tags and keywords
    if (data.tags && data.tags.length > 0)
      data.tags = await keywordService.syncTags(data.tags, 'content')

    if (data.seo?.keywords)
      data.seo.keywords = await keywordService.syncKeywords(data.seo.keywords, 'content')

    // Process attributes
    if (data.attributes && data.attributes.length > 0)
      await attributeService.syncAttributes(data.attributes, 'content')

    const item = await ContentCategory.create({
      ...data
    })

    // Log history
    await historyService.logChange({
      model: ContentCategory,
      docId: item._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: item.toObject(),
      action: 'create'
    })

    // Populate for response
    await item.populate([
      { path: 'pid', select: 'title slug' }
    ])

    return { success: true, data: item.toJSON() }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.code === 11000) throw createError({ statusCode: 400, statusMessage: 'error.exist_slug', message: 'Slug already exists' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
