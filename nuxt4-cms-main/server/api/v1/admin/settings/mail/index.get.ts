import { mailService } from '~~/server/services/mail.service'

export default defineEventHandler(async (event) => {
  const { user } = event.context
  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const queryParams = getQuery(event)
  const options = {
    query: queryParams.q as string,
    maxResults: Number(queryParams.limit || 20),
    cursor: queryParams.cursor as string
  }

  try {
    const result = await mailService.listMessages(options)
    // Enrich with headers in parallel
    const messages = await Promise.all(result.messages.map(async (m: any) => {
      try {
        const msg = await mailService.getMessage(m.id)
        const headers = (msg as any).payload?.headers || []
        const fromHeader = headers.find((h: any) => h.name === 'From')?.value || ''
        const dateHeader = headers.find((h: any) => h.name === 'Date')?.value || ''
        const subjectHeader = headers.find((h: any) => h.name === 'Subject')?.value || ''

        return {
          id: msg.id,
          threadId: msg.threadId,
          snippet: msg.snippet,
          labelIds: msg.labelIds,
          from: fromHeader,
          date: dateHeader,
          subject: subjectHeader,
          isRead: !msg.labelIds.includes('UNREAD')
        }
      } catch (e) {
        return { id: m.id, threadId: m.threadId, error: true }
      }
    }))

    return {
      success: true,
      data: messages.filter(m => !(m as any).error),
      nextCursor: result.nextCursor
    }
  } catch (err: any) {
    throw createError({
      statusCode: 500,
      message: err.message
    })
  }
})
