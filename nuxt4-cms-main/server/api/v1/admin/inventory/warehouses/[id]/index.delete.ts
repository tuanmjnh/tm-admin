import { Warehouse } from '~~/server/models/Warehouse'

export default defineEventHandler(async (event) => {
  // TODO: Add authorization check
  const id = getRouterParam(event, 'id')

  try {
    const warehouse = await Warehouse.findByIdAndDelete(id)
    if (!warehouse)
      throw createError({ statusCode: 404, message: 'error.not_found', statusMessage: 'error.not_found' })
    return { success: true, message: 'success.deleted' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
