import { Role } from '~~/server/models/Role'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { title, code, excludeId } = body

    if (!title && !code) {
      return { exists: false }
    }

    const query: any = {
      isDeleted: false
    }

    if (code) {
      query.code = String(code).trim().toUpperCase()
    } else if (title) {
      // Still allow checking title if needed, or primarily code
      query.title = { $regex: new RegExp(`^${String(title).trim()}$`, 'i') }
    }

    if (excludeId && typeof excludeId === 'string' && excludeId.match(/^[0-9a-fA-F]{24}$/)) {
      query._id = { $ne: excludeId }
    }

    const existing = await Role.findOne(query).select('_id').lean()

    return { exists: !!existing }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
