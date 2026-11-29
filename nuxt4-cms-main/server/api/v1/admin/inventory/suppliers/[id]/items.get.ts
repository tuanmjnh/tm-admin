import { Supplier } from '~~/server/models/Supplier'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  try {
    const supplier = await Supplier.findById(id).select('itemsSupplied').populate({
      path: 'itemsSupplied',
      select: 'title sku type variants basePrice'
    })

    if (!supplier) throw createError({ statusCode: 404, statusMessage: 'error.no_exist', message: 'Supplier not found' })

    return { success: true, data: supplier.itemsSupplied || [] }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
