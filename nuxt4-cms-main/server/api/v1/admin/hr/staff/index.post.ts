import { StaffProfile } from '~~/server/models/StaffProfile'
import { createStaffProfileSchema } from '~~/shared/schemas/hr'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  // Validate
  const result = createStaffProfileSchema((k: string) => k).partial().safeParse(body)
  if (!result.success) {
    throw createError({ statusCode: 400, message: 'Invalid data', data: result.error.issues })
  }

  try {
    const profile = new StaffProfile({
      ...result.data
    })
    await profile.save()

    // Log history
    await historyService.logChange({
      model: StaffProfile,
      docId: profile._id,
      actor: user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: profile.toObject(),
      action: 'create',
      customChanges: { note: 'Initial profile creation' }
    })

    return { success: true, data: profile }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})
