import { Menu } from '~~/server/models/Menu'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!body.items || !Array.isArray(body.items))
      throw createError({ statusCode: 400, message: 'Items array is required', statusMessage: 'error.validation' })

    const updates = body.items.map((item: any) => ({
      updateOne: {
        filter: { _id: item._id },
        update: { $set: { sort: item.sort } }
      }
    }))

    let count = 0
    if (updates.length > 0) {
      const result = await Menu.bulkWrite(updates)
      count = result.modifiedCount
    }

    return { success: true, message: 'Menus sorted successfully', data: count }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
