import { CustomerSegment } from '~~/server/models/CustomerSegment'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  try {
    const item = await CustomerSegment.findByIdAndDelete(id)
    if (!item) throw createError({ statusCode: 404, message: 'Segment not found' })
    return { success: true, message: 'Deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
