import { historyService } from '~~/server/services/history.service'
import { Item } from '~~/server/models/Item'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'
import { createItemSchema } from '~~/shared/schemas/item'

export default defineEventHandler(async (event) => {
  // TODO: Add admin check
  const body = await readValidatedBody(event, body => createItemSchema((k: string) => k).parse(body)) as any

  try {
    // Validate localized fields - Schema already checks structure, but maybe we keep specific logic
    // if needed. Factory schema handles basic structure.

    // Process syncs
    if (body.tags && body.tags.length > 0) body.tags = await keywordService.syncTags(body.tags, 'item')
    if (body.seo && body.seo.keywords) body.seo.keywords = await keywordService.syncKeywords(body.seo.keywords, 'item')
    if (body.attributes && body.attributes.length > 0)
      await attributeService.syncAttributes(body.attributes, 'item')
    if (body.options && body.options.length > 0)
      await attributeService.syncOptions(body.options)

    const currentUser = event.context.user

    const item = await Item.create({ ...body })
    // Log history
    await historyService.logChange({
      model: Item,
      docId: item._id,
      actor: currentUser,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: item.toObject(),
      action: 'create'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
