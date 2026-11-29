import type { H3Event } from 'h3'

export function setAuthCookies(event: H3Event, refreshToken: string) {
  setCookie(event, 'auth_refresh_token', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 // 7 days
  })
  setCookie(event, 'auth_logged_in', 'true', {
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 // 7 days
  })
}

export function formatAuthUser(user: any) {
  return {
    id: user._id.toString(),
    email: user.email,
    username: user.username,
    name: user.profile?.fullName || user.username,
    profile: user.profile,
    role: user.roleId,
    roles: user.roleId ? [user.roleId] : [],
    avatar: user.profile?.avatar || null,
    type: user.type,
    customerId: (user as any).customerId?._id || (user as any).customerId,
    supplierId: user.supplierId,
    warehouseId: (user as any).warehouseId,
    isRoot: user.isRoot,
    totpEnabled: !!user.totpEnabled
  }
}
