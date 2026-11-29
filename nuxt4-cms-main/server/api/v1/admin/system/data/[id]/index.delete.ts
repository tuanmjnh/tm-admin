import { SystemData } from '~~/server/models/SystemData'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'ID required' })

    const item = await SystemData.findByIdAndDelete(id)
    if (!item) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Not found' })

    return { success: true, message: 'Deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
