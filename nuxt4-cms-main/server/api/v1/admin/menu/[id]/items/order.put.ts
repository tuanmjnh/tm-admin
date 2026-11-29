import { MenuItem } from '~~/server/models/MenuItem'
import mongoose from 'mongoose'

export default defineEventHandler(async (event) => {
  try {
    const menuId = getRouterParam(event, 'id')
    if (!menuId)
      throw createError({ statusCode: 400, message: 'Menu ID required', statusMessage: 'error.validation' })

    const body = await readBody(event)
    const { items } = body // Array of { id, pid, sort, ...allFields }

    if (!Array.isArray(items))
      throw createError({ statusCode: 400, message: 'Invalid items array', statusMessage: 'error.validation' })

    const updateOps: any[] = []

    for (const item of items) {
      if (item._id && mongoose.isValidObjectId(item._id)) {
        const realId = new mongoose.Types.ObjectId(item._id)
        let realPid = null
        if (item.pid && mongoose.isValidObjectId(item.pid) && item.pid !== item._id) {
          realPid = new mongoose.Types.ObjectId(item.pid)
        }

        updateOps.push({
          updateOne: {
            filter: { _id: realId },
            update: {
              $set: {
                pid: realPid,
                sort: item.sort
              }
            }
          }
        })
      }
    }

    if (updateOps.length > 0)
      await MenuItem.bulkWrite(updateOps)

    return { success: true, message: 'Menu order updated' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
