import { mailService } from '~~/server/services/mail.service'
import { Company } from '~~/server/models/Company'

export default defineEventHandler(async (event) => {
  const { user } = event.context
  const body = await readBody(event)

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })
  if (!body.to || !body.subject || !body.body) throw createError({ statusCode: 400, message: 'to, subject, body are required' })

  try {
    const company = await Company.findOne().lean()
    const from = company?.email ? `${company.shortName?.vi || company.name?.vi || 'Admin'} <${company.email}>` : undefined

    const result = await mailService.sendEmail({
      to: body.to,
      from: from,
      subject: body.subject,
      body: body.body,
      threadId: body.threadId
    })

    return {
      success: true,
      message: 'Email sent successfully',
      data: result
    }
  } catch (err: any) {
    throw createError({
      statusCode: 500,
      message: err.message
    })
  }
})
