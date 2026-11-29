import { Connect } from '~~/server/models/Connect'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { id, isActive } = body

  if (!id) {
    throw createError({ statusCode: 400, message: 'ID is required' })
  }

  const currentUser = event.context.user
  const connect = await Connect.findByIdAndUpdate(
    id,
    {
      $set: { isActive },
      $push: {
        history: {
          at: Date.now(),
          by: currentUser?.userId,
          ip: getRequestIP(event, { xForwardedFor: true }),
          action: isActive ? 'enable' : 'disable'
        }
      }
    },
    { returnDocument: 'after' }
  )
  if (!connect) {
    throw createError({ statusCode: 404, message: 'Connection not found' })
  }

  return connect
})
