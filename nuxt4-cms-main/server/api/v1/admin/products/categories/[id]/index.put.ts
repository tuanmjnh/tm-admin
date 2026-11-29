import { createItemCategorySchema } from '~~/shared/schemas/ItemCategory'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    const data = createItemCategorySchema((k: string) => k).partial().parse(body) as any
    const { _id, history, createdAt, updatedAt, ...updatePayload } = data

    // Process tags and keywords
    if (updatePayload.tags && updatePayload.tags.length > 0)
      updatePayload.tags = await keywordService.syncTags(updatePayload.tags, 'item')

    if (updatePayload.seo?.keywords)
      updatePayload.seo.keywords = await keywordService.syncKeywords(updatePayload.seo.keywords, 'item')

    // Process attributes
    if (updatePayload.attributes && updatePayload.attributes.length > 0)
      await attributeService.syncAttributes(updatePayload.attributes, 'item')

    const before = await ItemCategory.findById(id)
    if (!before) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Category not found' })

    const beforeData = before.toObject()

    // Use .set() and .save() to trigger pre-save hooks (like searchString, fullPath)
    before.set(updatePayload)
    const itemCategory = await before.save()

    if (!itemCategory) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Category not found' })

    // Log history
    await historyService.logChange({
      model: ItemCategory,
      docId: id as string,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: beforeData,
      after: itemCategory.toObject(),
      action: 'update'
    })

    await itemCategory.populate('pid', 'title slug')

    return { success: true, data: itemCategory }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.code === 11000) throw createError({ statusCode: 400, statusMessage: 'error.exist_slug', message: 'Slug already exists' })
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
