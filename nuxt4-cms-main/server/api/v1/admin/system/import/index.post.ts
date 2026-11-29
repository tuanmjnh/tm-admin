import { Item } from '~~/server/models/Item'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { Content } from '~~/server/models/Content'
import { ContentCategory } from '~~/server/models/ContentCategory'
import { importService } from '~~/server/services/import.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { rows, locale, target, autoFixSlug } = body

    if (!rows || !Array.isArray(rows)) {
      throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Invalid data format' })
    }

    rows.forEach((row: any, index: number) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw createError({
          statusCode: 400,
          statusMessage: 'error.validation',
          message: `Invalid data at row ${index + 1}: expected an object`
        })
      }
    })

    let model: any
    let identifierField = 'sku'

    switch (target) {
      case 'items':
        model = Item
        identifierField = 'sku'
        break
      case 'item_categories':
        model = ItemCategory
        identifierField = 'slug' // slug for categories is usually the unique identifier for import
        break
      case 'posts':
      case 'pages':
        model = Content
        identifierField = 'slug'
        break
      case 'post_categories':
        model = ContentCategory
        identifierField = 'slug'
        break
      case 'serials':
        // Handle serial import if exists
        throw createError({ statusCode: 400, statusMessage: 'error.support', message: 'Serials import not yet fully implemented' })
      default:
        throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Invalid import target' })
    }

    let normalizedTarget = target.replace(/s$/, '')
    if (target === 'item_categories') normalizedTarget = 'item_category'
    if (target === 'post_categories') normalizedTarget = 'content_category'
    if (target === 'posts' || target === 'pages') normalizedTarget = 'content'

    const result = await importService.bulkImport({
      model,
      target: normalizedTarget,
      rows,
      locale: locale || 'vi',
      identifierField,
      autoFixSlug: !!autoFixSlug
    })

    return {
      message: `Successfully processed ${rows.length} records.`,
      ...result
    }
  } catch (error: any) {
    if (error.statusCode) throw error

    // Duplicated unique value (slug, sku, fullPath, ...) - the whole import is
    // rolled back, tell the user which value conflicted.
    if (error.code === 11000) {
      const field = Object.keys(error.keyValue || error.keyPattern || {})[0] || 'field'
      const value = error.keyValue?.[field]
      throw createError({
        statusCode: 400,
        statusMessage: 'error.duplicate',
        message: value ? `Duplicate ${field}: "${value}" already exists` : `Duplicate value for ${field}`
      })
    }

    if (error.name === 'ValidationError' && error.errors) {
      const details = Object.values(error.errors)
        .map((e: any) => e.message)
        .join('; ')
      throw createError({
        statusCode: 400,
        statusMessage: 'error.validation',
        message: details || error.message
      })
    }

    throw createError({
      statusCode: 500,
      statusMessage: 'error.server_error',
      message: error.message || 'Error importing data'
    })
  }
})
