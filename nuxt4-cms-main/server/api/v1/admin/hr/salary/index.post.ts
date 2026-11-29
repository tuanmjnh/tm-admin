import { SalaryConfig } from '~~/server/models/SalaryConfig'
import { createSalaryConfigSchema } from '~~/shared/schemas/hr'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const result = createSalaryConfigSchema((k: string) => k).safeParse(body)
  if (!result.success) {
    throw createError({ statusCode: 400, message: 'Invalid data', data: result.error.issues })
  }

  try {
    const before = await SalaryConfig.findOne({ userId: result.data.userId })

    const config = await SalaryConfig.findOneAndUpdate(
      { userId: result.data.userId },
      {
        ...result.data
      },
      { upsert: true, returnDocument: 'after' }
    )

    // Log history
    await historyService.logChange({
      model: SalaryConfig,
      docId: config?._id,
      actor: user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: before,
      after: config,
      action: 'update_salary'
    })

    return { success: true, data: config }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})
