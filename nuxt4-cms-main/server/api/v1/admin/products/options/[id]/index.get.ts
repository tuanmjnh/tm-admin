import { Option } from '~~/server/models/Option'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  try {
    const option = await Option.findById(id).select('-history')
    if (!option) throw createError({ statusCode: 404, statusMessage: 'error.not_found' })
    return { success: true, data: option }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
