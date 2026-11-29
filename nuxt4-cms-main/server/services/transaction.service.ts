import mongoose, { type ClientSession } from 'mongoose'
import { PaymentTransaction, type IPaymentTransaction } from '~~/server/models/PaymentTransaction'
import { Order } from '~~/server/models/Order'
import { PurchaseOrder } from '~~/server/models/PurchaseOrder'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { notificationService } from '~~/server/services/notification.service'
import { mongoService } from '~~/server/utils/mongo.helper'

export const transactionService = {
  /**
   * Create a new transaction (Ledger Entry)
   * Automatically updates the debt status of the referenced document.
   */
  async create(data: Partial<IPaymentTransaction>, session?: ClientSession) {
    // 1. Validate Source and PartnerType
    if (data.source === 'import' && data.partnerType !== 'Supplier') {
      throw new Error(`Invalid operation: "import" source must have "Supplier" partnerType`)
    }

    // 1.5 Resolve ReferenceId from Code if provided
    if (data.referenceCode && !data.referenceId) {
      if (data.referenceModel === 'Order') {
        const doc = await Order.findOne({ code: data.referenceCode }).session(session || null)
        if (doc) data.referenceId = doc._id as any
      } else if (data.referenceModel === 'PurchaseOrder') {
        const doc = await PurchaseOrder.findOne({ code: data.referenceCode }).session(session || null)
        if (doc) data.referenceId = doc._id as any
      }
    }

    // 1.6 Normalize IDs
    if (typeof data.partnerId === 'string') {
      if (data.partnerId && mongoose.Types.ObjectId.isValid(data.partnerId)) {
        data.partnerId = new mongoose.Types.ObjectId(data.partnerId) as any
      } else {
        delete data.partnerId
      }
    }
    if (typeof data.referenceId === 'string') {
      if (data.referenceId && mongoose.Types.ObjectId.isValid(data.referenceId)) {
        data.referenceId = new mongoose.Types.ObjectId(data.referenceId) as any
      } else {
        delete data.referenceId
      }
    }

    if (!(data as any).code) {
      (data as any).code = await generateCodeCounter('PT', 'payment_transactions', 'YYMM', 4, session || null)
    }

    // 2. Create Transaction
    const transaction = await PaymentTransaction.create([data], { session })
    const createdTx = transaction[0]

    if (!createdTx) {
      throw new Error('Failed to create transaction')
    }

    // 3. Update Debt Status
    // Only update debt for specific categories related to sales and purchases
    const isSale = ['sale', 'debt_collection'].includes(createdTx.category)
    const isPurchase = ['purchase', 'debt_payment'].includes(createdTx.category)

    const shouldUpdateDebt = (isSale || isPurchase) &&
      createdTx.referenceId &&
      ['Order', 'PurchaseOrder'].includes(createdTx.referenceModel as string)

    if (shouldUpdateDebt) {
      await this.updateDebtStatus(
        createdTx.referenceId!.toString(),
        createdTx.referenceModel as 'Order' | 'PurchaseOrder',
        session
      )
    }

    // Notify Admin (Accounting)
    await notificationService.sendToAdmins({
      title: 'New Payment Transaction',
      message: `Transaction ${createdTx.code || createdTx._id} (${createdTx.amount}) - ${createdTx.status}`,
      type: 'payment',
      priority: 'high',
      actionUrl: `/finance/transactions`
    })

    // Notify Customer if applicable
    if (createdTx.partnerType === 'Customer' && createdTx.partnerId) {
      await notificationService.sendToCustomer(createdTx.partnerId.toString(), {
        title: 'Payment Transaction',
        message: `Transaction ${createdTx.code || createdTx._id} of ${createdTx.amount} recorded.`,
        type: 'payment',
        actionUrl: `/finance/transactions`
      })
    }

    return createdTx
  },

  /**
   * Get List of Transactions with Filtering
   */
  async getList(params: {
    page?: number
    limit?: number
    cursor?: string | number
    type?: string
    source?: string
    startDate?: number
    endDate?: number
    keyword?: string
  }) {
    const limit = params.limit || 20
    const filter: any = {}

    if (params.type) filter.type = params.type
    if (params.source) filter.source = params.source

    if (params.startDate || params.endDate) {
      filter.createdAt = {}
      if (params.startDate) filter.createdAt.$gte = params.startDate
      if (params.endDate) filter.createdAt.$lte = params.endDate
    }

    if (params.keyword) {
      filter.$or = [
        { referenceCode: { $regex: params.keyword, $options: 'i' } },
        { note: { $regex: params.keyword, $options: 'i' } },
        { code: { $regex: params.keyword, $options: 'i' } }
      ]
    }

    const [listRes, aggRes] = await Promise.all([
      params.cursor
        ? mongoService.getPaginationList({
          model: PaymentTransaction,
          query: filter,
          limit,
          cursor: params.cursor,
          sort: '-createdAt',
          populate: { path: 'createdBy', select: 'username email profile.fullName profile.avatar' }
        })
        : mongoService.getList({
          model: PaymentTransaction,
          query: filter,
          limit,
          page: params.page,
          sort: '-createdAt',
          populate: { path: 'createdBy', select: 'username email profile.fullName profile.avatar' }
        }),
      PaymentTransaction.aggregate([
        { $match: filter },
        {
          $facet: {
            summary: [
              { $group: { _id: '$type', total: { $sum: '$amount' } } }
            ],
            totalCount: [
              { $count: 'count' }
            ]
          }
        }
      ])
    ])

    const totals = aggRes[0]?.summary || []
    const totalCount = aggRes[0]?.totalCount?.[0]?.count || 0
    const income = totals.find((t: any) => t._id === 'in')?.total || 0
    const expense = totals.find((t: any) => t._id === 'out')?.total || 0

    return {
      ...listRes,
      total: totalCount,
      summary: {
        income,
        expense,
        balance: income - expense
      }
    }
  },

  /**
   * Update Debt Status of Referenced Document (Order/PurchaseOrder)
   */
  async updateDebtStatus(
    refId: string,
    refModel: 'Order' | 'PurchaseOrder',
    session?: ClientSession
  ) {
    // 1. Calculate Total Paid
    // Re-query with specific type filter based on Model
    const matchFilter: any = {
      referenceId: new mongoose.Types.ObjectId(refId),
      referenceModel: refModel,
      status: 'completed'
    }

    if (refModel === 'Order') {
      matchFilter.type = 'in'
    } else {
      matchFilter.type = 'out'
    }

    const aggResult = await PaymentTransaction.aggregate([
      { $match: matchFilter },
      { $group: { _id: null, totalPaid: { $sum: '$amount' } } }
    ]).session(session || null)

    const totalPaid = aggResult[0]?.totalPaid || 0

    // 2. Get Ref Document and Total Amount
    let Model: any
    if (refModel === 'Order') Model = Order
    if (refModel === 'PurchaseOrder') Model = PurchaseOrder

    const doc = await Model.findById(refId).session(session || null)
    if (!doc) return

    const totalAmount = doc.totalAmount || 0

    // 3. Determine Status
    let newStatus = 'unpaid'
    if (totalPaid >= totalAmount && totalAmount > 0) {
      newStatus = 'paid'
    } else if (totalPaid > 0) {
      newStatus = 'partial'
    }

    // 4. Update if changed
    if (doc.paymentStatus !== newStatus || doc.paidAmount !== totalPaid) {
      doc.paymentStatus = newStatus
      doc.paidAmount = totalPaid
      await doc.save({ session })
    }

    // Return extended info just in case
    return { status: newStatus, totalPaid, totalAmount }
  }
}
