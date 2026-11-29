import { Item } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user || !user.supplierId) {
    throw createError({ statusCode: 401, message: 'Unauthorized: Supplier access required' })
  }

  const query = getQuery(event)
  const limit = parseInt(query.limit as string) || 20
  const page = parseInt(query.page as string) || 1
  const search = query.search as string
  const status = query.status as string
  const fields = query.fields as string

  // Force filter by supplier's items.
  // Assuming items are linked via a field or via 'itemsSupplied' in Supplier.
  // But usually Items themselves might not have supplierId directly if it's many-to-many.
  // Let's check the Schema or Service.
  // In DashboardService (Step 134), getSupplierData does:
  // const supplier = await Supplier.findById(supplierId).select('itemsSupplied')
  // const supplierItemIds = (supplier?.itemsSupplied || []).map((i: any) => i?._id || i)
  // const filters = { item: { _id: { $in: supplierItemIds }, isDeleted: false } }

  const { Supplier } = await import('~~/server/models/Supplier')
  const supplier = await Supplier.findById(user.supplierId).select('itemsSupplied').lean()
  const supplierItemIds = (supplier?.itemsSupplied || []).map((i: any) => i?._id || i)

  const filter: any = {
    isDeleted: false,
    _id: { $in: supplierItemIds }
  }

  if (status) {
    filter.status = status
  }

  if (search) {
    filter.$text = { $search: search }
  }

  try {
    return await mongoService.getList({
      model: Item,
      query: filter,
      fields: fields,
      limit,
      page,
      populate: [
        { path: 'categories', select: 'title slug' },
        { path: 'tags', select: 'name slug' }
      ]
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
