import type { AnyBulkWriteOperation } from 'mongoose'
import { SystemRoute, type ISystemRouteDocument } from '~~/server/models/SystemRoute'
import { routeService } from '~~/server/services/route.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const currentUser = event.context.user
    // body should be an array of { _id, parent, sort }
    if (!Array.isArray(body))
      throw createError({ statusCode: 400, message: 'Invalid body, expected array', statusMessage: 'error.validation' })

    const operations: AnyBulkWriteOperation<ISystemRouteDocument>[] = body.map((item) => {
      return {
        updateOne: {
          filter: { _id: item._id },
          update: {
            $set: {
              parent: item.parent || null,
              sort: item.sort
            },
            $push: {
              history: {
                at: Date.now(),
                by: currentUser.userId,
                ip: getRequestIP(event, { xForwardedFor: true }) || null,
                action: 'reorder'
              }
            }
          }
        }
      }
    })

    if (operations.length > 0) {
      await SystemRoute.bulkWrite(operations)
      await routeService.reload() // Reload cache
    }

    return { success: true, message: 'Routes updated successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
