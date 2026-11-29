import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'
import { Order } from '~~/server/models/Order'

export default defineEventHandler(async (event) => {
  try {
    const id = event.context.params?.id
    // Try to find as Customer first (since listing is now Customer-based)
    let customer: any = await Customer.findById(id)
      .populate('customerSegment')
      .lean()
    let user: any = null
    if (customer) {
      user = await User.findById(customer.userId)
        .select('-password -salt -history')
        .lean()
    } else {
      // Fallback: Try to find as User (for backward compatibility)
      user = await User.findById(id)
        .select('-password -salt -history')
        .lean()

      if (user) {
        customer = await Customer.findOne({ userId: user._id })
          .populate('customerSegment')
          .lean()
      }
    }

    if (!customer || !user) throw createError({ statusCode: 404, message: 'Customer not found' })

    // Fetch real-time metrics & recent orders
    const [stats, recentOrders] = await Promise.all([
      Order.aggregate([
        { $match: { customerId: customer._id } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalSpent: { $sum: '$totalAmount' }
          }
        }
      ]),
      Order.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(5).lean()
    ])

    const realMetrics = stats[0] || { totalOrders: 0, totalSpent: 0 }

    // Build response with identity from User and data from Profile/Customer
    const responseData: any = {
      // Identity / Auth (from User)
      _id: customer._id, // Return Customer ID as the primary ID
      userId: user._id,
      email: user.email,
      username: user.username,
      isActive: user.isActive,
      type: user.type,

      // Profile (from User.profile)
      fullName: user.profile?.fullName || '',
      phone: user.profile?.phone || '',
      gender: user.profile?.gender || 'other',
      birthday: user.profile?.birthday,
      avatar: user.profile?.avatar,
      bio: user.profile?.bio || '',
      address: user.profile?.address || '',
      city: user.profile?.city || '',
      country: user.profile?.country || 'Vietnam',
      social: user.profile?.social || [],
      bankAccounts: user.profile?.bankAccounts || [],

      // eCommerce (from Customer)
      code: customer.code || 'N/A',
      customerSegment: customer.customerSegment,
      loyaltyPoints: customer.loyaltyPoints || 0,
      addresses: customer.addresses || [],
      metrics: {
        totalOrders: Math.max(customer.metrics?.totalOrders || 0, realMetrics.totalOrders),
        totalSpent: Math.max(customer.metrics?.totalSpent || 0, realMetrics.totalSpent)
      },
      recentOrders: recentOrders || [],
      note: customer.note || '',
      lastLoginAt: user.lastLogin,
      createdAt: customer.createdAt
    }

    return { success: true, data: responseData }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})
