import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    if (!body.ids) throw createError({ statusCode: 400, message: 'ID is required', statusMessage: 'error.validation' })
    const ids = Array.isArray(body.ids) ? body.ids : [body.ids]

    // Find users to get customer IDs
    const usersToDelete = await User.find({ _id: { $in: ids } }).select('customerId')
    const customerIds = usersToDelete.map(u => u.customerId).filter(Boolean)

    if (customerIds.length > 0)
      await Customer.deleteMany({ _id: { $in: customerIds } })

    const result = await User.deleteMany({ _id: { $in: ids } })

    return { success: true, message: 'Users deleted permanently', data: result.deletedCount }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
