import { StaffProfile } from '~~/server/models/StaffProfile'
import { createStaffProfileSchema } from '~~/shared/schemas/hr'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  try {
    const profile = await StaffProfile.findById(id)
    if (!profile) throw createError({ statusCode: 404, message: 'Profile not found' })

    const before = profile.toObject()
    const result = createStaffProfileSchema((k: string) => k).partial().safeParse(body)
    if (!result.success) {
      throw createError({ statusCode: 400, message: 'Invalid data', data: result.error.issues })
    }

    // Update fields
    Object.assign(profile, result.data)
    await profile.save()

    // Log history
    await historyService.logChange({
      model: StaffProfile,
      docId: id as string,
      actor: user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: before,
      after: profile.toObject(),
      action: 'update'
    })
    return { success: true, data: profile }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})
