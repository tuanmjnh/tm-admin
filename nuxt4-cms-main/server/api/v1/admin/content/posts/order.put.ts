import { contentService } from '~~/server/services/content.service'
import { z } from 'zod'

const updateOrderSchema = z.array(z.object({
  _id: z.string(),
  parent: z.string().nullable().optional(),
  sort: z.number().optional()
}))

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const updates = updateOrderSchema.parse(body)
    if (!updates.length) return { success: true, data: 0 }

    const result = await contentService.bulkUpdateOrder(updates, 'post')

    return { success: true, data: result.count }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, statusMessage: 'error.validation', message: error.errors })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
