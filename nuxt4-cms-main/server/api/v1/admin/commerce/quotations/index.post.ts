import { quotationService } from '~~/server/services/quotation.service'
import { createAdminQuotationSchema } from '~~/shared/schemas/quotation'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'error.unauthorized',
      message: 'Unauthorized'
    })
  }

  try {
    const body = await readBody(event)
    const t = (k: string, d?: string) => d || k
    const validatedData = createAdminQuotationSchema(t).parse(body)

    const quotation = await quotationService.createQuotation(validatedData, user, false)

    return {
      success: true,
      data: quotation
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 400,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to create quotation'
    })
  }
})
