import { z } from 'zod'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { Types } from 'mongoose'

const updateOrderSchema = z.array(z.object({
  _id: z.string(),
  pid: z.string().nullable().optional(),
  sort: z.number().optional()
}))

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Unauthorized' })

    const body = await readBody(event)
    const updates = updateOrderSchema.parse(body)

    if (!updates.length) {
      return { success: true, data: 0 }
    }

    const results = await Promise.all(updates.map(async (update) => {
      const doc = await ItemCategory.findById(update._id)
      if (doc) {
        doc.pid = update.pid ? new Types.ObjectId(update.pid) : null
        doc.sort = update.sort ?? doc.sort
        await doc.save()
        return true
      }
      return false
    }))

    const modifiedCount = results.filter(Boolean).length

    return { success: true, data: modifiedCount }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, statusMessage: 'error.validation', message: error.errors })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
