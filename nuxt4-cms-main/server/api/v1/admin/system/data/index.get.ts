import { SystemData } from '~~/server/models/SystemData'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const limit = Number(query.limit) || 10
    const cursor = query.cursor as string
    const sort = (query.sort as string) || '-createdAt'

    // Distinct types request
    if (query.types) {
      const types = await SystemData.distinct('type')
      return { success: true, data: types }
    }

    const filter: any = { isDeleted: false }

    if (query.type) {
      filter.type = query.type
    }

    if (query.q) {
      const search = query.q as string
      const appConfig = useAppConfig()
      const locales = (appConfig.system as any)?.content_locales?.locales?.map((l: any) => l.code) || ['vi', 'en']

      filter['$or'] = [
        { code: { $regex: search, $options: 'i' } },
        { title: { $regex: search, $options: 'i' } }
      ]

      locales.forEach((locale: string) => {
        filter['$or'].push({ [`title.${locale}`]: { $regex: search, $options: 'i' } })
        filter['$or'].push({ [`desc.${locale}`]: { $regex: search, $options: 'i' } })
      })
    }

    if (query._getAll) {
      const items = await SystemData.find(filter).sort({ sort: 1 })
      return { success: true, data: items }
    }

    const baseParams = {
      model: SystemData,
      query: filter,
      limit,
      cursor,
      sort
    }

    return await mongoService.getPaginationList(baseParams)
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
