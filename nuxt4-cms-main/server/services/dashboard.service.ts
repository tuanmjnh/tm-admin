import mongoose from 'mongoose'
import { Content } from '~~/server/models/Content'
import { Item } from '~~/server/models/Item'
import { Customer } from '~~/server/models/Customer'
import { Order } from '~~/server/models/Order'
import { Supplier } from '~~/server/models/Supplier'
import { User } from '~~/server/models/User'
import { Connect } from '~~/server/models/Connect'

export const DashboardService = {
  /**
   * Get common stats and trend data based on period
   */
  async getAdminData(params: { period?: string; startDate?: number; endDate?: number } = {}) {
    let { period = '30d', startDate, endDate } = params
    let daysCount = 30

    if (startDate && endDate) {
      daysCount = Math.ceil((endDate - startDate) / (24 * 60 * 60 * 1000))
    } else {
      daysCount = this._getDaysCount(period)
      startDate = Date.now() - (daysCount * 24 * 60 * 60 * 1000)
    }

    const [
      postCount,
      itemCount,
      customerCount,
      orderCount,
      revenueResult,
      postsTrend,
      ordersTrend,
      customersTrend,
      recentOrders,
      recentPosts,
      connectCount,
      contentPerformanceResult
    ] = await Promise.all([
      Content.countDocuments({ type: 'post', isDeleted: false }),
      Item.countDocuments({ isDeleted: false }),
      Customer.countDocuments({ isDeleted: false }),
      Order.countDocuments({}),
      Order.aggregate([
        { $match: { orderStatus: { $in: ['completed', 'shipped'] }, createdAt: { $gte: startDate } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ]),
      Content.find({ type: 'post', isDeleted: false, createdAt: { $gte: startDate } }).select('createdAt'),
      Order.find({ orderStatus: { $in: ['completed', 'shipped'] }, createdAt: { $gte: startDate } }).select('createdAt totalAmount'),
      Customer.find({ isDeleted: false, createdAt: { $gte: startDate } }).select('createdAt'),
      Order.find({}).sort({ createdAt: -1 }).limit(5).lean(),
      Content.find({ type: 'post', isDeleted: false }).sort({ createdAt: -1 }).limit(5).select('title thumbnail slug type status format createdAt author').lean(),
      Connect.countDocuments({ isActive: true, isConnected: true }),
      Content.aggregate([
        { $match: { type: 'post', isDeleted: false } },
        {
          $group: {
            _id: null,
            views: { $sum: { $ifNull: ['$views', 0] } },
            likes: { $sum: { $ifNull: ['$likes', 0] } },
            shares: { $sum: { $ifNull: ['$shares', 0] } },
            comments: { $sum: { $ifNull: ['$comments', 0] } }
          }
        }
      ])
    ])

    // Fetch User Profiles for Orders and Customers (Recent Customers)
    const [ordersWithUsers, recentCustomersRaw] = await Promise.all([
      this._populateOrdersWithUserProfile(recentOrders),
      Customer.find({ isDeleted: false })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate({
          path: 'userId',
          select: 'profile email username createdAt'
        })
        .lean()
    ])

    const usersOfCustomers = recentCustomersRaw.map((c: any) => {
      const user = c.userId
      if (!user) return null
      return {
        ...user,
        _id: c._id, // Keep customer ID as primary key
        createdAt: c.createdAt || user.createdAt
      }
    }).filter(Boolean)

    const revenue = Number(revenueResult[0]?.total || 0)
    const chartData = this._generateChartData(daysCount, postsTrend, ordersTrend, { startDate, endDate, customersTrend })
    const performance = contentPerformanceResult[0] || { views: 0, likes: 0, shares: 0, comments: 0 }

    return {
      overview: { revenue, orders: orderCount, items: itemCount, posts: postCount, customers: customerCount, connections: connectCount },
      performance,
      chart: chartData,
      recent: {
        orders: ordersWithUsers,
        customers: usersOfCustomers,
        posts: recentPosts
      }
    }
  },

  /**
   * Helper to populate Order with User Profile based on customerId
   */
  async _populateOrdersWithUserProfile(orders: any[]) {
    const customerIds = orders.map(o => o.customerId).filter(Boolean)
    const creatorIds = orders.map(o => o.userId).filter(Boolean)

    // 1. Get User IDs from Customers (since customerId is a virtual on User, we need to go through Customer model)
    let customerUserIds: any[] = []
    let customerMap: Record<string, string> = {} // customerId -> userId

    if (customerIds.length > 0) {
      const customers = await Customer.find({ _id: { $in: customerIds } }).select('userId').lean()
      customerUserIds = customers.map(c => c.userId).filter(Boolean)
      customers.forEach(c => {
        if (c.userId) customerMap[c._id.toString()] = c.userId.toString()
      })
    }

    // 2. Fetch all unique Users involved (both as customers and as creators)
    const allUserIds = [...new Set([...customerUserIds, ...creatorIds])]
    const users = allUserIds.length > 0
      ? await User.find({ _id: { $in: allUserIds } }).select('profile email username').lean()
      : []

    // 3. Map everything back to orders
    return orders.map(o => {
      const cUserId = o.customerId ? customerMap[o.customerId.toString()] : null
      const customerUser = cUserId ? users.find(u => u._id.toString() === cUserId) : null
      const creatorUser = o.userId ? users.find(u => u._id.toString() === o.userId.toString()) : null

      return {
        ...o,
        customerId: customerUser
          ? { _id: o.customerId, userId: customerUser }
          : (typeof o.customerId === 'object' ? o.customerId : { _id: o.customerId }),
        userId: creatorUser || o.userId
      }
    })
  },

  /**
   * Get supplier specific data
   */
  async getSupplierData(supplierId: string, params: { period?: string; startDate?: number; endDate?: number } = {}) {
    let { period = '30d', startDate, endDate } = params
    let daysCount = 30

    if (startDate && endDate) {
      daysCount = Math.ceil((endDate - startDate) / (24 * 60 * 60 * 1000))
    } else {
      daysCount = this._getDaysCount(period)
      startDate = Date.now() - (daysCount * 24 * 60 * 60 * 1000)
    }

    const supplier = await Supplier.findById(supplierId).select('itemsSupplied')
    const supplierItemIds = (supplier?.itemsSupplied || []).map((i: any) => i?._id || i)

    const filters = {
      order: { 'items.supplierId': supplierId },
      item: { _id: { $in: supplierItemIds }, isDeleted: false }
    }

    const [
      itemCount,
      orderCount,
      revenueResult,
      ordersTrend,
      recentOrders
    ] = await Promise.all([
      Item.countDocuments(filters.item),
      Order.countDocuments(filters.order),
      Order.aggregate([
        { $match: { ...filters.order, paymentStatus: 'paid', createdAt: { $gte: startDate }, 'items.supplierId': new mongoose.Types.ObjectId(supplierId) } },
        { $unwind: '$items' },
        { $match: { 'items.supplierId': new mongoose.Types.ObjectId(supplierId) } },
        { $group: { _id: null, total: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } }
      ]),
      Order.find({ ...filters.order, createdAt: { $gte: startDate } }).select('createdAt items'),
      Order.find(filters.order).sort({ createdAt: -1 }).limit(5).lean()
    ])

    const ordersWithUsers = await this._populateOrdersWithUserProfile(recentOrders)

    const revenue = revenueResult[0]?.total || 0
    const chartData = this._generateChartData(daysCount, [], ordersTrend, { startDate, endDate, supplierId })

    return {
      overview: { revenue, orders: orderCount, items: itemCount, posts: 0, customers: 0 },
      chart: chartData,
      recent: { orders: ordersWithUsers, customers: [], posts: [] }
    }
  },

  /**
   * Get customer specific data
   */
  async getCustomerData(customerId: string, params: { period?: string; startDate?: number; endDate?: number } = {}) {
    let { period = '30d', startDate, endDate } = params
    let daysCount = 30

    if (startDate && endDate) {
      daysCount = Math.ceil((endDate - startDate) / (24 * 60 * 60 * 1000))
    } else {
      daysCount = this._getDaysCount(period)
      startDate = Date.now() - (daysCount * 24 * 60 * 60 * 1000)
    }

    const filters = {
      order: { customerId }
    }

    const [
      orderCount,
      revenueResult,
      ordersTrend,
      recentOrders
    ] = await Promise.all([
      Order.countDocuments(filters.order),
      Order.aggregate([
        { $match: { customerId: new mongoose.Types.ObjectId(customerId), paymentStatus: 'paid', createdAt: { $gte: startDate } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ]),
      Order.find({ ...filters.order, createdAt: { $gte: startDate } }).select('createdAt totalAmount'),
      Order.find(filters.order).sort({ createdAt: -1 }).limit(5).lean()
    ])

    const ordersWithUsers = await this._populateOrdersWithUserProfile(recentOrders)

    const revenue = revenueResult[0]?.total || 0
    const chartData = this._generateChartData(daysCount, [], ordersTrend, { startDate, endDate })

    return {
      overview: { revenue, orders: orderCount, items: 0, posts: 0, customers: 0 },
      chart: chartData,
      recent: { orders: ordersWithUsers, customers: [], posts: [] }
    }
  },

  /**
   * Helper to get days count from period string
   */
  _getDaysCount(period: string) {
    switch (period) {
      case '7d': return 7
      case '90d': return 90
      case '1y': return 365
      case '30d':
      default: return 30
    }
  },

  /**
   * Helper to generate chart data for N days
   */
  _generateChartData(daysCount: number, posts: any[], orders: any[], options: { startDate?: number; endDate?: number; supplierId?: string; customersTrend?: any[] } = {}) {
    const { startDate, endDate, supplierId, customersTrend = [] } = options
    const referenceDate = endDate || Date.now()

    const days = Array.from({ length: daysCount }, (_, i) => {
      const d = new Date(referenceDate - (i * 24 * 60 * 60 * 1000))
      return d.toISOString().split('T')[0]
    }).reverse()

    return days.map(day => {
      const dayPosts = posts.filter(p => new Date(p.createdAt).toISOString().split('T')[0] === day).length
      const dayOrders = orders.filter(o => new Date(o.createdAt).toISOString().split('T')[0] === day)
      const dayCustomers = customersTrend.filter(c => new Date(c.createdAt).toISOString().split('T')[0] === day).length

      let dayRevenue = 0
      if (supplierId) {
        dayOrders.forEach(o => {
          o.items?.forEach((item: any) => {
            if (item.supplierId?.toString() === supplierId.toString()) {
              dayRevenue += (item.price || 0) * (item.quantity || 0)
            }
          })
        })
      } else {
        dayRevenue = dayOrders.reduce((acc, curr) => acc + (curr.totalAmount || 0), 0)
      }

      return {
        date: day,
        posts: dayPosts,
        orders: dayOrders.length,
        revenue: dayRevenue,
        newCustomers: dayCustomers
      }
    })
  }
}
