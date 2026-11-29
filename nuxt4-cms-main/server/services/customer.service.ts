import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'
import { Role } from '~~/server/models/Role'
import { userService } from '~~/server/services/user.service'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { SYSTEM_ID } from '~~/shared/utils/constants'
import { historyService } from '~~/server/services/history.service'
import { createError } from 'h3'

export const customerService = {
  /**
   * Get customers with filters and pagination
   */
  async getCustomers(params: {
    limit?: number
    cursor?: string
    keyword?: string
    projection?: any
  }) {
    const { limit = 20, cursor, keyword, projection } = params
    const filter: any = { isDeleted: false }

    if (keyword) {
      const matchedUsers = await User.find({
        type: 'customer',
        $or: [
          { 'profile.fullName': { $regex: keyword, $options: 'i' } },
          { email: { $regex: keyword, $options: 'i' } },
          { username: { $regex: keyword, $options: 'i' } },
          { 'profile.phone': { $regex: keyword, $options: 'i' } }
        ]
      }).select('_id').lean()
      filter.userId = { $in: matchedUsers.map(u => u._id) }
    }

    if (cursor) {
      filter.createdAt = { $lt: Number(cursor) }
    }

    const queryBuilder = Customer.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)

    if (projection) queryBuilder.select(projection)

    const customers = await queryBuilder
      .populate({
        path: 'userId',
        select: 'profile email username'
      })
      .populate('customerSegment', 'title code')
      .lean()

    const nextCursor = customers.length === limit ? (customers[customers.length - 1] as any).createdAt : null

    return { customers, nextCursor }
  },

  /**
   * Get customer by ID (Customer ID or User ID)
   */
  async getCustomerById(id: string) {
    let customer = await Customer.findById(id)
      .populate({
        path: 'userId',
        select: 'profile email username'
      })
      .populate('customerSegment')
      .lean()

    if (!customer) {
      // Fallback: try User ID
      const user = await User.findById(id).lean()
      if (user) {
        customer = await Customer.findOne({ userId: user._id })
          .populate({
            path: 'userId',
            select: 'profile email username'
          })
          .populate('customerSegment')
          .lean()
      }
    }

    return customer
  },

  /**
   * Create Customer
   */
  async createCustomer(data: any, operatorId?: string, ip?: string) {
    // 1. Check email availability
    if (data.email) {
      const emailExists = await User.exists({ email: data.email.toLowerCase().trim() })
      if (emailExists) {
        throw createError({ statusCode: 400, message: 'Email already exists', statusMessage: 'error.exist_email' })
      }
    }

    // 2. Resolve customer role
    let role = await Role.findOne({ code: 'CUSTOMER' })
    if (!role) role = await Role.findOne({ isDefault: true })

    // 3. Prepare User payload
    const email = data.email?.toLowerCase()?.trim()
    const emailPrefix = (email?.split('@')[0] ?? 'cus').toLowerCase().replace(/[^a-z0-9_]/g, '_')
    let username = data.username || emailPrefix

    // Ensure username uniqueness
    const usernameExists = await User.exists({ username })
    if (usernameExists) {
      username = `${username}_${Date.now().toString(36)}`
    }

    const tempPassword = data.password || `Cus@${Date.now().toString(36)}`
    const profile = data.profile || {}

    // Create User record
    const newUser = await User.create({
      email,
      username,
      password: tempPassword,
      type: 'customer',
      isActive: data.isActive ?? true,
      roleId: role?._id || null,
      profile: {
        fullName: profile.fullName || data.fullName || data.name || profile.name,
        phone: profile.phone || data.phone,
        address: profile.address || data.address,
        gender: profile.gender || data.gender,
        birthday: profile.birthday || data.birthday,
        avatar: profile.avatar || data.avatar,
        bio: profile.bio || data.bio,
        city: profile.city || data.city,
        country: profile.country || data.country,
        social: profile.social || data.social,
        bankAccounts: profile.bankAccounts || data.bankAccounts,
        note: profile.note || data.note
      }
    })

    await historyService.logChange({
      model: User,
      docId: newUser._id,
      actor: operatorId || SYSTEM_ID,
      ip: ip || null,
      before: null,
      after: newUser.toObject(),
      action: 'create'
    })

    // 4. Generate customer code and create Customer record
    const code = data.code || await generateCodeCounter('CUS', 'customers', 'YYMM', 5)
    const newCustomer = await Customer.create({
      userId: newUser._id,
      code,
      customerSegment: data.customerSegment || null,
      loyaltyPoints: data.loyaltyPoints ?? 0,
      addresses: data.addresses ?? [],
      note: data.note || '',
      isActive: data.isActive ?? true
    })

    await historyService.logChange({
      model: Customer,
      docId: newCustomer._id,
      actor: operatorId || SYSTEM_ID,
      ip: ip || null,
      before: null,
      after: newCustomer.toObject(),
      action: 'create'
    })

    return { user: newUser, customer: newCustomer }
  },

  /**
   * Update Customer
   */
  async updateCustomer(id: string, data: any, operatorId?: string, ip?: string) {
    // 1. Resolve Customer and User
    let customer = await Customer.findById(id)
    let user = null

    if (customer) {
      user = await User.findById(customer.userId)
    } else {
      user = await User.findById(id)
      if (user) {
        customer = await Customer.findOne({ userId: user._id })
      }
    }

    if (!user) {
      throw createError({ statusCode: 404, message: 'Customer not found' })
    }

    // --- FIX: Prevent "No matching document found" error ---
    // Remove metadata fields that might conflict with versioning or immutable fields
    const cleanData = { ...data }
    delete cleanData._id
    delete cleanData.__v

    // Standardize profile fields: Move root fields to profile if present
    const profileFields = ['fullName', 'phone', 'birthday', 'gender', 'city', 'country', 'avatar', 'address', 'bio']
    const profile: any = cleanData.profile || {}
    profileFields.forEach(field => {
      if (cleanData[field] !== undefined) {
        profile[field] = cleanData[field]
        // delete cleanData[field] // Keep it at root for Zod/Mongoose if needed, but userService expects it in profile
      }
    })

    if (Object.keys(profile).length > 0) {
      cleanData.profile = profile
    }

    if (cleanData.profile) {
      delete cleanData.profile._id
      delete cleanData.profile.__v
    }

    // 2. Update User & Profile via Service
    await userService.updateUser(user._id.toString(), cleanData, operatorId, ip)

    // 3. Update Customer Fields (if linked)
    if (customer) {
      const beforeCustomer = await Customer.findById(customer._id).lean()

      const customerUpdate: any = {}
      if (data.customerSegment !== undefined) customerUpdate.customerSegment = data.customerSegment
      if (data.loyaltyPoints !== undefined) customerUpdate.loyaltyPoints = data.loyaltyPoints
      if (data.addresses !== undefined) customerUpdate.addresses = data.addresses
      if (data.isActive !== undefined) customerUpdate.isActive = data.isActive
      if (data.note !== undefined) customerUpdate.note = data.note

      const updatedCustomer = await Customer.findByIdAndUpdate(customer._id, { $set: customerUpdate }, { returnDocument: 'after' }).lean()

      await historyService.logChange({
        model: Customer,
        docId: customer._id,
        actor: operatorId || SYSTEM_ID,
        ip: ip || null,
        before: beforeCustomer,
        after: updatedCustomer,
        action: 'update'
      })
    }

    // 4. Return refreshed data
    return await this.getCustomerById(customer ? customer._id.toString() : user._id.toString())
  },

  /**
   * Soft Delete/Restore Customers
   */
  async softDeleteCustomers(ids: string[], isDeleted: boolean = true, operatorId?: string, ip?: string) {
    const customers = await Customer.find({
      $or: [
        { _id: { $in: ids as any } },
        { userId: { $in: ids as any } }
      ]
    }).select('_id userId').lean()

    const resolvedCustomerIds = customers.map(c => c._id)
    const resolvedUserIds = customers.map(c => c.userId)

    const finalUserIds = [...new Set(resolvedUserIds.map(id => id.toString()))]
    const finalCustomerIds = [...new Set(resolvedCustomerIds.map(id => id.toString()))]

    if (finalUserIds.length > 0) {
      const beforeUsers = await User.find({ _id: { $in: finalUserIds } }).lean()
      await User.updateMany(
        { _id: { $in: finalUserIds } },
        {
          $set: {
            isDeleted,
            deletedAt: isDeleted ? Date.now() : null,
            isActive: !isDeleted
          }
        }
      )

      for (const bu of beforeUsers) {
        await historyService.logChange({
          model: User,
          docId: bu._id,
          actor: operatorId || SYSTEM_ID,
          ip: ip || null,
          before: bu,
          after: { ...bu, isDeleted },
          action: isDeleted ? 'delete' : 'restore'
        })
      }
    }

    if (finalCustomerIds.length > 0) {
      const beforeCustomers = await Customer.find({ _id: { $in: finalCustomerIds } }).lean()
      await Customer.updateMany(
        { _id: { $in: finalCustomerIds } },
        {
          $set: {
            isDeleted,
            deletedAt: isDeleted ? Date.now() : null,
            isActive: !isDeleted
          }
        }
      )

      for (const bc of beforeCustomers) {
        await historyService.logChange({
          model: Customer,
          docId: bc._id,
          actor: operatorId || SYSTEM_ID,
          ip: ip || null,
          before: bc,
          after: { ...bc, isDeleted },
          action: isDeleted ? 'delete' : 'restore'
        })
      }
    }

    return { usersCount: finalUserIds.length, customersCount: finalCustomerIds.length }
  },

  /**
   * Hard Delete Customers
   */
  async deleteCustomers(ids: string[]) {
    const customersByUser = await Customer.find({ userId: { $in: ids } }).select('_id').lean()
    const customersById = await Customer.find({ _id: { $in: ids } }).select('_id userId').lean()

    const allCustomerIds = [
      ...customersByUser.map(c => c._id),
      ...customersById.map(c => c._id)
    ]

    const allUserIds = [
      ...ids,
      ...customersById.map(c => c.userId?.toString()).filter(Boolean)
    ]

    if (allCustomerIds.length > 0) {
      await Customer.deleteMany({ _id: { $in: allCustomerIds } })
    }

    const result = await User.deleteMany({ _id: { $in: [...new Set(allUserIds)] } })

    return result.deletedCount
  }
}
