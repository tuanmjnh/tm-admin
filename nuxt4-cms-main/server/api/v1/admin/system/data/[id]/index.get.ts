import { SystemData } from '~~/server/models/SystemData'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'ID required', statusMessage: 'error.validation' })

    const item = await SystemData.findById(id).select('-history')
    if (!item) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Not found' })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
