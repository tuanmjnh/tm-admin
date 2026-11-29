import { customerService } from '~~/server/services/customer.service'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) {
      throw createError({ statusCode: 400, message: 'Missing ID' })
    }
    const body = await readBody(event)
    const currentUser = event.context.user
    const operatorId = currentUser?.userId
    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined

    const result = await customerService.updateCustomer(id, body, operatorId, ip)

    return { success: true, data: result }
  } catch (error: any) {
    if (error.name === 'ZodError') {
      throw createError({ statusCode: 400, message: 'Validation error', data: error.errors })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
