import { SystemData } from '~~/server/models/SystemData'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const currentUser = event.context.user

    if (!body.ids) throw createError({ statusCode: 400, message: 'IDs required', statusMessage: 'error.validation' })
    if (typeof body.ids === 'string') body.ids = [body.ids]

    // Hard Delete or Soft Delete based on logic, but usually index.delete is for bulk removal.
    // If the requirement is bulk hard delete:
    // const result = await SystemData.deleteMany({ _id: { $in: body.ids } })
    // If soft delete is preferred even here, normally we use PATCH or DELETE does soft.
    // Given the prompt "index.delete để xóa nhiều", it typically implies bulk delete.
    // Let's assume Hard Delete for 'delete' endpoint unless specified otherwise,
    // BUT usually safe systems use Soft Delete.
    // However, the user said "index.patch để cập nhật trạng thái nhiều" (update status),
    // which usually covers soft-delete (isDeleted=true).
    // So 'index.delete' might be for PERMANENT delete?
    // Or it might be an alias for soft delete separate from status update.
    // Let's implement HARD DELETE for index.delete based on standard REST conventions where DELETE implies removal.
    // If they wanted soft delete, they likely use PATCH isDeleted=true.

    // Waiting, the prompt says "check schema and add delete status and history".
    // "index.delete để xóa nhiều" -> Bulk Delete.
    // Let's implement Bulk Hard Delete for now, as PATCH handles "soft delete" via status.

    const result = await SystemData.deleteMany({ _id: { $in: body.ids } })

    return {
      success: true,
      data: { count: result.deletedCount },
      message: 'Deleted successfully'
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
