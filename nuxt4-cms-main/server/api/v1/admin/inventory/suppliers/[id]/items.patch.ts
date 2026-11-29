import { Supplier } from '~~/server/models/Supplier'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  const body = await readBody(event)
  const { itemIds } = body

  if (!id) throw createError({ statusCode: 400, statusMessage: 'error.required', message: 'Supplier ID is required' })

  if (!Array.isArray(itemIds)) throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'itemIds must be an array' })

  try {
    const updatedSupplier = await Supplier.findByIdAndUpdate(
      id,
      { itemsSupplied: itemIds },
      { returnDocument: 'after' }
    )

    if (!updatedSupplier) throw createError({ statusCode: 404, statusMessage: 'error.no_exist', message: 'Supplier not found' })

    return updatedSupplier
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
