import { Item } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) throw createError({ statusCode: 400, message: 'Item ID is required' })

  try {
    const filter: any = { isDeleted: false }
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      filter._id = id
    } else {
      filter.$or = [
        { 'slug.en': id },
        { 'slug.vi': id }
      ]
    }

    const item = await Item.findOne(filter)
      .select('-history')
      .populate('categories')
      .populate('supplierPrices.supplierId')
      .populate('variants.supplierPrices.supplierId')

    if (!item) throw createError({ statusCode: 404, message: 'Item not found', statusMessage: 'error.not_found' })
    return { success: true, data: item }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
