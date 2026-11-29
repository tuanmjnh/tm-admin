import { historyService } from '~~/server/services/history.service'
import { createItemCategorySchema } from '~~/shared/schemas/ItemCategory'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    const data = createItemCategorySchema((k: string) => k).parse(body) as any

    // Process tags and keywords
    if (data.tags && data.tags.length > 0)
      data.tags = await keywordService.syncTags(data.tags, 'item')

    if (data.seo?.keywords)
      data.seo.keywords = await keywordService.syncKeywords(data.seo.keywords, 'item')

    // Process attributes
    if (data.attributes && data.attributes.length > 0)
      await attributeService.syncAttributes(data.attributes, 'item')

    const itemCategory = await ItemCategory.create({ ...data })
    // Log history
    await historyService.logChange({
      model: ItemCategory,
      docId: itemCategory._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: itemCategory.toObject(),
      action: 'create'
    })

    // Populate for response
    await itemCategory.populate([
      { path: 'pid', select: 'title slug' }
    ])

    return { success: true, data: itemCategory.toJSON() }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.code === 11000) throw createError({ statusCode: 400, statusMessage: 'error.exist_slug', message: 'Slug already exists' })
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
