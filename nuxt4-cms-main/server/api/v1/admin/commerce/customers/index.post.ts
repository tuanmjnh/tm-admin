import { customerService } from '~~/server/services/customer.service'
import { createCustomerSchema } from '~~/shared/schemas/customer'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)

    // Validate Customer form data
    const t = (key: string) => key
    const customerSchema = createCustomerSchema(t)
    const customerValidation = customerSchema.safeParse({ ...body, code: body.code || 'TEMP' })

    if (!customerValidation.success) {
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: customerValidation.error })
    }

    const operatorId = event.context.user?.userId
    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined

    const result = await customerService.createCustomer(body, operatorId, ip)

    return {
      success: true,
      data: result
    }
  } catch (error: any) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || 'field'
      throw createError({ statusCode: 400, message: `error.exist_${field}`, statusMessage: `${field} already exists` })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
