import { historyService } from '~~/server/services/history.service'
import { Item } from '~~/server/models/Item'
import { keywordService } from '~~/server/services/keywords.service'
import { attributeService } from '~~/server/services/attributes.service'
import { createItemSchema } from '~~/shared/schemas/item'

export default defineEventHandler(async (event) => {
  // TODO: Add admin check
  const id = getRouterParam(event, 'id')
  const body = await readValidatedBody(event, body => createItemSchema((k: string) => k).parse(body))

  // Remove system fields to prevent overwrite
  delete (body as any)._id
  delete (body as any).createdAt
  delete (body as any).updatedAt
  delete (body as any).history

  try {
    // Process tags and keywords
    if (body.tags && body.tags.length > 0) body.tags = await keywordService.syncTags(body.tags, 'item')
    if (body.seo && body.seo.keywords) body.seo.keywords = await keywordService.syncKeywords(body.seo.keywords, 'item')

    // Process attributes
    if (body.attributes && body.attributes.length > 0) await attributeService.syncAttributes(body.attributes, 'item')
    if (body.options && body.options.length > 0) await attributeService.syncOptions(body.options)

    const item = await Item.findById(id)
    if (!item) throw createError({ statusCode: 404, message: 'Item not found' })

    const beforeData = item.toObject()

    // Use .set() and .save() to trigger pre-save hooks (like searchString, fullPath)
    item.set(body)
    await item.save()

    // Log history
    await historyService.logChange({
      model: Item,
      docId: id as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: beforeData,
      after: item.toObject(),
      action: 'update'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
