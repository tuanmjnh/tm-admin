import { SystemData } from '~~/server/models/SystemData'
import type { QueryFilter } from 'mongoose'
import { escapeRegExp } from '~~/shared/utils/helper'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event) || {}
    // Pagination
    const limit = Number(body.limit) || 10
    const page = Number(body.page) || 1
    // Sort
    let sort: any = body.sort ?? { type: 1, sort: 1 }
    if (sort && typeof sort === 'object' && !Array.isArray(sort)) {
      if ('column' in sort || 'direction' in sort) {
        const key = sort.column || Object.keys(sort)[0]
        const dir = sort.direction === 'desc' || sort[key] === -1 ? '-' : ''
        if (key) sort = `${dir}${key}`
      }
    }

    // Query Construction
    const isDeleted = body.isDeleted ?? body.is_deleted ?? false
    const query: QueryFilter<any> = { isDeleted: String(isDeleted) === 'true' }

    if (body.type) {
      query.type = Array.isArray(body.type) ? { $in: body.type } : body.type
    }

    if (body.group) {
      query.group = body.group
    }

    // Search Logic
    if (body.q) {
      const q = body.q.trim()
      // Use standard regex with Collation for accent-insensitivity
      const regex = new RegExp(escapeRegExp(q), 'i')

      let locales: string[] = ['vi', 'en']
      try {
        const appConfig = useAppConfig()
        const configLocales = (appConfig?.system as any)?.content_locales?.locales
        if (Array.isArray(configLocales) && configLocales.length) {
          locales = configLocales.map((l: any) => l?.code).filter(Boolean)
        }
      } catch (e) { }

      const uniqueLocales = [...new Set(locales)]

      const orConditions: any[] = [
        { code: regex },
        { type: regex }
      ]

      // Loop through languages for regex match
      // Note: We use regex because Text Index does not support partial matching (substrings)
      for (const code of uniqueLocales) {
        orConditions.push({ [`title.${code}`]: regex })
        orConditions.push({ [`desc.${code}`]: regex })
      }

      // We apply the OR conditions
      query.$or = orConditions
    }

    // Projection
    const projection = Array.isArray(body.projection)
      ? body.projection.join(' ')
      : String(body.projection || '')

    // Execute Queries
    // "strength: 1" ignores diacritics (accents) and case.
    // This allows "duong" to match "đường" and "Tiếng" to match "tieng".
    const collationOption = { locale: 'vi', strength: 1 }

    return await mongoService.getPaginationList({
      model: SystemData,
      query,
      fields: projection,
      sort,
      limit,
      cursor: body.cursor,
      collation: collationOption
    })
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      statusMessage: 'error.server_error',
      message: error.message || String(error)
    })
  }
})
