import { Connect } from '~~/server/models/Connect'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    const connect = await Connect.findByIdAndDelete(id)
    if (!connect)
      throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Connection not found' })

    return { success: true, message: 'Connection deleted successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
