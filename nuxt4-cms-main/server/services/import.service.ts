import type { Model } from 'mongoose'
import { Types } from 'mongoose'
import { keywordService } from './keywords.service'
import { attributeService } from './attributes.service'
import { configService } from './config.service'
import { toSlug } from '~~/shared/utils/helper'

export interface ImportOptions {
  model: any
  target: string // 'item' | 'item_category' | 'serial'
  rows: any[]
  locale?: string
  identifierField?: string // default 'sku'
  autoFixSlug?: boolean
}

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/

/**
 * A real ObjectId reference is always 24 hex chars. Shorter strings that look
 * like ids are actually slugs, so they must still be resolved as slugs.
 */
const isObjectIdLike = (value: any): boolean =>
  typeof value === 'string' && OBJECT_ID_PATTERN.test(value)

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Localized fields are stored as Mongoose Maps. A Map path can only receive a
 * record - assigning a raw string throws "Iterator value <char> is not an entry
 * object" because Mongoose hands the string to the Map constructor.
 * This normalizes Map / plain object / legacy string into a plain record.
 */
const toLocalizedRecord = (value: any, locale = 'vi'): Record<string, string> => {
  const out: Record<string, string> = {}
  if (value === undefined || value === null) return out

  if (value instanceof Map) {
    value.forEach((v: any, k: string) => {
      if (v !== undefined && v !== null) out[String(k)] = String(v)
    })
    return out
  }

  if (typeof value === 'object' && !Array.isArray(value)) {
    Object.entries(value).forEach(([k, v]) => {
      if (v !== undefined && v !== null) out[k] = String(v)
    })
    return out
  }

  out[locale] = String(value)
  return out
}

/**
 * Locales that can exist in a localized Map field: the requested one, the ones
 * used by the rows and the ones enabled in the system configuration.
 */
const resolveLocales = (locale: string, extraLocales: Iterable<string> = []): string[] => {
  const locales = new Set<string>([locale, 'vi', 'en'])
  const configured = configService.get('content_locales', ['vi', 'en'])
  if (Array.isArray(configured)) configured.forEach((l: any) => { if (l) locales.add(String(l)) })
  for (const l of extraLocales) if (l) locales.add(l)
  return Array.from(locales)
}

/**
 * Finds documents whose stored slug ends with one of the requested slugs, on a
 * '-' or '/' boundary.
 *
 * Stored data may carry prefixed slugs ("parent-child") from an older import
 * while the file still references the short one ("child"). Matching by suffix
 * lets a re-import update those documents instead of duplicating them.
 * A document can only stand for one requested slug, otherwise two rows of the
 * file would resolve to the same document and one of them would be lost:
 *  - an exact match always wins;
 *  - longer slugs are matched first ("hoc-va-tu-phu" before "tu-phu");
 *  - among the remaining candidates the least prefixed document wins.
 * Returns alias -> document id.
 */
const findIdsBySlugSuffix = async (model: any, values: Iterable<string>, locales: string[], locale: string) => {
  const aliases = new Map<string, string>()
  const targets = Array.from(new Set(Array.from(values).filter(value => value && !isObjectIdLike(value))))
  if (!model || targets.length === 0) return aliases

  const queries: any[] = []
  for (const lang of locales) {
    for (const target of targets) {
      queries.push({ [`slug.${lang}`]: { $regex: `(^|[-/])${escapeRegExp(target)}$` } })
    }
  }

  const docs = await model.find({ $or: queries }).select('_id slug').lean()
  const candidates = docs
    .map((doc: any) => ({
      id: String(doc._id),
      slugs: Object.values(toLocalizedRecord(doc.slug, locale)).map(String).filter(Boolean)
    }))
    .filter((entry: any) => entry.slugs.length > 0)

  const matches = (entry: any, target: string) => entry.slugs.some((stored: string) =>
    stored === target || stored.endsWith(`-${target}`) || stored.endsWith(`/${target}`)
  )
  const shortestSlug = (entry: any) => Math.min(...entry.slugs.map((value: string) => value.length))

  const claimed = new Set<string>()
  const claim = (target: string, entry: any) => {
    if (aliases.has(target) || claimed.has(entry.id)) return
    aliases.set(target, entry.id)
    claimed.add(entry.id)
    entry.slugs.forEach((stored: string) => { if (!aliases.has(stored)) aliases.set(stored, entry.id) })
  }

  // 1. Exact stored slug is unambiguous.
  for (const entry of candidates) {
    for (const stored of entry.slugs) {
      if (targets.includes(stored)) claim(stored, entry)
    }
  }

  // 2. Remaining slugs, longest first, each document claimed at most once.
  const remaining = targets.filter(target => !aliases.has(target)).sort((a: string, b: string) => b.length - a.length)
  for (const target of remaining) {
    const available = candidates
      .filter((entry: any) => !claimed.has(entry.id) && matches(entry, target))
      .sort((a: any, b: any) => shortestSlug(a) - shortestSlug(b))
    if (available.length > 0) claim(target, available[0])
  }

  return aliases
}

export const importService = {
  async bulkImport(options: ImportOptions) {
    const { rows } = options
    if (!rows || !Array.isArray(rows)) {
      throw new Error('Invalid data format')
    }

    rows.forEach((row, index) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`Invalid data format at row ${index + 1}: expected an object`)
      }
    })

    // A transaction can hit a transient lock/write conflict when another process
    // (index build, a parallel request) touches the same collection. Those errors
    // are retryable, and the rows must be cloned again because the import mutates
    // them (generated ids, resolved references, rewritten slugs).
    const maxAttempts = 3
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.runImport({ ...options, rows: structuredClone(rows) })
      } catch (error: any) {
        const labels: string[] = Array.isArray(error?.errorLabels) ? error.errorLabels : []
        const transient = error?.code === 112 || error?.code === 24 || labels.includes('TransientTransactionError')
        if (!transient || attempt >= maxAttempts) throw error
        await new Promise(resolve => setTimeout(resolve, 50 * attempt))
      }
    }
  },

  async runImport({ model, target, rows, locale = 'vi', identifierField = 'sku', autoFixSlug = false }: ImportOptions) {
    // A fresh database cannot create the collection implicitly inside a
    // multi-document transaction (namespace conflict on the first insert).
    try {
      await model.createCollection()
    } catch (error: any) {
      if (error?.codeName !== 'NamespaceExists') throw error
    }

    const session = await model.db.startSession()
    session.startTransaction()

    try {
      // 1. Auto-fix hierarchy slugs FIRST (categories only), so that both the
      //    existing-document matching and the generated fullPath below use the
      //    final slugs.
      if (autoFixSlug && (target === 'item_category' || target === 'content_category')) {
        await this.autoFixCategorySlugs(rows, model, locale)
      }

      // 2. Resolve references (identifier -> _id, pid/parent/categories -> _id)
      await this.resolveReferences(target, rows, model, identifierField, locale)

      // 3. Pre-sync Reference Data if needed
      if (target === 'item') {
        await this.syncItemReferences(rows)
      } else if (target === 'item_category') {
        await this.syncCategoryReferences(rows)
      } else if (target === 'content') {
        await this.syncContentReferences(rows)
      } else if (target === 'content_category') {
        await this.syncContentCategoryReferences(rows)
      }

      // 4. Prepare Stats
      const stats = {
        upserted: 0,
        modified: 0,
        failed: 0,
        total: rows.length
      }

      // 5. Fetch existing docs to identify updates
      // Using _id identification as priority if possible
      const ids = rows.map(r => r._id).filter(id => isObjectIdLike(String(id || '')))
      const existingDocsList = await model.find({ _id: { $in: ids } }).session(session)
      const docMap = new Map()
      existingDocsList.forEach((doc: any) => {
        docMap.set(doc._id.toString(), doc)
      })

      // 6. Deduplicate and process in hierarchy order (parents before children)
      const uniqueRowsMap = new Map()
      rows.forEach(row => {
        if (row._id) uniqueRowsMap.set(String(row._id), row)
      })
      const processedRows = Array.from(uniqueRowsMap.values())
      stats.total = processedRows.length
      if (processedRows.length < rows.length) {
        // Two rows resolved to the same document: one of them would be lost.
        console.warn(`[import] ${rows.length - processedRows.length} row(s) resolved to an already used document and were merged`)
      }

      const orderedRows = this.orderByHierarchy(processedRows)

      const saveRow = async (rowData: any) => {
        const data = { ...rowData }
        delete data._rowIndex
        delete data.no

        let doc = rowData._id ? docMap.get(String(rowData._id)) : null

        if (doc) {
          doc.set({
            ...data,
            isDeleted: false,
            updatedAt: Date.now()
          })
          stats.modified++
        } else {
          doc = new (model as any)({
            ...data,
            isDeleted: false,
            createdAt: Date.now(),
            updatedAt: Date.now()
          })
          stats.upserted++
        }

        await doc.save({ session })
      }

      // Parents are written before their children so that the pre-save hooks can
      // read the parent (ancestors/fullPath). Saves are sequential: concurrent
      // writes inside a single transaction cause lock/write conflicts.
      for (const entry of orderedRows) {
        await saveRow(entry.row)
      }

      await session.commitTransaction()
      return {
        success: true,
        stats
      }
    } catch (error) {
      if (session.inTransaction()) {
        await session.abortTransaction()
      }
      throw error
    } finally {
      session.endSession()
    }
  },

  async syncItemReferences(items: any[]) {
    const allTagsSet = new Set<string>()
    const allKeywordsSet = new Set<string>()
    const allAttributes: any[] = []

    items.forEach(item => {
      if (item.tags) {
        const tagsArray = Array.isArray(item.tags) ? item.tags : [item.tags]
        item.tags = tagsArray.map((t: any) => {
          const title = typeof t === 'string' ? t : (t.title || t.name || t.value || '')
          const slug = t.slug || toSlug(title)
          if (title) allTagsSet.add(title)
          return { title, slug }
        }).filter((t: any) => t.title)
      }
      if (item.keywords) item.keywords.forEach((k: any) => allKeywordsSet.add(k))
      if (item.attributes) allAttributes.push(...item.attributes)
    })

    await Promise.all([
      allTagsSet.size > 0 ? keywordService.syncTags(Array.from(allTagsSet), 'item') : Promise.resolve([]),
      allKeywordsSet.size > 0 ? keywordService.syncKeywords(Array.from(allKeywordsSet), 'item') : Promise.resolve([])
    ])
    if (allAttributes.length > 0) {
      await attributeService.syncAttributes(allAttributes, 'item')
    }
  },

  async syncCategoryReferences(categories: any[]) {
    const allTagsSet = new Set<string>()
    categories.forEach(cat => {
      if (cat.tags) {
        const tagsArray = Array.isArray(cat.tags) ? cat.tags : [cat.tags]
        cat.tags = tagsArray.map((t: any) => {
          const title = typeof t === 'string' ? t : (t.title || t.name || t.value || '')
          const slug = t.slug || toSlug(title)
          if (title) allTagsSet.add(title)
          return { title, slug }
        }).filter((t: any) => t.title)
      }
    })

    if (allTagsSet.size > 0) {
      await keywordService.syncTags(Array.from(allTagsSet), 'item') // Assuming 'item' is the correct category type allowed by keywordService
    }
  },

  async syncContentReferences(contents: any[]) {
    const allTagsSet = new Set<string>()
    const allAttributes: any[] = []

    contents.forEach(content => {
      if (content.tags) {
        const tagsArray = Array.isArray(content.tags) ? content.tags : [content.tags]
        content.tags = tagsArray.map((t: any) => {
          const title = typeof t === 'string' ? t : (t.title || t.name || t.value || '')
          const slug = t.slug || toSlug(title)
          if (title) allTagsSet.add(title)
          return { title, slug }
        }).filter((t: any) => t.title)
      }
      if (content.attributes) allAttributes.push(...content.attributes)
    })

    if (allTagsSet.size > 0) {
      await keywordService.syncTags(Array.from(allTagsSet), 'content')
    }
    if (allAttributes.length > 0) {
      await attributeService.syncAttributes(allAttributes, 'content')
    }
  },

  async syncContentCategoryReferences(categories: any[]) {
    const allTagsSet = new Set<string>()
    categories.forEach(cat => {
      if (cat.tags) {
        const tagsArray = Array.isArray(cat.tags) ? cat.tags : [cat.tags]
        cat.tags = tagsArray.map((t: any) => {
          const title = typeof t === 'string' ? t : (t.title || t.name || t.value || '')
          const slug = t.slug || toSlug(title)
          if (title) allTagsSet.add(title)
          return { title, slug }
        }).filter((t: any) => t.title)
      }
    })

    if (allTagsSet.size > 0) {
      await keywordService.syncTags(Array.from(allTagsSet), 'content') // Use 'content' tag category
    }
  },

  async resolveReferences(target: string, rows: any[], model: any, identifierField: string = 'sku', locale: string = 'vi') {
    const isCategory = target === 'item_category' || target === 'content_category' || target === 'post_categories'
    const isContent = target === 'content'
    const isItem = target === 'item'
    const refField = isCategory ? 'pid' : (isContent ? 'parent' : null)
    const isLocalizedIdentifier = identifierField === 'slug'

    const catModel = isCategory ? model : (isItem ? (await import('../models/ItemCategory')).ItemCategory : (await import('../models/ContentCategory')).ContentCategory)

    // 1. Collect all slugs and identifiers that might be referenced or used for identification
    const batchIdentifiers = new Set<string>()
    const batchSlugs = new Set<string>()
    const rowLocales = new Set<string>()

    rows.forEach(row => {
      // Primary identifier of the record itself
      if (isLocalizedIdentifier) {
        const record = toLocalizedRecord(row[identifierField], locale)
        Object.keys(record).forEach(key => rowLocales.add(key))
        Object.values(record).forEach(value => { if (value) batchIdentifiers.add(value) })
      } else {
        const idVal = row[identifierField]
        if (idVal !== undefined && idVal !== null && idVal !== '') {
          if (typeof idVal === 'object') Object.values(idVal).forEach((v: any) => { if (v) batchIdentifiers.add(String(v)) })
          else batchIdentifiers.add(String(idVal))
        }
      }

      // Slugs for reference resolution (parents, categories)
      if (refField) {
        const refVal = row[refField]
        if (typeof refVal === 'string' && !isObjectIdLike(refVal)) batchSlugs.add(refVal)
      }

      // Slugs referenced in categories array
      if ((isItem || isContent) && row.categories && Array.isArray(row.categories)) {
        row.categories.forEach((c: any) => {
          if (typeof c === 'string' && !isObjectIdLike(c)) batchSlugs.add(c)
        })
      }

      if (row.slug && typeof row.slug === 'object') Object.keys(row.slug).forEach(key => rowLocales.add(key))
    })

    const locales = resolveLocales(locale, rowLocales)

    // 2. Build the lookup query.
    // Localized fields are Mongoose Maps: querying `{ slug: { $in: [...] } }` makes
    // Mongoose cast each string into a Map and throws
    // "Iterator value n is not an entry object". Always query the language sub-paths.
    const queries: any[] = []

    if (batchIdentifiers.size > 0) {
      if (isLocalizedIdentifier) {
        for (const lang of locales) {
          queries.push({ [`${identifierField}.${lang}`]: { $in: Array.from(batchIdentifiers) } })
        }
      } else {
        queries.push({ [identifierField]: { $in: Array.from(batchIdentifiers) } })
      }
    }

    if (batchSlugs.size > 0) {
      for (const lang of locales) {
        queries.push({ [`slug.${lang}`]: { $in: Array.from(batchSlugs) } })
      }
    }

    if (queries.length === 0) {
      // Still need to assign new ObjectIds to rows even if no existing docs are found
      rows.forEach(row => {
        if (!row._id) row._id = new Types.ObjectId().toString()
      })
      return
    }

    const identifierQuery = { $or: queries }

    // For categories, query the 'model' directly if it's a category target
    // For items/content, query the 'catModel' for categories
    // The identifier field (sku) must be selected too, otherwise the manifest has
    // no sku aliases and every re-import inserts duplicates instead of updating.
    const [existingMainDocs, existingCatDocs] = await Promise.all([
      model.find(identifierQuery).select(`_id slug ${identifierField}`).lean(),
      (catModel && catModel !== model) ? catModel.find(identifierQuery).select('_id slug').lean() : Promise.resolve([])
    ])

    const idManifest = new Map<string, string>()
    const registerDoc = (doc: any) => {
      const id = String(doc._id)

      // Add by main identifier (e.g. sku)
      const mainId = doc[identifierField]
      if (mainId !== undefined && mainId !== null && mainId !== '') {
        if (typeof mainId === 'object') Object.values(mainId).forEach((v: any) => { if (v) idManifest.set(String(v), id) })
        else idManifest.set(String(mainId), id)
      }

      // Add by slug (for reference resolution)
      const slugRecord = toLocalizedRecord(doc.slug, locale)
      Object.values(slugRecord).forEach(value => {
        if (value && !idManifest.has(value)) idManifest.set(value, id)
      })
    }
    existingMainDocs.forEach(registerDoc)
    existingCatDocs.forEach(registerDoc)

    // Stored slugs may carry a prefix ("parent-child") while the file uses the
    // short slug. Match those by suffix so a re-import updates the document
    // instead of inserting a duplicate.
    if (isLocalizedIdentifier) {
      const unresolved = Array.from(batchIdentifiers).filter(value => value && !idManifest.has(value))
      if (unresolved.length > 0) {
        const aliases = await findIdsBySlugSuffix(model, unresolved, locales, locale)
        aliases.forEach((id, alias) => { if (!idManifest.has(alias)) idManifest.set(alias, id) })
      }
    }

    // 3. Pass 1: Assign IDs to rows in the batch (existing or new)
    rows.forEach(row => {
      let existingId: string | undefined

      if (isLocalizedIdentifier) {
        for (const value of Object.values(toLocalizedRecord(row[identifierField], locale))) {
          const found = value ? idManifest.get(value) : undefined
          if (found) {
            existingId = found
            break
          }
        }
      } else {
        const idVal = row[identifierField]
        if (idVal !== undefined && idVal !== null && idVal !== '') {
          existingId = typeof idVal === 'object'
            ? idManifest.get(String(Object.values(idVal)[0] ?? ''))
            : idManifest.get(String(idVal))
        }
      }

      row._id = existingId || new Types.ObjectId().toString()

      // Add this row to the manifest so children/references in the same batch can find it
      const rowId = String(row._id)
      const addAlias = (value: any) => { if (value) idManifest.set(String(value), rowId) }

      if (isLocalizedIdentifier) {
        Object.values(toLocalizedRecord(row[identifierField], locale)).forEach(addAlias)
      } else {
        const idVal = row[identifierField]
        if (idVal !== undefined && idVal !== null && idVal !== '') {
          if (typeof idVal === 'object') Object.values(idVal).forEach(addAlias)
          else addAlias(idVal)
        }
      }
      Object.values(toLocalizedRecord(row.slug, locale)).forEach(addAlias)
    })

    // 3b. Hierarchical slugs: a category imported with autoFixSlug stores
    //     "parent-child-grandchild", while the product file still references the
    //     original "grandchild" slug. Match the slugs left unresolved against
    //     the tail of the stored slug, on a '-' / '/' boundary.
    if ((isItem || isContent) && catModel) {
      const unresolved = new Set<string>()
      rows.forEach((row) => {
        if (!Array.isArray(row.categories)) return
        row.categories.forEach((c: any) => {
          if (typeof c === 'string' && !isObjectIdLike(c) && !idManifest.has(c)) unresolved.add(c)
        })
      })

      if (unresolved.size > 0) {
        const aliases = await findIdsBySlugSuffix(catModel, unresolved, locales, locale)
        aliases.forEach((id, alias) => { if (!idManifest.has(alias)) idManifest.set(alias, id) })
      }
    }

    // 4. Pass 2: Resolve references using the manifest
    for (const row of rows) {
      // A. Resolve single reference: pid or parent
      if (refField) {
        const refVal = row[refField]
        if (typeof refVal === 'string' && !isObjectIdLike(refVal)) {
          row[refField] = idManifest.get(refVal) || null
        }
      }

      // B. Resolve array reference: categories
      if ((isItem || isContent) && row.categories && Array.isArray(row.categories)) {
        row.categories = row.categories.map((c: any) => {
          if (typeof c === 'string' && !isObjectIdLike(c)) {
            return idManifest.get(c) || null
          }
          return c
        }).filter(Boolean)
      }
    }
  },

  /**
   * Keeps the slugs from the file and only disambiguates real clashes.
   *
   * Previous behaviour prefixed the parent's (already prefixed) slug into every
   * child, so a 4-level file produced
   * "noi-that-the-one-noi-that-van-phong-ghe-van-phong-ghe-lanh-dao-cao-cap".
   * The hierarchy is already stored in `fullPath`, so the slug only needs to be
   * unique: a slug keeps its file value and gains a parent segment only when
   * another category of the same batch already uses it.
   *
   * Runs on slugs only, before ids are resolved:
   *  - pid may be the slug of a row in the same file, the slug of an existing
   *    document or the ObjectId of an existing document.
   *  - pid is pointed at the parent's final slug afterwards so the reference
   *    resolution that follows still matches.
   */
  async autoFixCategorySlugs(rows: any[], model: any, locale: string = 'vi') {
    const rowLocales = new Set<string>()
    rows.forEach((row) => {
      if (row.slug && typeof row.slug === 'object') Object.keys(row.slug).forEach(key => rowLocales.add(key))
    })
    const locales = resolveLocales(locale, rowLocales)

    // 1. Resolve pid against rows of the batch first, then against stored docs.
    const rowBySlug = new Map<string, any>()
    const rowById = new Map<string, any>()
    rows.forEach((row) => {
      if (row._id) rowById.set(String(row._id), row)
      Object.values(toLocalizedRecord(row.slug, locale)).forEach((value) => {
        if (value) rowBySlug.set(String(value), row)
      })
    })

    const externalByKey = new Map<string, any>()
    const parentIds = new Set<string>()
    const parentSlugs = new Set<string>()
    rows.forEach((row) => {
      if (!row.pid) return
      if (isObjectIdLike(row.pid)) parentIds.add(String(row.pid))
      else parentSlugs.add(String(row.pid))
    })

    if (parentIds.size > 0) {
      const docs = await model.find({ _id: { $in: Array.from(parentIds) } }).select('_id slug').lean()
      docs.forEach((doc: any) => externalByKey.set(String(doc._id), doc))
    }
    if (parentSlugs.size > 0) {
      const docs = await model.find({
        $or: locales.map(lang => ({ [`slug.${lang}`]: { $in: Array.from(parentSlugs) } }))
      }).select('_id slug').lean()
      docs.forEach((doc: any) => {
        externalByKey.set(String(doc._id), doc)
        Object.values(toLocalizedRecord(doc.slug, locale)).forEach((value) => {
          if (value && !externalByKey.has(String(value))) externalByKey.set(String(value), doc)
        })
      })
    }

    const parentOf = (row: any) => {
      if (!row.pid) return null
      // Maps below still hold the *original* slugs: every write happens after
      // the whole tree has been resolved.
      return rowBySlug.get(String(row.pid)) || rowById.get(String(row.pid)) || externalByKey.get(String(row.pid)) || null
    }

    // 2. Resolve the final slug of every row, parents first.
    const finalSlugs = new Map<any, Record<string, string>>()
    const used = new Set<string>()

    const resolveRow = (row: any, stack: Set<any>): Record<string, string> => {
      const cached = finalSlugs.get(row)
      if (cached) return cached

      const own = toLocalizedRecord(row.slug, locale)
      const result: Record<string, string> = {}
      const parent = stack.has(row) ? null : parentOf(row)
      const parentSlugsResolved = parent ? resolveRow(parent, new Set([...stack, row])) : null

      for (const lang of Object.keys(own)) {
        const base = own[lang]
        if (!base) continue

        let final = base
        // Keep an already prefixed slug as it is: it was made unique on purpose.
        const parentValue = parentSlugsResolved?.[lang] || (parentSlugsResolved ? Object.values(parentSlugsResolved)[0] : '')
        const alreadyPrefixed = !!parentValue && final.startsWith(`${parentValue}-`)

        const taken = () => used.has(`${lang}:${final}`)

        if (!alreadyPrefixed && taken()) {
          // Only a real clash adds a prefix, and only one segment per ancestor.
          let ancestor = parent
          for (let depth = 0; ancestor && depth < 8 && taken(); depth++) {
            const ancestorSlugs = resolveRow(ancestor, new Set([...stack, row]))
            const ancestorValue = ancestorSlugs[lang] || Object.values(ancestorSlugs)[0]
            if (ancestorValue) final = toSlug(`${ancestorValue}-${base}`)
            ancestor = parentOf(ancestor)
          }
          // Still clashing (duplicate rows in the file): fall back to a counter.
          const root = final
          let counter = 2
          while (taken()) final = `${root}-${counter++}`
        }

        result[lang] = final
        used.add(`${lang}:${final}`)
      }

      finalSlugs.set(row, result)
      return result
    }

    rows.forEach(row => resolveRow(row, new Set()))

    // 3. Write the slugs back and point pid at the parent's final slug so that
    //    resolveReferences can find it in the batch manifest.
    rows.forEach((row) => {
      const resolved = finalSlugs.get(row)
      if (resolved && Object.keys(resolved).length > 0) row.slug = resolved

      if (!row.pid || isObjectIdLike(row.pid)) return
      const parent = parentOf(row)
      const parentResolved = parent ? finalSlugs.get(parent) : null
      const newParentSlug = parentResolved?.[locale] || (parentResolved ? Object.values(parentResolved)[0] : '')
      if (newParentSlug) row.pid = newParentSlug
    })
  },

  /**
   * Sorts rows so that parents always come before their children.
   * Rows whose parent is not part of the batch are roots (depth 0).
   */
  orderByHierarchy(rows: any[]): Array<{ row: any, depth: number }> {
    const indexById = new Map<string, number>()
    rows.forEach((row, index) => {
      if (row && row._id) indexById.set(String(row._id), index)
    })

    const children = new Map<number, number[]>()
    const roots: number[] = []

    rows.forEach((row, index) => {
      const pid = row && row.pid ? String(row.pid) : null
      const parentIndex = pid ? indexById.get(pid) : undefined

      if (parentIndex === undefined || parentIndex === index) {
        roots.push(index)
      } else {
        const list = children.get(parentIndex) || []
        list.push(index)
        children.set(parentIndex, list)
      }
    })

    const depths = new Map<number, number>()
    const queue: Array<[number, number]> = roots.map(index => [index, 0])

    while (queue.length > 0) {
      const [index, depth] = queue.shift() as [number, number]
      if (depths.has(index)) continue
      depths.set(index, depth)
      for (const childIndex of children.get(index) || []) {
        if (!depths.has(childIndex)) queue.push([childIndex, depth + 1])
      }
    }

    return rows
      .map((row, index) => ({ row, index, depth: depths.get(index) }))
      // Rows caught in a pid cycle keep an unknown depth and are written last
      .sort((a, b) => (a.depth ?? Number.MAX_SAFE_INTEGER) - (b.depth ?? Number.MAX_SAFE_INTEGER) || a.index - b.index)
      .map(({ row, depth }) => ({ row, depth: depth ?? Number.MAX_SAFE_INTEGER }))
  }
}
