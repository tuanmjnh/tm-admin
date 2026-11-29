import { mailService } from '~~/server/services/mail.service'

export default defineEventHandler(async (event) => {
  const { user } = event.context
  const id = getRouterParam(event, 'id')
  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })
  if (!id) throw createError({ statusCode: 400, message: 'ID is required' })

  try {
    const msg: any = await mailService.getMessage(id)

    // Decode HTML body from payload (parts or body)
    let body = ''
    if (msg.payload.parts) {
      body = msg.payload.parts.find((p: any) => p.mimeType === 'text/html')?.body?.data ||
        msg.payload.parts.find((p: any) => p.mimeType === 'text/plain')?.body?.data || ''
    } else {
      body = msg.payload.body?.data || ''
    }

    // Base64 decode
    if (body) {
      body = Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    }

    const headers = msg.payload?.headers || []

    return {
      success: true,
      data: {
        id: msg.id,
        threadId: msg.threadId,
        snippet: msg.snippet,
        labelIds: msg.labelIds,
        body,
        from: headers.find((h: any) => h.name === 'From')?.value,
        to: headers.find((h: any) => h.name === 'To')?.value,
        subject: headers.find((h: any) => h.name === 'Subject')?.value,
        date: headers.find((h: any) => h.name === 'Date')?.value
      }
    }
  } catch (err: any) {
    throw createError({
      statusCode: 500,
      message: err.message
    })
  }
})
