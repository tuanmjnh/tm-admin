import { quotationService } from '~~/server/services/quotation.service'
import { updateAdminQuotationSchema } from '~~/shared/schemas/quotation'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'error.unauthorized',
      message: 'Unauthorized'
    })
  }

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.missing_quotation_id',
      message: 'Missing quotation ID'
    })
  }

  try {
    const body = await readBody(event)
    const t = (k: string, d?: string) => d || k
    const validatedData = updateAdminQuotationSchema(t).parse(body)
    const ip = getRequestIP(event, { xForwardedFor: true }) || null

    const updated = await quotationService.updateQuotation(id, validatedData, user, false, ip)

    return {
      success: true,
      data: updated
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 400,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to update quotation'
    })
  }
})
