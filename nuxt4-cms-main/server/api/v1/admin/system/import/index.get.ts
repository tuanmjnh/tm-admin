import { Item } from '~~/server/models/Item'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { ItemSerial } from '~~/server/models/ItemSerial'
import { Content } from '~~/server/models/Content'
import { ContentCategory } from '~~/server/models/ContentCategory'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const limit = parseInt(query.limit as string) || 5

  const [items, categories, serials, posts, pages, contentCategories] = await Promise.all([
    Item.find({ isDeleted: false }).limit(limit).lean(),
    ItemCategory.find({ isDeleted: false }).limit(limit).lean(),
    ItemSerial.find().limit(limit).populate('itemId').lean(),
    Content.find({ isDeleted: false, type: 'post' }).limit(limit).lean(),
    Content.find({ isDeleted: false, type: 'page' }).limit(limit).lean(),
    ContentCategory.find({ isDeleted: false }).limit(limit).lean()
  ])

  // Process Items into Rows
  const itemRows: string[][] = []
  let itemIdx = 1
  items.forEach((item: any) => {
    const commonFields = [
      item.sku || '',
      item.title?.vi || item.title?.en || '',
      item.barcode || '',
      item.basePrice?.toString() || '0',
      item.salePrice?.toString() || '',
      item.prices?.map((p: any) => `${p.k}=${p.v}`).join('|') || '',
      item.stock?.toString() || '0',
      item.manageStock ? '1' : '0',
      item.categories?.map((c: any) => c.toString()).join(',') || '',
      item.tags?.map((t: any) => t.title).join(',') || '',
      item.seo?.keywords?.vi?.join(',') || '',
      item.status || 'draft',
      item.description?.vi || '',
      item.shortDesc?.vi || '',
      item.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || ''
    ]

    if (item.variants && item.variants.length > 0) {
      item.variants.forEach((v: any) => {
        const variantFields = [
          v.attributes?.[0]?.k || '',
          v.attributes?.[0]?.v || '',
          v.attributes?.[1]?.k || '',
          v.attributes?.[1]?.v || '',
          v.sku || '',
          v.barcode || '',
          v.basePrice?.toString() || '',
          v.salePrice?.toString() || '',
          v.stock?.toString() || '0'
        ]
        itemRows.push([itemIdx.toString(), ...commonFields, ...variantFields])
        itemIdx++
      })
    } else {
      const emptyVariantFields = ['', '', '', '', '', '', '', '', '']
      itemRows.push([itemIdx.toString(), ...commonFields, ...emptyVariantFields])
      itemIdx++
    }
  })

  // Process Categories into Rows
  const categoryRows = categories.map((cat: any, idx: number) => [
    (idx + 1).toString(),
    cat.title?.vi || cat.title?.en || '',
    cat.slug?.vi || '',
    cat.pid?.toString() || '',
    cat.description?.vi || '',
    cat.displayOrder?.toString() || '0',
    cat.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || '',
    cat.tags?.map((t: any) => t.title).join(',') || ''
  ])

  // Process Serials into Rows
  const serialRows = serials.map((s: any, idx: number) => [
    (idx + 1).toString(),
    s.code || '',
    s.itemId?.sku || '',
    '',
    s.warehouseId?.toString() || '',
    s.status || 'available',
    s.importPoId?.toString() || '',
    s.warrantyEndAt?.toString() || ''
  ])

  // Process Posts into Rows
  // ['no', 'title', 'slug', 'status', 'categories', 'tags', 'format', 'description', 'excerpt', 'attributes']
  const postRows = posts.map((c: any, idx: number) => [
    (idx + 1).toString(),
    c.title?.vi || '',
    c.slug?.vi || '',
    c.status || 'draft',
    c.categories?.map((id: any) => id.toString()).join(',') || '',
    c.tags?.map((t: any) => t.title).join(',') || '',
    c.format || 'standard',
    c.description?.vi || '',
    c.excerpt?.vi || '',
    c.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || ''
  ])

  // Process Pages into Rows
  // ['no', 'title', 'slug', 'status', 'parent', 'template', 'sort', 'description', 'excerpt', 'tags', 'attributes']
  const pageRows = pages.map((c: any, idx: number) => [
    (idx + 1).toString(),
    c.title?.vi || '',
    c.slug?.vi || '',
    c.status || 'draft',
    c.parent?.toString() || '',
    c.template || 'default',
    c.sort?.toString() || '0',
    c.description?.vi || '',
    c.excerpt?.vi || '',
    c.tags?.map((t: any) => t.title).join(',') || '',
    c.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || ''
  ])

  // Process Content Categories into Rows
  const contentCategoryRows = contentCategories.map((cc: any, idx: number) => [
    (idx + 1).toString(),
    cc.type || 'news',
    cc.title?.vi || '',
    cc.slug?.vi || '',
    cc.pid?.toString() || '',
    cc.description?.vi || '',
    cc.tags?.map((t: any) => t.title).join(',') || ''
  ])

  return {
    items: itemRows,
    item_categories: categoryRows,
    serials: serialRows,
    posts: postRows,
    pages: pageRows,
    post_categories: contentCategoryRows
  }
})
