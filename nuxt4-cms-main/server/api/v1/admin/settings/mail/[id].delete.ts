import { mailService } from '~~/server/services/mail.service'

export default defineEventHandler(async (event) => {
  const { user } = event.context
  const id = getRouterParam(event, 'id')
  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })
  if (!id) throw createError({ statusCode: 400, message: 'ID is required' })

  try {
    await mailService.deleteMessage(id)
    return {
      success: true,
      message: 'Message trashed successfully'
    }
  } catch (err: any) {
    throw createError({
      statusCode: 500,
      message: err.message
    })
  }
})
