import { DocumentTemplate } from '~~/server/models/DocumentTemplate'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    delete body._id

    if (!body?.name) {
      throw createError({
        statusCode: 400,
        statusMessage: 'error.invalid_input',
        message: 'Template name is required'
      })
    }

    if (!body.code) {
      body.code = `template_${Date.now()}`
    } else {
      const existing = await DocumentTemplate.findOne({ code: body.code })
      if (existing) {
        body.code = `${body.code}_${Date.now()}`
      }
    }

    if (body.isDefault) {
      await DocumentTemplate.updateMany(
        { type: body.type || 'quotation' },
        { $set: { isDefault: false } }
      )
    }

    const template = await DocumentTemplate.create(body)
    return {
      success: true,
      data: template
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to create document template'
    })
  }
})
