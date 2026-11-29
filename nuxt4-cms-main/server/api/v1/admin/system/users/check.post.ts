import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { email, username, excludeId } = body
    const result = { email: false, username: false }

    const query: any = { isDeleted: { $ne: true } }
    if (excludeId) query._id = { $ne: excludeId }

    if (email) {
      const exists = await User.exists({
        ...query,
        email: { $regex: new RegExp(`^${email}$`, 'i') }
      })
      result.email = !!exists
    }

    if (username) {
      const exists = await User.exists({
        ...query,
        username: { $regex: new RegExp(`^${username}$`, 'i') }
      })
      result.username = !!exists
    }

    return { success: true, data: result }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
