import { Role } from '~~/server/models/Role'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    if (typeof body.ids === 'string') body.ids = [body.ids]

    const result = await Role.deleteMany({ _id: { $in: body.ids } })

    return { success: true, message: 'Roles deleted permanently', data: result.deletedCount }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
