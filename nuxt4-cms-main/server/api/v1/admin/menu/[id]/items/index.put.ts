import { MenuItem } from '~~/server/models/MenuItem'
import mongoose from 'mongoose'

export default defineEventHandler(async (event) => {
  try {
    const menuId = getRouterParam(event, 'id')
    if (!menuId)
      throw createError({ statusCode: 400, message: 'Menu ID required', statusMessage: 'error.validation' })

    const body = await readBody(event)
    const { items } = body // Array of { id, pid, sort, ...allFields }

    const realMenuId = new mongoose.Types.ObjectId(menuId)

    if (!Array.isArray(items))
      throw createError({ statusCode: 400, message: 'Invalid items array', statusMessage: 'error.validation' })

    // Map all incoming IDs (including temp_ ones) to ObjectIds for correct linking
    const idMap: Record<string, mongoose.Types.ObjectId> = {}
    for (const item of items) {
      if (item._id && mongoose.isValidObjectId(item._id)) {
        idMap[item._id] = new mongoose.Types.ObjectId(item._id)
      } else {
        idMap[item._id] = new mongoose.Types.ObjectId()
      }
    }

    // Prepare bulk operations
    const updateOps = items.map((item) => {
      const realId = idMap[item._id]

      // Resolve parent ID: prioritize mapped internal temp IDs, then valid external IDs, else null
      let realPid = null
      if (item.pid && item.pid !== item._id) {
        if (idMap[item.pid]) {
          realPid = idMap[item.pid]
        } else if (mongoose.isValidObjectId(item.pid)) {
          realPid = new mongoose.Types.ObjectId(item.pid)
        }
      }

      // Resolve refId: ensure it's a valid ObjectId or null
      let realRefId = null
      if (item.refId && mongoose.isValidObjectId(item.refId)) {
        realRefId = new mongoose.Types.ObjectId(item.refId)
      }

      return {
        updateOne: {
          filter: { _id: realId },
          update: {
            $set: {
              menu: realMenuId,
              pid: realPid,
              sort: item.sort,
              title: item.title,
              type: item.type,
              url: item.url,
              refId: realRefId,
              tags: Array.isArray(item.tags)
                ? item.tags.filter((t: any) => mongoose.isValidObjectId(t)).map((t: any) => new mongoose.Types.ObjectId(t))
                : [],
              target: item.target,
              icon: item.icon,
              cssClass: item.cssClass,
              isVisible: item.isVisible !== false,
              permission: {
                type: item.permission?.type || 'public',
                roles: Array.isArray(item.permission?.roles)
                  ? item.permission.roles.filter((r: any) => mongoose.isValidObjectId(r)).map((r: any) => new mongoose.Types.ObjectId(r))
                  : []
              }
            }
          },
          upsert: true
        }
      }
    })

    // 1. Perform Sync (Update/Insert)
    if (updateOps.length > 0) {
      await MenuItem.bulkWrite(updateOps)
    }

    // 2. Cleanup Missing Items
    const validIds = Object.values(idMap)
    await MenuItem.deleteMany({
      menu: realMenuId,
      _id: { $nin: validIds }
    })

    return { success: true, message: 'Menu structure updated' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
