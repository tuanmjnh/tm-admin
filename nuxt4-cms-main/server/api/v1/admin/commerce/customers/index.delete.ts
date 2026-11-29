import { customerService } from '~~/server/services/customer.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    const ids = Array.isArray(body.ids) ? body.ids : [body.ids]

    const deletedCount = await customerService.deleteCustomers(ids)

    return { success: true, message: 'Customers deleted permanently', data: deletedCount }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
