import { createContentCategorySchema } from '~~/shared/schemas/contentCategory'
import { ContentCategory } from '~~/server/models/ContentCategory'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  try {
    const currentUser = event.context.user
    const body = await readBody(event)

    // Normalize type
    if (body.type) body.type = body.type || 'post'

    const data = createContentCategorySchema((k: string) => k).partial().parse(body) as any
    const { _id, history, createdAt, updatedAt, ...updatePayload } = data

    // Process tags and keywords
    if (updatePayload.tags && updatePayload.tags.length > 0)
      updatePayload.tags = await keywordService.syncTags(updatePayload.tags, 'content')

    if (updatePayload.seo?.keywords)
      updatePayload.seo.keywords = await keywordService.syncKeywords(updatePayload.seo.keywords, 'content')

    // Process attributes
    if (updatePayload.attributes && updatePayload.attributes.length > 0)
      await attributeService.syncAttributes(updatePayload.attributes, 'content')
    const item = await ContentCategory.findById(id) as any
    if (!item) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Category not found' })

    const before = item.toObject()
    item.set(updatePayload)
    await item.save()

    // Log history
    await historyService.logChange({
      model: ContentCategory,
      docId: id as string,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: before,
      after: item.toObject(),
      action: 'update'
    })

    await item.populate('pid', 'title slug')

    return { success: true, data: item.toJSON() }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.code === 11000) throw createError({ statusCode: 400, statusMessage: 'error.exist_slug', message: 'Slug already exists' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
