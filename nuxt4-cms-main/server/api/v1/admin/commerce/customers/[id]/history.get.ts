import mongoose from 'mongoose'
import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    if (!id) throw createError({ statusCode: 400, message: 'ID required' })

    const currentUser = event.context.user
    if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

    const query = getQuery(event)
    const limit = parseInt(query.limit as string) || 12
    const cursor = query.cursor as string

    // 1. Resolve User and their linked Customer record
    let customer: any = await Customer.findById(id).select('userId').lean()
    let user: any = null
    if (customer) {
      user = await User.findById(customer.userId).select('_id').lean()
    } else {
      user = await User.findById(id).select('customerId').lean()
      if (user) {
        customer = await Customer.findOne({ userId: user._id }).select('_id').lean()
      }
    }

    if (!user || !customer) throw createError({ statusCode: 404, message: 'Customer record not found' })

    const userOid = new mongoose.Types.ObjectId(user._id)
    const customerOid = new mongoose.Types.ObjectId(customer._id)

    // 2. Build aggregation pipeline to merge history from both collections
    const pipeline: any[] = [
      { $match: { _id: userOid } },
      { $project: { history: 1 } },
      { $unwind: '$history' },
      { $replaceRoot: { newRoot: '$history' } }
    ]

    // If there is a linked customer record, union their history
    if (customerOid) {
      pipeline.push({
        $unionWith: {
          coll: 'customers',
          pipeline: [
            { $match: { _id: customerOid } },
            { $project: { history: 1 } },
            { $unwind: '$history' },
            { $replaceRoot: { newRoot: '$history' } }
          ]
        }
      })
    }

    // Sort by timestamp descending
    pipeline.push({ $sort: { at: -1 } })

    // Pagination via cursor
    if (cursor) {
      pipeline.push({ $match: { at: { $lt: Number(cursor) } } })
    }

    pipeline.push({ $limit: limit })

    // Lookup the user who performed each action
    pipeline.push({
      $lookup: {
        from: 'users',
        localField: 'by',
        foreignField: '_id',
        as: 'by',
        pipeline: [{ $project: { username: 1, 'profile.avatar': 1, 'profile.fullName': 1 } }]
      }
    })
    pipeline.push({ $unwind: { path: '$by', preserveNullAndEmptyArrays: true } })

    const history = await User.aggregate(pipeline)

    const nextCursor = history.length === limit ? history[history.length - 1].at : null

    return { success: true, data: history, nextCursor }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
