import { DocumentTemplate } from '~~/server/models/DocumentTemplate'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    const body = await readBody(event)
    delete body._id

    if (body.isDefault) {
      await DocumentTemplate.updateMany(
        { _id: { $ne: id }, type: body.type || 'quotation' },
        { $set: { isDefault: false } }
      )
    }

    const updated = await DocumentTemplate.findByIdAndUpdate(
      id,
      { $set: body },
      { new: true, runValidators: true }
    )

    if (!updated) {
      throw createError({
        statusCode: 404,
        statusMessage: 'error.not_found',
        message: 'Template not found'
      })
    }

    return {
      success: true,
      data: updated
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to update document template'
    })
  }
})
