import { ContentCategory } from '~~/server/models/ContentCategory'
import { Content } from '~~/server/models/Content'
import { mongoService } from '~~/server/utils/mongo.helper'
import { toNormalize } from '~~/shared/utils/helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: body.isDeleted ?? false }
    if (body.q) filter.searchString = { $regex: new RegExp(toNormalize(body.q), 'i') }
    if (body.pid) filter.pid = body.pid
    if (body.type) filter.type = body.type

    const res = await mongoService.getPaginationList({
      model: ContentCategory,
      query: filter,
      fields: body.fields || body.projection || '',
      sort: body.sort || 'sort',
      limit: body.limit,
      cursor: body.cursor,
      populate: [
        { path: 'pid', select: 'title' }
      ]
    })

    if (body.withCount && res.data && res.data.length > 0) {
      const counts = await Content.aggregate([
        { $match: { isDeleted: false, categories: { $in: res.data.map((c: any) => c._id) } } },
        { $unwind: '$categories' },
        { $group: { _id: '$categories', count: { $sum: 1 } } }
      ])
      const countMap = Object.fromEntries(counts.map(c => [c._id.toString(), c.count]))
      res.data = res.data.map((c: any) => ({
        ...c,
        itemsCount: countMap[c._id.toString()] || 0
      }))
    }

    return res
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
