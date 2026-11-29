import { CustomerSegment } from '~~/server/models/CustomerSegment'
import { Types } from 'mongoose'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!Array.isArray(body))
      throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Input must be an array of objects with id and sort.' })

    const bulkOps = body.map((item: { _id: string, sort: number }) => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(item._id) },
        update: { $set: { sort: item.sort } }
      }
    }))

    if (bulkOps.length > 0) await CustomerSegment.bulkWrite(bulkOps)
    return { success: true }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
