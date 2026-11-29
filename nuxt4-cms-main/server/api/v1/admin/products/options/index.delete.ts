import { Option } from '~~/server/models/Option'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  // Check if body is array of strings or object with ids
  const ids = Array.isArray(body) ? body : body.ids

  if (!ids || ids.length === 0)
    throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'IDs required' })

  try {
    const result = await Option.deleteMany({ _id: { $in: ids } })
    return { success: true, count: result.deletedCount }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
