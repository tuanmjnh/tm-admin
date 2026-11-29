import { quotationService } from '~~/server/services/quotation.service'
import { createCustomerQuotationSchema } from '~~/shared/schemas/quotation'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user || (!user.customerId && !user.isRoot)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'error.customer_account_required',
      message: 'Customer authentication required'
    })
  }

  try {
    const body = await readBody(event)
    const t = (k: string, d?: string) => d || k
    const validatedData = createCustomerQuotationSchema(t).parse(body)

    const quotation = await quotationService.createQuotation(validatedData, user, true)

    return {
      success: true,
      data: quotation
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 400,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to create quotation request'
    })
  }
})
