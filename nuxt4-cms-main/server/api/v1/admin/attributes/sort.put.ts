import { attributeService } from '~~/server/services/attributes.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!Array.isArray(body))
      throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Input must be an array of objects with id and sort.' })

    await attributeService.sortAttributes(body)
    return { success: true }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
