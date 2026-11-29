import mongoose, { type Model } from 'mongoose'
import { configService } from '~~/server/services/config.service'
import { History, HistorySchema } from '~~/server/models/History'
import { createConnectionHelper } from '~~/server/utils/mongo.database'

export const historyService = {
  /**
   * Calculates the diff between two objects.
   * Deeply compares structures and handles ObjectIds, Dates, and Arrays.
   */
  /**
   * Internal cleaner used by calculateDiff and logChange
   */
  clean(obj: any, customIgnoreKeys?: string[]) {
    if (!obj) return null
    const ignoreKeys = customIgnoreKeys || ['updatedAt', 'createdAt', 'lastLogin', 'history', '_id', '__v', 'searchString', 'updatedBy', 'lastChangePassAt']

    // 1. Convert Mongoose Document to POJO if needed
    const raw = (obj && typeof obj.toObject === 'function')
      ? obj.toObject({ flattenMaps: true, virtuals: false, depopulate: true })
      : obj

    // 2. Use a custom replacer to catch any remaining Maps (important for POJOs from existing.toObject())
    const json = JSON.stringify(raw, (_key, value) => {
      // Check for native Map or MongooseMap
      if (value instanceof Map || (value && typeof value === 'object' && value.constructor?.name === 'MongooseMap')) {
        return Object.fromEntries(value)
      }
      return value
    })

    const plain = JSON.parse(json)

    // 3. Filter out ignored keys using filter instead of delete for performance
    return Object.fromEntries(
      Object.entries(plain).filter(([key]) => !ignoreKeys.includes(key))
    )
  },

  calculateDiff(oldData: any, newData: any): Record<string, { old: any, new: any }> | undefined {
    // Standardize clean data before diff
    const before = this.clean(oldData)
    const after = this.clean(newData)

    if (!before && !after) return undefined

    const changes: any = {}
    const b = before || {}
    const a = after || {}
    const allKeys = new Set([...Object.keys(b), ...Object.keys(a)])

    for (const key of allKeys) {
      const valBefore = b[key]
      const valAfter = a[key]

      // Compare using JSON.stringify for deep matching
      if (JSON.stringify(valBefore || null) !== JSON.stringify(valAfter || null)) {
        changes[key] = {
          old: valBefore,
          new: valAfter
        }
      }
    }

    return Object.keys(changes).length > 0 ? changes : undefined
  },

  async getHistoryModel() {
    try {
      const uri = configService.get('history_mongo_uri')
      if (!uri) return null

      // Use globalThis to persist connection across HMR/reloads
      const globalHistory = globalThis as any
      if (!globalHistory.__historyConn) {
        globalHistory.__historyConn = null
        globalHistory.__historyUri = null
        globalHistory.__historyModel = null
        globalHistory.__historyLastAttempt = 0
      }

      // If URI changed, reset
      if (globalHistory.__historyUri !== uri) {
        if (globalHistory.__historyConn) {
          await globalHistory.__historyConn.close().catch(() => { })
        }
        globalHistory.__historyConn = null
        globalHistory.__historyModel = null
        globalHistory.__historyUri = uri
        globalHistory.__historyLastAttempt = 0
      }

      // 1. Return if ready
      if (globalHistory.__historyConn && globalHistory.__historyModel && globalHistory.__historyConn.readyState === 1) {
        return globalHistory.__historyModel
      }

      // 2. Cooldown check (60s)
      const now = Date.now()
      if (globalHistory.__historyLastAttempt && (now - globalHistory.__historyLastAttempt < 60000)) {
        return null
      }

      // 3. Try connect
      const dbName = configService.get('history_mongodb_name')
      const cleanUri = uri.trim()
      globalHistory.__historyLastAttempt = now

      try {
        // Now this AWAITS the actual connection because of .asPromise() in helper
        globalHistory.__historyConn = await createConnectionHelper(cleanUri, dbName, 'History')

        globalHistory.__historyConn.on('error', (err: any) => {
          console.log(`[HistoryService] Separate DB disconnected: ${err.message}`)
          globalHistory.__historyConn = null
          globalHistory.__historyModel = null
        })

        globalHistory.__historyModel = globalHistory.__historyConn.model('histories', HistorySchema)
        return globalHistory.__historyModel
      } catch (e: any) {
        console.log(`[HistoryService] Separate DB Connection Failed: ${e.message}`)
        globalHistory.__historyConn = null
        globalHistory.__historyModel = null
        return null
      }
    } catch (error) {
      return null
    }
  },

  /**
   * Options for logging a change.
   */
  log(options: Models.LogChangeOptions) {
    return this.logChange(options)
  },

  /**
   * Logs a change to a document's history.
   * Respects the 'history_logging_enabled' system configuration.
   * ISOLATED: Errors here will not affect the main application flow.
   */
  async logChange(options: Models.LogChangeOptions) {
    const { model, docId, actor, ip, before, after, action = 'update', session, customChanges } = options
    try {
      const isEnabled = configService.get('history_logging_enabled', true)
      if (!isEnabled) return

      if (!after && action !== 'delete') return

      const logLevel = configService.get('history_log_level', 'detailed')
      let changes: any = customChanges

      if (!changes) {
        if (action === 'create' || !before) {
          // action = 'create' // Not re-assigning destructured const
        } else if (action === 'delete') {
          changes = undefined
        } else if (logLevel === 'detailed') {
          changes = this.calculateDiff(before, after)
          if (!changes) return
        }
      }

      // Prepare actor snapshot
      let actorSnapshot: any = { _id: 'system', name: 'System', username: 'system' }
      if (typeof actor === 'object' && actor) {
        const userId = actor._id || actor.id || actor.userId
        if (userId) {
          actorSnapshot = {
            _id: userId,
            name: actor.profile?.fullName || actor.name || actor.username || 'User',
            username: actor.username || 'user',
            avatar: typeof actor.profile?.avatar === 'string' ? actor.profile.avatar : actor.profile?.avatar?.url
          }
        }
      } else if (typeof actor === 'string' && actor !== 'system') {
        actorSnapshot = { _id: actor, name: 'User', username: 'user' }
      }

      const logEntry: any = {
        ip: ip || null,
        by: actorSnapshot,
        at: Date.now(),
        action: action === 'create' && !before ? 'create' : action,
        changes: changes
      }

      const mode = configService.get('history_storage_mode', 'embedded')
      if (mode === 'separate') {
        await this.logToSeparate(model, docId, logEntry, session)
      } else {
        await this.logToEmbedded(model, docId, logEntry, session)
      }
    } catch (error) {
      console.error('[HistoryService] Failed to log change:', error)
    }
  },

  /**
   * MODE: Embedded (Original behavior - inside document)
   */
  async logToEmbedded(model: any, docId: any, logEntry: any, session?: any) {
    try {
      await model.findByIdAndUpdate(docId, {
        $push: { history: logEntry }
      }, { session })
    } catch (e) {
      console.error('[HistoryService] logToEmbedded failed:', e)
    }
  },

  /**
   * MODE: Separate (Separate collection/DB)
   */
  async logToSeparate(model: any, docId: any, logEntry: any, session?: any) {
    try {
      logEntry.docId = docId
      logEntry.modelName = model.modelName

      const separateModel = await this.getHistoryModel()
      const historyModel = separateModel || History

      const log = new historyModel(logEntry)

      // Only use session if it's the primary DB connection (separateModel is null)
      await log.save({ session: separateModel ? undefined : session })
    } catch (e) {
      console.error('[HistoryService] logToSeparate failed:', e)
    }
  },

  /**
   * Creates a standard event handler for fetching paginated history from a document.
   */
  createHistoryHandler(model: Model<any>, idParamName: string = 'id') {
    return defineEventHandler(async (event) => {
      try {
        const id = event.context.params?.[idParamName]
        if (!id) throw createError({ statusCode: 400, message: 'ID required' })

        const currentUser = event.context.user
        if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

        const query = getQuery(event)
        const limit = parseInt(query.limit as string) || 10
        const cursor = query.cursor as string

        const mode = configService.get('history_storage_mode', 'embedded')
        let history: any[] = []

        if (mode === 'separate') {
          history = await this.readFromSeparate(model, id, limit, cursor)
        } else {
          history = await this.readFromEmbedded(model, id, limit, cursor)
        }

        const nextCursor = history.length === limit ? history[history.length - 1].at : null
        return { success: true, data: history, nextCursor }
      } catch (error: any) {
        if (error.statusCode) throw error
        if (error.kind === 'ObjectId' || error.name === 'CastError')
          throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Resource not found' })

        // Fail gracefully for history errors - just return empty list
        console.error('[HistoryService] Gracefully handling history read error:', error.message)
        return { success: true, data: [], nextCursor: null }
      }
    })
  },

  /**
   * READ: Separate Mode
   */
  async readFromSeparate(model: Model<any>, id: string, limit: number, cursor?: string) {
    try {
      const modelToQuery = (await this.getHistoryModel()) || History
      const findQuery: any = {
        docId: new mongoose.Types.ObjectId(id),
        modelName: model.modelName
      }
      if (cursor) {
        findQuery.at = { $lt: Number(cursor) }
      }

      return await modelToQuery.find(findQuery)
        .sort({ at: -1 })
        .limit(limit)
        .lean()
    } catch (e) {
      console.error('[HistoryService] readFromSeparate failed:', e)
      return []
    }
  },

  /**
   * READ: Embedded Mode
   */
  async readFromEmbedded(model: Model<any>, id: string, limit: number, cursor?: string) {
    try {
      const pipeline: any[] = [
        { $match: { _id: new mongoose.Types.ObjectId(id) } },
        { $unwind: '$history' },
        { $sort: { 'history.at': -1 } }
      ]

      if (cursor)
        pipeline.push({ $match: { 'history.at': { $lt: Number(cursor) } } })

      pipeline.push({ $limit: limit })
      pipeline.push({ $replaceRoot: { newRoot: '$history' } })

      return await model.aggregate(pipeline)
    } catch (e) {
      console.error('[HistoryService] readFromEmbedded failed:', e)
      return []
    }
  }
}
