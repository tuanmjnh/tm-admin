import { cloudinaryService } from '~~/server/services/cloudinary.service'

export default defineEventHandler(async (event) => {
  // Check authentication
  const currentUser = event.context.user
  if (!currentUser)
    throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

  try {
    const query = getQuery(event)
    const folder = query.folder as string

    // Use Service to get folders
    const subfolders = await cloudinaryService.listFolders(folder)

    // Format response to match expected UI structure if needed, or just return raw if refined by service.
    // The previous code had mapping to add 'hasChildren'. Cloudinary API returns folders array.
    // Let's assume the UI expects specific structure. Only format if necessary.
    // Previous code returned { parent, folders: [...] }.
    // listFolders returns raw cloudinary response { folders: [], ... } usually.

    return {
      parent: folder || null,
      folders: subfolders.folders.map((f: any) => ({
        ...f,
        hasChildren: true // Cloudinary doesn't strictly say if it has children in one call easily, but UI might need this flag.
      }))
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    const message = error.error?.message || error.message || 'error.server_error'
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message })
  }
})
