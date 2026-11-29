import { Option } from '~~/server/models/Option'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const ids = Array.isArray(body.ids) ? body.ids : []
  const isDeleted = typeof body.isDeleted === 'boolean' ? body.isDeleted : true

  if (!ids || ids.length === 0)
    throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'IDs required' })

  try {
    const result = await Option.updateMany(
      { _id: { $in: ids } },
      { $set: { isDeleted } }
    )
    return { success: true, count: result.modifiedCount }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
