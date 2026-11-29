import { Connect } from '~~/server/models/Connect'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { id, key } = body

  if (!id && !key) {
    throw createError({ statusCode: 400, message: 'ID or Key is required' })
  }

  const query = id ? { _id: id } : { key }

  const connect = await Connect.findOne(query)
  if (!connect) {
    throw createError({ statusCode: 404, message: 'Connection not found' })
  }

  const currentUser = event.context.user

  // Clear connection data but keep credentials
  connect.config = {
    ...connect.config,
    connected: false,
    connectedAt: null,
    tokens: null,
    email: null
  }
  connect.isConnected = false
  connect.profile = null

  if (!connect.history) connect.history = []
  connect.history.push({
    at: Date.now(),
    by: currentUser?.userId,
    ip: getRequestIP(event, { xForwardedFor: true }),
    action: 'disconnect'
  })

  await connect.save()

  return connect
})
