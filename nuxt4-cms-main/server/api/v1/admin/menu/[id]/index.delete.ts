import { Menu } from '~~/server/models/Menu'
import { MenuItem } from '~~/server/models/MenuItem'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'ID required', statusMessage: 'error.validation' })
    // Check if soft or hard delete
    const body: any = await readBody(event).catch(() => ({}))
    const isHardDelete = event.method === 'DELETE' // Usually DELETE means hard, logical delete via PUT/PATCH, but here mimicking simple REST
    // Actually our store sends DELETE for permanent and PUT {isDeleted: true} for trash.
    // So this file [id].delete.ts might only be called for PERMANENT delete if following REST strictly.
    // However, let's just make it hard delete for now to match store's assumption (deleteMenu with 'permanently' calls DELETE).

    // Hard delete
    await Menu.findByIdAndDelete(id)
    await MenuItem.deleteMany({ menu: id }) // Clean up items

    return { success: true, message: 'Menu deleted permanently' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
