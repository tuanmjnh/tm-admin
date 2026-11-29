import { transactionService } from '~~/server/services/transaction.service'
import mongoose from 'mongoose'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const session = await mongoose.startSession()
  try {
    let result
    await session.withTransaction(async () => {
      result = await transactionService.create({
        ...body,
        createdBy: user.userId
      }, session)
    })
    return { success: true, data: result }
  } catch (error: any) {
    throw createError({ statusCode: 400, statusMessage: 'error.server_error', message: error.message })
  } finally {
    session.endSession()
  }
})
