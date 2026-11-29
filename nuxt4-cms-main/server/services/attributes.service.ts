import mongoose, { Types } from 'mongoose'
import { Attribute } from '~~/server/models/Attribute'
import { Option } from '~~/server/models/Option'
import { configService } from '~~/server/services/config.service'
import { mongoService } from '~~/server/utils/mongo.helper'
import { historyService } from '~~/server/services/history.service'

export const attributeService = {
  async getAttributes(body: any) {
    const filter: any = { isDeleted: body.isDeleted ?? false }
    if (body.q) {
      filter.$or = [
        { title: { $regex: body.q, $options: 'i' } },
        { values: { $regex: body.q, $options: 'i' } }
      ]
    }

    // Support filtering by type (e.g., 'item', 'content', 'category')
    if (body.type) {
      filter.type = body.type
    }

    return await mongoService.getPaginationList({
      model: Attribute,
      query: filter,
      fields: body.fields || body.projection || '-history',
      sort: body.sort || '-createdAt',
      limit: body.limit,
      cursor: body.cursor
    })
  },

  async getAttribute(id: string) {
    const attribute = await Attribute.findById(id).lean()
    if (!attribute) throw createError({ statusCode: 404, message: 'Attribute not found', statusMessage: 'error.not_found' })
    return attribute
  },

  async createAttribute(data: any, user: any, ip: string | null) {
    const attribute = await Attribute.create(data)

    // Log history
    await historyService.logChange({
      model: Attribute,
      docId: attribute._id,
      actor: user,
      ip,
      before: null,
      after: attribute.toObject(),
      action: 'create'
    })

    return attribute
  },

  async updateAttribute(id: string, data: any, user: any, ip: string | null) {
    const before = await Attribute.findById(id).lean()
    if (!before) throw createError({ statusCode: 404, message: 'Attribute not found', statusMessage: 'error.not_found' })

    const attribute = await Attribute.findByIdAndUpdate(
      id,
      { $set: data },
      { returnDocument: 'after' }
    ).lean()

    if (!attribute) throw createError({ statusCode: 404, message: 'Attribute not found', statusMessage: 'error.not_found' })

    // Log history (will check config toggle inside logChange)
    await historyService.logChange({
      model: Attribute,
      docId: id,
      actor: user,
      ip,
      before,
      after: attribute,
      action: 'update'
    })

    return attribute
  },

  async updateAttributesStatus(ids: string | string[], isDeleted: boolean, user: any, ip: string | null) {
    const idList = Array.isArray(ids) ? ids : [ids]
    const targetIsDeleted = isDeleted
    const actorId = user?.userId || user?._id || 'system'
    const action = targetIsDeleted ? 'delete' : 'restore'

    // Fetch documents before update to get current state (needed for logChange if we want diffs,
    // but for delete/restore we usually don't need diffs)
    const docs = await Attribute.find({ _id: { $in: idList } }).lean()

    const result = await Attribute.updateMany(
      { _id: { $in: idList } },
      {
        $set: {
          isDeleted: targetIsDeleted,
          deletedAt: targetIsDeleted ? Date.now() : null
        }
      }
    )

    // Log history for each document
    for (const doc of docs) {
      await historyService.logChange({
        model: Attribute,
        docId: doc._id,
        actor: user,
        ip,
        before: doc,
        after: { ...doc, isDeleted: targetIsDeleted },
        action
      })
    }

    return result
  },

  async deleteAttributes(ids: string | string[]) {
    const idList = Array.isArray(ids) ? ids : [ids]
    return await Attribute.deleteMany({ _id: { $in: idList } })
  },

  async checkAttribute(title: string, type?: string, excludeId?: string) {
    const query: any = { isDeleted: { $ne: true } }
    if (excludeId && mongoose.isValidObjectId(excludeId)) {
      query._id = { $ne: excludeId }
    }
    if (type) query.type = type

    if (title) {
      // Escape special characters in title for regex
      const safeTitle = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const exists = await Attribute.exists({
        ...query,
        title: { $regex: new RegExp(`^${safeTitle}$`, 'i') }
      })
      return !!exists
    }
    return false
  },

  async sortAttributes(items: { _id: string, sort: number }[]) {
    const bulkOps = items.map((item: { _id: string, sort: number }) => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(item._id) },
        update: { $set: { sort: item.sort } }
      }
    }))

    if (bulkOps.length > 0) return await Attribute.bulkWrite(bulkOps)
    return null
  },

  async syncAttributes(attributes: any[], type: 'content' | 'item' = 'content') {
    if (!attributes || attributes.length === 0) return
    if (configService.get('sync_attributes_mode') !== 'db') return

    for (const attr of attributes) {
      const title = attr.title || attr.k
      if (!title) continue

      const values = attr.options || (attr.value ? [attr.value] : (attr.v ? [attr.v] : []))
      if (values.length === 0) continue

      // Find existing attribute definition by title and type
      let attrDef = await Attribute.findOne({ title: title, type })

      if (!attrDef) {
        try {
          attrDef = await Attribute.create({
            title: title,
            slug: attr.code || undefined, // Let model auto-generate if missing
            type,
            values
          })
        } catch (e) {
          // Handle race condition if created concurrently
          attrDef = await Attribute.findOne({ title: title, type })
        }
      }

      // Add new values if they don't exist
      if (attrDef) {
        let changed = false
        for (const val of values) {
          if (!attrDef.values.includes(val)) {
            attrDef.values.push(val)
            changed = true
          }
        }
        if (changed) await attrDef.save()
      }
    }
  },

  async syncOptions(options: any[]) {
    if (!options || options.length === 0) return
    if (configService.get('sync_attributes_mode') !== 'db') return

    for (const opt of options) {
      if (!opt.title || !opt.code) continue

      let optDef = await Option.findOne({ code: opt.code })

      if (!optDef) {
        try {
          optDef = await Option.create({
            title: opt.title,
            code: opt.code,
            ui_type: opt.ui_type || 'text',
            values: opt.values || []
          })
        } catch (e) {
          // Race condition
        }
      } else {
        // Merge new values into global definition
        let changed = false
        const incomingValues = opt.values || []

        // Values in Option model are { label, value, meta }
        for (const iVal of incomingValues) {
          // Check if value code already exists in global definition
          const exists = optDef.values.find((v: any) => v.value === iVal.value)
          if (!exists) {
            optDef.values.push({
              label: iVal.label,
              value: iVal.value,
              meta: iVal.meta || ''
            })
            changed = true
          }
        }

        if (changed) {
          await optDef.save()
        }
      }
    }
  }
}
