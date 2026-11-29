import { attributeService } from '~~/server/services/attributes.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { title, excludeId, type } = body

    const exists = await attributeService.checkAttribute(title, type, excludeId)

    return {
      success: true,
      data: { title: exists }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
