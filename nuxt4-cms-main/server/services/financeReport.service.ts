import mongoose from 'mongoose'
import { Order } from '~~/server/models/Order'
import { Inventory } from '~~/server/models/Inventory'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'
import { PurchaseOrder } from '~~/server/models/PurchaseOrder'

export const reportService = {
  /**
   * Get Dashboard Stats (KPIs)
   */
  getDashboardStats: async function (params: { startDate?: number; endDate?: number } = {}) {
    const filter: any = {}
    if (params.startDate !== undefined || params.endDate !== undefined) {
      filter.createdAt = {}
      if (params.startDate !== undefined) filter.createdAt.$gte = params.startDate
      if (params.endDate !== undefined) filter.createdAt.$lte = params.endDate
    }

    const [revenueData, incomeData, expenseData, profitReport, debt] = await Promise.all([
      // Total Sales Revenue (from Orders)
      Order.aggregate([
        { $match: { ...filter, orderStatus: { $in: ['completed', 'shipped'] } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ]),
      // Total Income (money in)
      PaymentTransaction.aggregate([
        { $match: { ...filter, type: 'in', status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      // Total Outcome (money out)
      PaymentTransaction.aggregate([
        { $match: { ...filter, type: 'out', status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      this.getProfitReport(params),
      this.getDebtOverview(params)
    ])

    const revenue = revenueData[0]?.total || 0
    const income = incomeData[0]?.total || 0
    const outcome = expenseData[0]?.total || 0
    const netCashFlow = income - outcome

    return {
      revenue,
      expense: outcome,
      profit: profitReport.summary.grossProfit,
      orderCount: profitReport.summary.orderCount,
      netCashFlow,
      income,
      outcome,
      receivables: debt.receivables.totalAmount,
      receivablesCount: debt.receivables.count,
      payables: debt.payables.totalAmount,
      payablesCount: debt.payables.count,
      changes: {
        revenue: 0,
        expense: 0,
        profit: 0,
        netCashFlow: 0
      }
    }
  },

  /**
   * Helper: Get Total Revenue (Simple Sum)
   */
  async getRevenueStat() {
    const result = await Order.aggregate([
      { $match: { orderStatus: 'completed' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } }
    ])
    return result[0] || { total: 0 }
  },

  /**
   * Helper: Get Profit Stat
   */
  async getProfitStat() {
    const report = await this.getProfitReport({})
    return report?.summary || { grossProfit: 0 }
  },

  /**
   * Get Profit Report (Gross Revenue, COGS, Profit)
   */
  async getProfitReport(params: {
    startDate?: number,
    endDate?: number,
    warehouseId?: string,
    supplierId?: string
  }) {
    const filter: any = { orderStatus: 'completed' }

    if (params.startDate !== undefined || params.endDate !== undefined) {
      filter.createdAt = {}
      if (params.startDate !== undefined) filter.createdAt.$gte = params.startDate
      if (params.endDate !== undefined) filter.createdAt.$lte = params.endDate
    }

    const profitData = await Order.aggregate([
      { $match: filter },
      { $unwind: '$items' },
      ...(params.supplierId ? [{ $match: { 'items.supplierId': new mongoose.Types.ObjectId(params.supplierId) } }] : []),
      {
        $lookup: {
          from: 'items',
          localField: 'items.itemId',
          foreignField: '_id',
          as: 'itemInfo'
        }
      },
      { $unwind: { path: '$itemInfo', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          revenue: { $multiply: ['$items.price', '$items.quantity'] },
          cogs: {
            $multiply: [
              { $ifNull: ['$itemInfo.lastImportPrice', 0] },
              '$items.quantity'
            ]
          },
          date: { $toDate: '$createdAt' }
        }
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$revenue' },
          totalCOGS: { $sum: '$cogs' },
          orderCount: { $addToSet: '$_id' }
        }
      },
      {
        $project: {
          _id: 0,
          totalRevenue: 1,
          totalCOGS: 1,
          grossProfit: { $subtract: ['$totalRevenue', '$totalCOGS'] },
          orderCount: { $size: '$orderCount' }
        }
      }
    ])

    return {
      summary: profitData[0] || { totalRevenue: 0, totalCOGS: 0, grossProfit: 0, orderCount: 0 }
    }
  },

  /**
   * Get Revenue Chart
   */
  async getRevenueChart(params: { startDate?: number; endDate?: number }) {
    const filter: any = { status: 'completed' }
    if (params.startDate !== undefined || params.endDate !== undefined) {
      filter.createdAt = {}
      if (params.startDate !== undefined) filter.createdAt.$gte = params.startDate
      if (params.endDate !== undefined) filter.createdAt.$lte = params.endDate
    }

    const [txData, orderData] = await Promise.all([
      PaymentTransaction.aggregate([
        { $match: filter },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$createdAt' } } },
            income: {
              $sum: { $cond: [{ $eq: ['$type', 'in'] }, '$amount', 0] }
            },
            outcome: {
              $sum: { $cond: [{ $eq: ['$type', 'out'] }, '$amount', 0] }
            }
          }
        }
      ]),
      Order.aggregate([
        {
          $match: {
            ...filter,
            orderStatus: { $in: ['completed', 'shipped'] }
          }
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$createdAt' } } },
            revenue: { $sum: '$totalAmount' },
            count: { $sum: 1 }
          }
        }
      ])
    ])

    // Merge results
    const map = new Map()
    txData.forEach(d => map.set(d._id, { ...d, revenue: 0, count: 0 }))
    orderData.forEach(d => {
      const existing = map.get(d._id) || { _id: d._id, income: 0, outcome: 0 }
      map.set(d._id, { ...existing, revenue: d.revenue, count: d.count })
    })

    return Array.from(map.values()).sort((a, b) => a._id.localeCompare(b._id))
  },

  /**
   * Get Inventory Value Report
   */
  async getInventoryValue(warehouseId?: string) {
    const filter: any = {}
    if (warehouseId) filter.warehouseId = new mongoose.Types.ObjectId(warehouseId)

    const data = await Inventory.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: 'items',
          localField: 'itemId',
          foreignField: '_id',
          as: 'item'
        }
      },
      { $unwind: '$item' },
      {
        $project: {
          warehouseId: 1,
          quantityOnHand: 1,
          value: { $multiply: ['$quantityOnHand', { $ifNull: ['$item.lastImportPrice', 0] }] }
        }
      },
      {
        $group: {
          _id: '$warehouseId',
          totalItems: { $sum: '$quantityOnHand' },
          totalValue: { $sum: '$value' }
        }
      },
      {
        $lookup: {
          from: 'warehouses',
          localField: '_id',
          foreignField: '_id',
          as: 'warehouse'
        }
      },
      { $unwind: { path: '$warehouse', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          warehouseName: { $ifNull: ['$warehouse.name', 'Global'] },
          totalItems: 1,
          totalValue: 1
        }
      }
    ])

    const globalSummary = data.reduce((acc: any, curr: any) => ({
      totalItems: acc.totalItems + curr.totalItems,
      totalValue: acc.totalValue + curr.totalValue
    }), { totalItems: 0, totalValue: 0 })

    return {
      breakdown: data,
      summary: globalSummary
    }
  },

  /**
   * Get Profit by Category breakdown
   */
  async getCategoryPerformance(params: { startDate?: number, endDate?: number }) {
    const filter: any = { orderStatus: 'completed' }
    if (params.startDate !== undefined || params.endDate !== undefined) {
      filter.createdAt = {}
      if (params.startDate !== undefined) filter.createdAt.$gte = params.startDate
      if (params.endDate !== undefined) filter.createdAt.$lte = params.endDate
    }

    return await Order.aggregate([
      { $match: filter },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'items',
          localField: 'items.itemId',
          foreignField: '_id',
          as: 'item'
        }
      },
      { $unwind: '$item' },
      { $unwind: { path: '$item.categories', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'item_categories',
          localField: 'item.categories',
          foreignField: '_id',
          as: 'categoryInfo'
        }
      },
      { $unwind: { path: '$categoryInfo', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ['$categoryInfo._id', 'uncategorized'] },
          name: { $first: { $ifNull: ['$categoryInfo.title.vi', { $ifNull: ['$categoryInfo.title.en', 'Uncategorized'] }] } },
          revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          cogs: {
            $sum: {
              $multiply: [
                { $ifNull: ['$item.lastImportPrice', 0] },
                '$items.quantity'
              ]
            }
          },
          orderCount: { $addToSet: '$_id' }
        }
      },
      {
        $project: {
          name: 1,
          revenue: 1,
          cogs: 1,
          profit: { $subtract: ['$revenue', '$cogs'] },
          orderCount: { $size: '$orderCount' }
        }
      },
      { $sort: { revenue: -1 } }
    ])
  },

  /**
   * Get Debt Overview (Receivables vs Payables)
   */
  async getDebtOverview(params: { startDate?: number; endDate?: number } = {}) {
    const isCustomer = true
    const isSupplier = false

    const dateFilter: any = {}
    if (params.startDate !== undefined || params.endDate !== undefined) {
      dateFilter.createdAt = {}
      if (params.startDate !== undefined) dateFilter.createdAt.$gte = params.startDate
      if (params.endDate !== undefined) dateFilter.createdAt.$lte = params.endDate
    }

    // Common logic for calculation
    const calculateDebt = async (partnerType: 'Customer' | 'Supplier') => {
      const isCust = partnerType === 'Customer'
      const Model = isCust ? Order : PurchaseOrder
      const partnerIdField = isCust ? '$customerId' : '$supplierId'

      const result = await Model.aggregate([
        {
          $match: {
            ...(isCust
              ? { orderStatus: { $in: ['completed', 'shipped', 'partial', 'processing'] } }
              : { status: { $in: ['completed', 'receiving', 'pending', 'ordered'] } }),
            ...dateFilter
          }
        },
        {
          $group: {
            _id: partnerIdField,
            totalBought: {
              $sum: isCust
                ? '$totalAmount'
                : { $ifNull: ['$totalAmount', '$orderedTotalAmount'] }
            }
          }
        },
        {
          $lookup: {
            from: 'payment_transactions',
            let: { partnerId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: [{ $toString: '$partnerId' }, { $toString: '$$partnerId' }] },
                      { $eq: ['$partnerType', partnerType] },
                      { $eq: ['$status', 'completed'] }
                    ]
                  }
                }
              },
              {
                $group: {
                  _id: null,
                  totalPaid: {
                    $sum: {
                      $cond: [
                        { $eq: ['$type', isCust ? 'in' : 'out'] },
                        '$amount',
                        { $multiply: ['$amount', -1] }
                      ]
                    }
                  }
                }
              }
            ],
            as: 'payments'
          }
        },
        { $unwind: { path: '$payments', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            debt: { $subtract: ['$totalBought', { $ifNull: ['$payments.totalPaid', 0] }] }
          }
        },
        { $match: { debt: { $gt: 0 } } },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$debt' },
            count: { $sum: 1 }
          }
        }
      ])

      return result[0] || { totalAmount: 0, count: 0 }
    }

    const [receivables, payables] = await Promise.all([
      calculateDebt('Customer'),
      calculateDebt('Supplier')
    ])

    return { receivables, payables }
  },

  /**
   * Get Top Debtors (Customers with highest unpaid balances)
   */
  async getTopDebtors(params: { limit?: number; cursor?: number; startDate?: number; endDate?: number } = {}) {
    const limit = params.limit || 10
    const pipeline: any[] = [
      {
        $match: {
          paymentStatus: { $in: ['unpaid', 'partial'] },
          orderStatus: { $ne: 'cancelled' },
          ...(params.startDate !== undefined || params.endDate !== undefined ? {
            createdAt: {
              ...(params.startDate !== undefined ? { $gte: params.startDate } : {}),
              ...(params.endDate !== undefined ? { $lte: params.endDate } : {})
            }
          } : {})
        }
      },
      {
        $group: {
          _id: '$customerId',
          unpaidAmount: { $sum: '$totalAmount' },
          lastOrderAt: { $max: '$createdAt' },
          orderCount: { $sum: 1 }
        }
      },
      { $match: { unpaidAmount: { $gt: 0 } } }
    ]

    if (params.cursor) {
      pipeline.push({ $match: { unpaidAmount: { $lt: Number(params.cursor) } } })
    }

    pipeline.push(
      { $sort: { unpaidAmount: -1 } },
      { $limit: limit },
      {
        $lookup: {
          from: 'customers',
          localField: '_id',
          foreignField: '_id',
          as: 'customer'
        }
      },
      { $unwind: '$customer' },
      {
        $lookup: {
          from: 'users',
          localField: 'customer.userId',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          name: { $ifNull: ['$customer.fullName', '$user.profile.fullName', 'Unknown'] },
          avatar: { $ifNull: ['$customer.avatar', '$user.profile.avatar.url'] },
          unpaidAmount: 1,
          lastOrderAt: 1,
          orderCount: 1,
          debtAge: {
            $floor: {
              $divide: [
                { $subtract: [Date.now(), '$lastOrderAt'] },
                1000 * 60 * 60 * 24
              ]
            }
          }
        }
      }
    )

    const result = await Order.aggregate(pipeline)
    const nextCursor = result.length === limit ? result[result.length - 1].unpaidAmount : null

    return {
      data: result,
      nextCursor
    }
  },

  /**
   * Get Top Selling Products
   */
  async getTopProducts(params: { startDate?: number; endDate?: number; limit?: number; cursor?: number } = {}) {
    const filter: any = { orderStatus: 'completed' }
    if (params.startDate !== undefined || params.endDate !== undefined) {
      filter.createdAt = {}
      if (params.startDate !== undefined) filter.createdAt.$gte = params.startDate
      if (params.endDate !== undefined) filter.createdAt.$lte = params.endDate
    }

    const limit = params.limit || 10
    const pipeline: any[] = [
      { $match: filter },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.itemId',
          name: { $first: '$items.itemName' },
          sku: { $first: '$items.sku' },
          thumbnail: { $first: '$items.thumbnail' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          quantity: { $sum: '$items.quantity' },
          orderCount: { $addToSet: '$_id' }
        }
      }
    ]

    if (params.cursor) {
      pipeline.push({ $match: { revenue: { $lt: Number(params.cursor) } } })
    }

    pipeline.push(
      {
        $project: {
          name: 1,
          sku: 1,
          thumbnail: 1,
          revenue: 1,
          quantity: 1,
          orderCount: { $size: '$orderCount' }
        }
      },
      { $sort: { revenue: -1 } },
      { $limit: limit }
    )

    const result = await Order.aggregate(pipeline)
    const nextCursor = result.length === limit ? result[result.length - 1].revenue : null

    return {
      data: result,
      nextCursor
    }
  },

  /**
   * Get Standard Profit and Loss Statement
   */
  async getPnLStatement(startDate?: number, endDate?: number) {
    const filter: any = {}
    if (startDate !== undefined || endDate !== undefined) {
      filter.createdAt = {}
      if (startDate !== undefined) filter.createdAt.$gte = startDate
      if (endDate !== undefined) filter.createdAt.$lte = endDate
    }

    const [profitReport, opexData] = await Promise.all([
      // 2. Revenue & COGS: From Orders
      this.getProfitReport({ startDate, endDate }),
      // 3. Operating Expenses (OpEx): Non-purchase/debt payments
      PaymentTransaction.aggregate([
        {
          $match: {
            ...filter,
            type: 'out',
            status: 'completed',
            category: { $nin: ['purchase', 'debt_payment'] }
          }
        },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ])
    ])

    const totalRevenue = profitReport.summary.totalRevenue || 0
    const totalCOGS = profitReport.summary.totalCOGS || 0
    const grossProfit = totalRevenue - totalCOGS
    const operatingExpenses = opexData[0]?.total || 0
    const netProfit = grossProfit - operatingExpenses

    return {
      revenue: totalRevenue,
      cogs: totalCOGS,
      grossProfit,
      operatingExpenses,
      netProfit,
      margin: totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0
    }
  },

  /**
   * Get Detailed Debt Report by Partner
   */
  async getDebtDetails(params: {
    partnerType: 'Customer' | 'Supplier'
    cursor?: string | number
    limit?: number
    keyword?: string
    startDate?: number
    endDate?: number
  }) {
    const isCustomer = params.partnerType === 'Customer'
    const limit = params.limit || 20
    const pid = params.cursor ? (typeof params.cursor === 'string' && mongoose.Types.ObjectId.isValid(params.cursor) ? new mongoose.Types.ObjectId(params.cursor) : params.cursor) : null

    const PartnerModel = isCustomer ? Order : PurchaseOrder
    const partnerIdField = isCustomer ? '$customerId' : '$supplierId'
    const foreignCollection = isCustomer ? 'customers' : 'suppliers'

    // 1. Calculate Total Bought/Ordered per Partner
    const pipeline: any[] = [
      {
        $match: {
          ...(isCustomer
            ? { orderStatus: { $in: ['completed', 'shipped', 'partial', 'processing'] } }
            : { status: { $in: ['completed', 'receiving', 'pending', 'ordered'] } }),
          ...(params.startDate !== undefined || params.endDate !== undefined ? {
            createdAt: {
              ...(params.startDate !== undefined ? { $gte: params.startDate } : {}),
              ...(params.endDate !== undefined ? { $lte: params.endDate } : {})
            }
          } : {})
        }
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: partnerIdField,
          totalBought: {
            $sum: isCustomer
              ? '$totalAmount'
              : { $ifNull: ['$totalAmount', '$orderedTotalAmount'] }
          },
          lastActivity: { $max: '$createdAt' },
          lastOrderId: { $first: '$_id' },
          lastOrderCode: { $first: '$code' }
        }
      },
      // 2. Lookup Paid Amount from Transactions
      {
        $lookup: {
          from: 'payment_transactions',
          let: { partnerId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: [{ $toString: '$partnerId' }, { $toString: '$$partnerId' }] },
                    { $eq: ['$partnerType', params.partnerType] },
                    { $eq: ['$status', 'completed'] }
                  ]
                }
              }
            },
            {
              $group: {
                _id: null,
                totalPaid: {
                  $sum: {
                    $cond: [
                      { $eq: ['$type', isCustomer ? 'in' : 'out'] },
                      '$amount',
                      { $multiply: ['$amount', -1] }
                    ]
                  }
                }
              }
            }
          ],
          as: 'payments'
        }
      },
      { $unwind: { path: '$payments', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          totalBought: 1,
          totalPaid: { $ifNull: ['$payments.totalPaid', 0] },
          debt: { $subtract: ['$totalBought', { $ifNull: ['$payments.totalPaid', 0] }] },
          lastActivity: 1,
          lastOrderId: 1,
          lastOrderCode: 1
        }
      },
      // 3. Keep those with non-zero debt or if searching
      {
        $match: params.keyword
          ? {} // Show all matches if searching
          : { debt: { $ne: 0 } }
      },
      // 4. Lookup Partner Info
      {
        $lookup: {
          from: foreignCollection,
          localField: '_id',
          foreignField: '_id',
          as: 'partner'
        }
      },
      { $unwind: '$partner' }
    ]

    // 5. Apply Keyword Filter
    if (params.keyword) {
      pipeline.push({
        $match: {
          $or: [
            { 'partner.fullName': { $regex: params.keyword, $options: 'i' } },
            { 'partner.name': { $regex: params.keyword, $options: 'i' } },
            { 'partner.phone': { $regex: params.keyword, $options: 'i' } }
          ]
        }
      })
    }

    // Lookup user info
    pipeline.push(
      {
        $lookup: {
          from: 'users',
          localField: isCustomer ? 'partner.userId' : '_id',
          foreignField: isCustomer ? '_id' : 'supplierId',
          as: 'user'
        }
      },
      { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } }
    )

    if (params.cursor) {
      pipeline.push({ $match: { debt: { $lt: Number(params.cursor) } } })
    }

    pipeline.push(
      { $sort: { debt: -1 } },
      { $limit: limit },
      {
        $project: {
          partnerId: '$_id',
          partnerName: isCustomer
            ? { $ifNull: ['$partner.fullName', '$user.profile.fullName', 'Unknown'] }
            : { $ifNull: ['$partner.title', '$user.profile.fullName', 'Unknown'] },
          partnerPhone: { $ifNull: ['$partner.phone', '$user.profile.phone'] },
          partnerAvatar: { $ifNull: ['$partner.avatar.url', '$user.profile.avatar.url'] },
          totalBought: 1,
          totalPaid: 1,
          debt: 1,
          lastActivity: 1,
          lastOrderId: 1,
          lastOrderCode: 1
        }
      }
    )

    const [result, totalCount] = await Promise.all([
      PartnerModel.aggregate(pipeline),
      PartnerModel.aggregate([
        ...pipeline.filter(p => !p.$limit && !p.$sort && !p.$project),
        { $count: 'total' }
      ])
    ])

    const nextCursor = result.length === limit ? result[result.length - 1].debt : null

    return {
      data: result,
      total: totalCount[0]?.total || 0,
      nextCursor,
      limit
    }
  },

  /**
   * Get Partner Ledger (Transactions + Orders with cumulative balance)
   */
  async getPartnerTransactions(params: {
    partnerId: string
    partnerType: 'Customer' | 'Supplier'
    cursor?: number
    limit?: number
  }) {
    const { partnerId, partnerType, limit = 20, cursor } = params
    const isCustomer = partnerType === 'Customer'
    const pid = new mongoose.Types.ObjectId(partnerId)

    // 1. Define filters
    const transactionFilter: any = {
      $or: [
        { partnerId: pid },
        { partnerId: pid.toString() }
      ],
      partnerType: partnerType,
      status: 'completed'
    }
    const orderFilter: any = isCustomer
      ? { customerId: { $in: [pid, pid.toString()] }, orderStatus: { $in: ['completed', 'shipped', 'partial', 'processing'] } }
      : { supplierId: { $in: [pid, pid.toString()] }, status: { $in: ['completed', 'receiving', 'pending', 'ordered'] } }

    if (cursor) {
      transactionFilter.createdAt = { $lt: cursor }
      orderFilter.createdAt = { $lt: cursor }
    }

    // 2. Fetch data (Limited set for current page)
    const [transactions, orders] = await Promise.all([
      PaymentTransaction.find(transactionFilter).sort({ createdAt: -1 }).limit(limit).lean(),
      (isCustomer ? Order : PurchaseOrder).find(orderFilter).sort({ createdAt: -1 }).limit(limit).lean()
    ])

    // 3. Merge and Sort
    const combined: any[] = [
      ...transactions.map(t => ({
        ...t,
        recordType: 'transaction',
        // For customer: 'in' reduces debt, 'out' increases it.
        // For supplier: 'out' reduces debt, 'in' increases it (refund from supplier).
        change: isCustomer
          ? (t.type === 'in' ? -t.amount : t.amount)
          : (t.type === 'out' ? -t.amount : t.amount)
      })),
      ...orders.map(o => ({
        ...o,
        recordType: 'order',
        change: o.totalAmount || (o as any).orderedTotalAmount || 0 // Use fallback for POs
      }))
    ]

    combined.sort((a, b) => b.createdAt - a.createdAt)
    const pageItems = combined.slice(0, limit)

    // 4. Calculate Cumulative Balance
    // To do this correctly with pagination, we need the "total balance at this point"
    // Balance(t) = Sum(changes where time <= t)

    // Efficiently get balance BEFORE the first item in this page (newest item's cumulative balance)
    const referenceTime = pageItems.length > 0 ? pageItems[0].createdAt : Date.now()

    const [txSum, orderSum] = await Promise.all([
      PaymentTransaction.aggregate([
        {
          $match: {
            $or: [
              { partnerId: pid },
              { partnerId: pid.toString() }
            ],
            partnerType,
            status: 'completed',
            createdAt: { $lte: referenceTime }
          }
        },
        {
          $group: {
            _id: null,
            in: { $sum: { $cond: [{ $eq: ['$type', 'in'] }, '$amount', 0] } },
            out: { $sum: { $cond: [{ $eq: ['$type', 'out'] }, '$amount', 0] } }
          }
        }
      ]),
      (isCustomer ? Order : PurchaseOrder).aggregate([
        {
          $match: {
            ...(isCustomer ? {
              $or: [
                { customerId: pid },
                { customerId: pid.toString() }
              ]
            } : {
              $or: [
                { supplierId: pid },
                { supplierId: pid.toString() }
              ]
            }),
            ...(isCustomer ? { orderStatus: { $in: ['completed', 'shipped', 'partial', 'processing'] } } : { status: { $in: ['completed', 'receiving', 'pending', 'ordered'] } }),
            createdAt: { $lte: referenceTime }
          }
        },
        {
          $group: {
            _id: null,
            total: {
              $sum: isCustomer
                ? '$totalAmount'
                : { $ifNull: ['$totalAmount', '$orderedTotalAmount'] }
            }
          }
        }
      ])
    ])

    const totalOrders = orderSum[0]?.total || 0
    const totalIn = txSum[0]?.in || 0
    const totalOut = txSum[0]?.out || 0

    // Current balance at referenceTime (first item in the list)
    let currentBalance = isCustomer
      ? (totalOrders - totalIn + totalOut)
      : (totalOrders - totalOut + totalIn)

    // Assign cumulative balance working backwards (since list is newest first)
    for (const item of pageItems) {
      item.balance = currentBalance
      currentBalance -= item.change
    }

    return {
      data: pageItems,
      nextCursor: pageItems.length === limit ? pageItems[pageItems.length - 1].createdAt : null
    }
  }
}
