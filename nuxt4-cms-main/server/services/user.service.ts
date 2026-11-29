/**
 * User Service - Core User & Profile Management
 */

import mongoose from 'mongoose'
import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'
import { Role } from '~~/server/models/Role'
import { UserSession } from '~~/server/models/UserSession'
import { authService } from '~~/server/services/auth.service'
import { sessionService } from '~~/server/services/session.service'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { createError } from 'h3'
import { SYSTEM_ID } from '~~/shared/utils/constants'
import { historyService } from '~~/server/services/history.service'

export const userStatusCache = new Map<string, any>()
const CACHE_TTL = 60 * 1000

export const userService = {
  // Proxy auth methods for compatibility
  hasPermission: authService.hasPermission,
  ensureRoot: authService.ensureRoot,

  /**
   * User Search & Fetch
   */
  async getUserForAuth(userId: string) {
    const now = Date.now()
    let cached = userStatusCache.get(userId)
    if (cached && (now - cached.timestamp < CACHE_TTL)) return cached

    const user = await User.findById(userId)
      .select('isActive isRoot roleId supplierId warehouseId type')
      .populate({
        path: 'roleId',
        populate: { path: 'allowedRoutes', select: 'permissions' }
      })
      .lean() as any

    if (!user) return null

    let customerId = null
    if (user.type === 'customer') {
      const customer = await Customer.findOne({ userId }).select('_id').lean()
      if (customer) customerId = customer._id.toString()
    }

    const data = {
      isActive: user.isActive,
      isRoot: user.isRoot,
      role: user.roleId,
      customerId,
      supplierId: user.supplierId,
      warehouseId: user.warehouseId,
      type: user.type,
      timestamp: now
    }
    userStatusCache.set(userId, data)
    return data
  },

  /**
   * Login flows
   */
  async login(usernameOrEmail: string, password: string, deviceType: string, deviceId: string, userAgent?: string, ip?: string) {
    const user = await User.findOne({
      $or: [{ email: usernameOrEmail.toLowerCase() }, { username: usernameOrEmail.toLowerCase() }],
      isActive: true
    }).populate([
      {
        path: 'roleId',
        populate: { path: 'allowedRoutes', select: 'permissions' }
      },
      { path: 'customerId', select: '_id code' }
    ])

    if (!user) throw createError({ statusCode: 401, statusMessage: 'error.no_exist_account', message: 'Invalid credentials' })

    const isMatch = await user.comparePassword(password)
    if (!isMatch) throw createError({ statusCode: 401, statusMessage: 'error.invalid_credentials', message: 'Invalid credentials' })

    // Check if Two-Factor Authentication (TOTP) is enabled
    if (user.totpEnabled) {
      const pendingTotpToken = authService.signTotpChallenge({
        userId: user._id.toString(),
        deviceType,
        deviceId
      })
      return {
        totpRequired: true,
        pendingTotpToken,
        user: {
          id: user._id.toString(),
          email: user.email,
          username: user.username,
          name: user.profile?.fullName || user.username
        }
      } as any
    }

    return await this.issueUserSession(user, deviceType, deviceId, userAgent, ip)
  },

  /**
   * Helper to issue session tokens and record UserSession
   */
  async issueUserSession(user: any, deviceType: 'pc' | 'mobile' | 'tablet' | 'web' | string = 'web', deviceId: string, userAgent?: string, ip?: string) {
    const validDeviceType: 'pc' | 'mobile' | 'tablet' | 'web' =
      (['pc', 'mobile', 'tablet', 'web'].includes(deviceType) ? deviceType : 'web') as 'pc' | 'mobile' | 'tablet' | 'web'
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000

    let session = await UserSession.findOne({ user: user._id.toString(), deviceId })
    const sessionId = session?._id || new mongoose.Types.ObjectId()

    const payload = {
      userId: user._id.toString(),
      email: user.email,
      username: user.username,
      name: user.profile?.fullName || user.username,
      roles: user.roleId ? [(user.roleId as any).code] : [],
      deviceType: validDeviceType,
      sessionId: sessionId.toString()
    }

    const accessToken = authService.generateAccessToken(payload)
    const refreshToken = authService.generateRefreshToken(payload)

    if (!session) {
      session = await UserSession.create({
        _id: sessionId,
        user: user._id,
        deviceId,
        deviceType: validDeviceType,
        userAgent,
        ip,
        refreshToken,
        expiresAt,
        isActive: true
      })
    } else {
      await UserSession.updateOne(
        { _id: session._id },
        { refreshToken, lastActiveAt: Date.now(), ip, isActive: true, expiresAt }
      )
    }

    // Update session cache
    sessionService.updateCache(sessionId.toString(), true)

    return { user, accessToken, refreshToken }
  },

  async refreshToken(token: string, userAgent?: string, ip?: string) {
    const payload = authService.verifyRefreshToken(token)
    if (!payload?.sessionId) throw createError({ statusCode: 401, statusMessage: 'error.invalid_refresh_token', message: 'Invalid refresh token' })

    const session = await UserSession.findOne({ _id: payload.sessionId, isActive: true })
    if (!session || session.refreshToken !== token) throw createError({ statusCode: 401, statusMessage: 'error.refresh_expired', message: 'Session expired' })

    const user = await User.findById(payload.userId).select('isActive roleId profile username')
    if (!user || !user.isActive) throw createError({ statusCode: 401, statusMessage: 'error.account_locked', message: 'User inactive' })

    const newPayload = {
      ...payload,
      roles: user.roleId ? [user.roleId.toString()] : []
    }

    const accessToken = authService.generateAccessToken(newPayload)
    await UserSession.updateOne({ _id: session._id }, { lastActiveAt: Date.now(), lastIp: ip, userAgent })

    // Update session cache
    sessionService.updateCache(session._id.toString(), true)

    return { accessToken }
  },

  async logout(refreshToken: string) {
    return await sessionService.logoutByToken(refreshToken)
  },

  /**
   * User Lifecycle
   */
  async createUser(data: any, operatorId?: string, ip?: string) {
    const userOrData = { ...data }
    delete userOrData.history

    const user = await User.create(userOrData)

    // Log history
    await historyService.logChange({
      model: User,
      docId: user._id,
      actor: operatorId || SYSTEM_ID,
      ip: ip || null,
      before: null,
      after: user.toObject(),
      action: 'create'
    })

    return user
  },

  async updateUser(userId: string, data: any, operatorId?: string, ip?: string) {
    const user = await User.findById(userId)
    if (!user) throw createError({ statusCode: 404, statusMessage: 'error.user_not_found', message: 'User not found' })

    const before = user.toObject()

    const cleanData = { ...data }
    delete cleanData._id
    delete cleanData.__v
    delete cleanData.history
    if (cleanData.profile && typeof cleanData.profile === 'object') {
      delete cleanData.profile._id
      delete cleanData.profile.__v
    }

    // Handle profile merge
    const profile = cleanData.profile && typeof cleanData.profile === 'object' ? { ...(user.profile as any || {}), ...cleanData.profile } : user.profile

    const updateData = { ...cleanData }
    if (cleanData.profile) updateData.profile = profile

    // Skip password update if empty or not provided to avoid accidental clearing
    if (!updateData.password) {
      delete updateData.password
    }

    // Use .set() and .save() to trigger pre-save hooks (PASSWORDS HASHING, etc)
    user.set(updateData)
    await user.save()

    if (!user) throw createError({ statusCode: 404, statusMessage: 'error.user_not_found', message: 'User not found' })

    // If type becomes customer, ensure Customer record exists
    if (cleanData.type === 'customer' && before.type !== 'customer') {
      const existing = await Customer.findOne({ userId })
      if (!existing) {
        const code = await generateCodeCounter('CUS', 'customers', 'YYMM', 5)
        const customer = await Customer.create({
          userId: user._id,
          code
        })
        await historyService.logChange({
          model: Customer,
          docId: customer._id,
          actor: operatorId || SYSTEM_ID,
          ip: ip || null,
          before: null,
          after: customer.toObject(),
          action: 'create'
        })
      }
    }

    // Log history
    await historyService.logChange({
      model: User,
      docId: userId,
      actor: operatorId || SYSTEM_ID,
      ip: ip || null,
      before,
      after: user,
      action: 'update'
    })

    // Invalidate status cache
    userStatusCache.delete(userId)

    return user
  },

  async register(data: any, operatorPermissions?: string[], operatorId?: string, ip?: string) {
    const isAdmin = operatorPermissions && authService.hasPermission('*', 'POST', operatorPermissions)

    // Resolve Role
    let role = await Role.findOne({ code: data.role?.toUpperCase() || 'CUSTOMER' })
    if (!role) role = await Role.findOne({ isDefault: true })
    if (!role) throw createError({ statusCode: 500, statusMessage: 'error.invalid_role', message: 'No roles found' })

    return await this.createUser({
      ...data,
      roleId: role._id,
      type: 'customer'
    }, operatorId, ip)
  },

  async resetPassword(userId: string, newPassword: string, operatorId?: string, ip?: string) {
    const user = await User.findById(userId)
    if (!user) throw createError({ statusCode: 404, statusMessage: 'error.no_exist_account', message: 'User not found' })

    user.password = newPassword
    user.lastChangePassAt = Date.now()
    await user.save()

    await historyService.logChange({
      model: User,
      docId: userId,
      actor: operatorId || SYSTEM_ID,
      ip: ip || null,
      before: null,
      after: null,
      action: 'reset_password'
    })

    return { success: true, password: newPassword }
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string, ip?: string) {
    const user = await User.findById(userId)
    if (!user) throw createError({ statusCode: 404, statusMessage: 'error.no_exist_account', message: 'User not found' })

    const isMatch = await user.comparePassword(currentPassword)
    if (!isMatch) throw createError({ statusCode: 400, statusMessage: 'error.invalid_current_password', message: 'Invalid current password' })

    user.password = newPassword
    user.lastChangePassAt = Date.now()
    await user.save()

    await historyService.logChange({
      model: User,
      docId: userId,
      actor: userId,
      ip: ip || null,
      before: null,
      after: null,
      action: 'change_password'
    })

    return { success: true }
  },

  /**
   * Device & Push management
   */
  async addPushSubscription(userId: string, subscription: any, deviceType?: string) {
    // Remove existing subscription to avoid duplicates
    if (subscription.fcmToken) {
      await User.updateOne({ _id: userId }, { $pull: { pushSubscriptions: { fcmToken: subscription.fcmToken } } })
    } else if (subscription.endpoint) {
      await User.updateOne({ _id: userId }, { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } })
    }

    return await User.updateOne(
      { _id: userId },
      {
        $push: {
          pushSubscriptions: {
            ...subscription,
            deviceType,
            createdAt: Date.now()
          }
        }
      }
    )
  },

  async removePushSubscription(userId: string, identifier: string) {
    // Try removing by either endpoint or fcmToken
    return await User.updateOne(
      { _id: userId },
      {
        $pull: {
          pushSubscriptions: {
            $or: [
              { endpoint: identifier },
              { fcmToken: identifier }
            ]
          }
        }
      }
    )
  }
}
