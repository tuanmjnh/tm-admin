import { historyService } from '~~/server/services/history.service'
import { Option } from '~~/server/models/Option'
import { createOptionSchema } from '~~/shared/schemas/option'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readValidatedBody(event, body => createOptionSchema((k: string) => k).parse(body))
  const userId = event.context.user?.userId || 'system'

  try {
    const beforeDoc = await Option.findById(id)
    if (!beforeDoc) throw createError({ statusCode: 404, message: 'Option not found' })

    const before = beforeDoc.toObject()

    const item = await Option.findByIdAndUpdate(
      id,
      {
        $set: body
      },
      { returnDocument: 'after', runValidators: true }
    )
    if (!item) throw createError({ statusCode: 404, message: 'Option not found' })

    // Log history
    await historyService.logChange({
      model: Option,
      docId: id as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update'
    })

    return { success: true, data: item }
  } catch (error: any) {
    if (error.code === 11000)
      throw createError({ statusCode: 400, message: 'Code already exists', statusMessage: 'error.code_exists' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
