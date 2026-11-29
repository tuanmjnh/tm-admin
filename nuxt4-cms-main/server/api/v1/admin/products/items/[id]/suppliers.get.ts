import { Supplier } from '~~/server/models/Supplier'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Item ID is required' })

  try {
    const suppliers = await Supplier.find({ itemsSupplied: id })
    return suppliers
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: error.message })
  }
})
