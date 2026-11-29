import { clearGroup, clearModule } from '~~/server/utils/seed.database'
import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  // 1. Auth Check - Root only
  const { user } = event.context
  if (!user || !user.isRoot) {
    throw createError({ statusCode: 403, message: 'Forbidden: Root access required' })
  }

  // Double check DB via Service
  await userService.ensureRoot(user.userId)

  const module = event.context.params?.module?.toLowerCase()
  if (!module) throw createError({ statusCode: 400, message: 'Module not specified' })

  // Read reset mode from query
  const query = getQuery(event)
  const reset = query.reset === 'true' || query.reset === true || query.reset === 'drop'
  const mode = reset ? 'drop' : 'delete'

  // Handle Group Cleaning
  if (module.startsWith('group:')) {
    const groupKey = module.replace('group:', '')
    try {
      await clearGroup(groupKey, mode)
      return { success: true, message: `Group ${groupKey} cleared successfully (${mode})` }
    } catch (error: any) {
      throw createError({ statusCode: 500, message: error.message || 'Group clear failed' })
    }
  }

  try {
    await clearModule(module, mode)
    return { success: true, message: `${module} data cleared successfully (${mode})` }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message || 'Clear failed' })
  }
})
