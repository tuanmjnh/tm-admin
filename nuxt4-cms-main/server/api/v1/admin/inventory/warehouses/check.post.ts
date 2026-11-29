import { Warehouse } from '~~/server/models/Warehouse'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { code, excludeId } = body

    if (!code) return { exists: false }

    const query: any = {
      code: { $regex: new RegExp(`^${String(code).trim()}$`, 'i') },
      isDeleted: false
    }

    if (excludeId && typeof excludeId === 'string' && excludeId.match(/^[0-9a-fA-F]{24}$/)) {
      query._id = { $ne: excludeId }
    }

    const existing = await Warehouse.findOne(query).select('_id').lean()

    return { exists: !!existing }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
