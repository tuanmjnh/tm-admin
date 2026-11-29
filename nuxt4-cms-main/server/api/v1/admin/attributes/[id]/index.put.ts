import { createAttributeSchema } from '~~/shared/schemas/attribute'
import { attributeService } from '~~/server/services/attributes.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id as string
  const data = await readValidatedBody(event, body => createAttributeSchema((k: string) => k).partial().parse(body))

  delete data._id

  try {
    const attribute = await attributeService.updateAttribute(
      id,
      data,
      event.context.user,
      getRequestIP(event, { xForwardedFor: true }) || null
    )
    return { success: true, data: attribute }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
