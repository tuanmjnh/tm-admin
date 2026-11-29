import { Item } from '~~/server/models/Item'
import { Content } from '~~/server/models/Content'
import { ContentCategory } from '~~/server/models/ContentCategory'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { Redirect } from '~~/server/models/Redirect'
import { configService } from '~~/server/services/config.service'

export default defineEventHandler(async (event) => {
  const slugParam = event.context.params?.slug
  if (!slugParam) throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Slug is required' })

  // slugParam is "some/path". We try to find match for "some/path" or "path" depending on logic.
  // Assuming strict Slug match for now.
  const slug = decodeURIComponent(slugParam)

  const config = configService.get('i18n_config')
  const locales = config?.locales?.filter((l: any) => l.enabled).map((l: any) => l.code) || ['en', 'vi']

  const orQuery = locales.map((lang: string) => ({ [`fullPath.${lang}`]: slug }))

  // Queries
  const tenantId = 'default'
  const contentQuery = { tenantId, $or: orQuery, isDeleted: false, status: 'published' }
  const itemQuery = { tenantId, $or: orQuery, isDeleted: false, status: 'published' }
  const catQuery = { tenantId, $or: orQuery } // Categories don't have isDeleted usually

  // Run in parallel
  const [content, item, contentCategory, itemCategory] = await Promise.all([
    Content.findOne(contentQuery).lean(),
    Item.findOne(itemQuery).lean(),
    ContentCategory.findOne(catQuery).lean(),
    ItemCategory.findOne(catQuery).lean()
  ])

  if (content) {
    return {
      type: 'content',
      subtype: content.type || 'post',
      data: content
    }
  }

  if (item) {
    return {
      type: 'item',
      subtype: item.type || 'simple',
      data: item
    }
  }

  if (contentCategory) {
    return {
      type: 'category',
      subtype: 'content',
      data: contentCategory
    }
  }

  if (itemCategory) {
    return {
      type: 'category',
      subtype: 'item',
      data: itemCategory
    }
  }

  // Check redirects
  const redirected = await Redirect.findOne({ tenantId, oldPath: slug, isDeleted: false }).lean()
  if (redirected) {
    return {
      type: 'redirect',
      data: redirected
    }
  }

  throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Page not found' })
})
