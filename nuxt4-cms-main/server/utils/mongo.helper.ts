import type { Model } from 'mongoose'

const SENSITIVE_FIELDS = ['password', 'salt', 'history']

/**
 * Processes and sanitizes a projection input (string or string array) for Mongoose queries.
 *
 * @param projection - The field selection string or array of strings.
 * @returns A sanitized space-separated string of fields, or undefined if invalid or empty.
 *
 * @example
 * normalizeProjection('title slug') // 'title slug'
 * normalizeProjection(['title', 'slug']) // 'title slug'
 * normalizeProjection('-password') // '-password -salt -history'
 * normalizeProjection({ $gt: 1 }) // undefined (prevents injection)
 */
export const normalizeProjection = (projection?: string | string[]): string | undefined => {
  let fieldsString = ''

  if (!projection) {
    // If no projection provided, return default exclusion
    return SENSITIVE_FIELDS.map(f => `-${f}`).join(' ')
  }

  if (Array.isArray(projection)) {
    fieldsString = projection.join(' ')
  } else {
    fieldsString = String(projection)
  }

  // Basic sanitization: allow only alphanumeric, spaces, dots (nested), and minus (exclusion)
  if (!/^[a-zA-Z0-9_.\-\s]+$/.test(fieldsString)) {
    // console.warn('Invalid projection format detected:', projection)
    return undefined
  }

  // Check if it's an inclusion or exclusion projection
  // Mongoose doesn't allow mixing inclusion and exclusion (except for _id)
  // Heuristic: check the first non-space character
  const isExclusion = fieldsString.trim().startsWith('-')

  if (isExclusion) {
    // If exclusion, just ensure sensitive fields are also excluded
    const existingParts = fieldsString.split(/\s+/)
    const toExclude = [...SENSITIVE_FIELDS]

    // Add existing parts
    const finalParts = new Set(existingParts)

    // Add sensitive fields if not already present
    toExclude.forEach(field => {
      // Check if explicitly excluded already (e.g. -password)
      if (!finalParts.has(`-${field}`)) {
        finalParts.add(`-${field}`)
      }
    })

    return Array.from(finalParts).join(' ')
  } else {
    // If inclusion, remove sensitive fields if they are present (unlikely user would ask for them but good to be safe)
    // Actually, if it's inclusion, we just need to NOT include them.
    // So we assume the user lists what they want. We just need to filter OUT sensitive fields if they accidentally listed them.
    const parts = fieldsString.split(/\s+/)
    const safeParts = parts.filter(p => !SENSITIVE_FIELDS.includes(p) && !SENSITIVE_FIELDS.includes(p.replace(/^-/, ''))) // Handle potential mixed weirdness or clean fields

    if (safeParts.length === 0) {
      // If they only asked for sensitive fields and we removed them all,
      // what should we return?
      // If we return empty string, Mongoose might return EVERYTHING (except what schema hides by default).
      // So better to return default exclusion.
      return SENSITIVE_FIELDS.map(f => `-${f}`).join(' ')
    }

    return safeParts.join(' ')
  }
}

interface PaginationOptions {
  model: Model<any>
  query?: any
  fields?: string | string[]
  sort?: string | any
  limit?: number | string
  cursor?: number | string
  populate?: any
  collation?: any
}

interface ListOptions {
  model: Model<any>
  query?: any
  fields?: string | string[]
  sort?: string | any
  limit?: number | string
  skip?: number | string
  page?: number | string
  populate?: any
  collation?: any
}

/**
 * Cleans an ID string that might be concatenated (e.g. "itemId-variantId")
 * @param id - The potentially concatenated ID string
 * @returns The original base ID (before the first hyphen)
 */
export const cleanId = (id?: string | any): string | any => {
  if (typeof id === 'string' && id.includes('-')) {
    return id.split('-')[0]
  }
  return id
}

export const mongoService = {
  /**
   * Get a paginated list using cursor-based pagination (ideal for infinite scroll)
   */
  async getPaginationList({
    model,
    query = {},
    fields,
    sort = '-createdAt',
    limit = 20,
    cursor,
    populate,
    collation
  }: PaginationOptions) {
    const limitNum = (limit !== undefined && limit !== null) ? Number(limit) : 20
    const projection = normalizeProjection(fields)

    // Handle cursor
    const filter = { ...query }

    let sortField = 'createdAt'
    let isDesc = true

    if (typeof sort === 'string') {
      sortField = sort.replace(/^-/, '')
      isDesc = sort.startsWith('-')
    } else if (typeof sort === 'object' && sort !== null) {
      const keys = Object.keys(sort)
      if (keys.length > 0) {
        sortField = keys[0] as string
        const val = (sort as any)[sortField]
        isDesc = val === -1 || val === 'desc' || val === 'descending'
      }
    }

    if (cursor) {
      const cursorVal = isNaN(Number(cursor)) ? cursor : Number(cursor)
      const operator = isDesc ? '$lt' : '$gt'
      filter[sortField] = { [operator]: cursorVal }
    }

    const queryObj = model.find(filter)
      .select(projection || '')
      .sort(sort)
      .limit(limitNum)

    if (populate) {
      queryObj.populate(populate)
    }

    if (collation) {
      queryObj.collation(collation)
    }

    const items = await queryObj.lean()

    let nextCursor = null
    if (items.length > 0 && items.length === limitNum) {
      const lastItem = items[items.length - 1]
      nextCursor = lastItem ? (lastItem as any)[sortField] : null
    }

    return {
      success: true,
      data: items,
      nextCursor
    }
  },

  /**
   * Get a paginated list using skip/limit (ideal for table pagination)
   */
  async getList({
    model,
    query = {},
    fields,
    sort = '-createdAt',
    limit = 20,
    skip,
    page,
    populate,
    collation
  }: ListOptions) {
    const limitNum = Number(limit) || 20
    const projection = normalizeProjection(fields)

    let skipNum = Number(skip) || 0
    if (page) {
      const pageNum = Number(page) || 1
      skipNum = (pageNum - 1) * limitNum
    }

    const queryObj = model.find(query)
      .select(projection || '')
      .sort(sort)
      .skip(skipNum)
      .limit(limitNum)

    if (populate) {
      queryObj.populate(populate)
    }

    if (collation) {
      queryObj.collation(collation)
    }

    const countQuery = model.countDocuments(query)
    if (collation) {
      countQuery.collation(collation)
    }

    const [data, total] = await Promise.all([
      queryObj.lean(),
      countQuery
    ])

    return {
      success: true,
      data,
      pagination: {
        total,
        // Optional: return generic pagination meta if useful
        page: page ? Number(page) : undefined,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
        offset: skipNum
      }
    }
  }
}
