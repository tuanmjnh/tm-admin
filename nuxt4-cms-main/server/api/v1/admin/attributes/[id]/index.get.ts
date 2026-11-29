import { attributeService } from '~~/server/services/attributes.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id as string

  try {
    const attribute = await attributeService.getAttribute(id)
    return { success: true, data: attribute }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
