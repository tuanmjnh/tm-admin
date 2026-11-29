export const useAuth = () => {
  let toast: any
  try {
    if (getCurrentInstance()) toast = useToast()
  } catch (e) { }
  const router = useRouter()
  const localePath = useLocalePath()

  const { fetchAllowedRoutes } = useSystemRoute()
  const { fetchPublicConfig } = useSystemConfig()
  const { fetchEssentials } = useSystemData()

  // State (Global via useState)
  const user = useState<any | null>('auth_user', () => null)
  const token = useState<string | null>('auth_token', () => null)
  // Cookies
  const cookieOptions = {
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
    secure: process.env.NODE_ENV === 'production', // Required for production
    sameSite: 'lax' as const // Basic CSRF prevention
  }
  const tokenCookie = useCookie('auth_token', cookieOptions)
  // const refreshToken = useCookie('auth_refresh_token', { maxAge: 60 * 60 * 24 * 7, path: '/' })

  // Initialize token from cookie if state is empty (client-side mainly or hydration)
  if (!token.value && tokenCookie.value) {
    token.value = tokenCookie.value
  }

  // Sync token with cookie
  watch(token, (newVal) => {
    tokenCookie.value = newVal || null
  })

  watch(tokenCookie, (newVal) => {
    if (token.value !== newVal) {
      token.value = newVal || null
    }
  })

  // Helpers
  const getDeviceId = () => {
    const deviceId = useCookie('deviceId', { maxAge: 60 * 60 * 24 * 365 * 10 }) // 10 years
    if (!deviceId.value) deviceId.value = crypto.randomUUID()
    return deviceId.value
  }

  const handleSuccessfulAuth = async (data: any) => {
    tokenCookie.value = data.data.accessToken
    token.value = data.data.accessToken

    // Initialize allowed routes and system config to ensure permissions/menus/features work immediately
    try {
      await Promise.all([
        fetchAllowedRoutes(true),
        fetchPublicConfig(),
        fetchEssentials()
      ])
    } catch (e) {
      console.error('[Auth] Failed to pre-fetch system data', e)
    }

    // Now set user value to trigger navigation/rendering
    user.value = data.data.user
    return true
  }

  // Actions
  const login = async (usernameOrEmail: string, password: string): Promise<any> => {
    try {
      const payload = {
        usernameOrEmail,
        password,
        deviceId: getDeviceId()
      }
      const fetchOptions: any = { method: 'POST', body: payload }
      const data: any = await $fetch('/api/auth/login', fetchOptions)

      if (data?.success) {
        if (data.data?.totpRequired) {
          return data.data
        }

        await handleSuccessfulAuth(data)
        return true
      }
      return false
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('error.login_failed'), color: 'error' })
      throw e
    }
  }

  const verifyTotp = async (code: string, pendingTotpToken: string): Promise<boolean> => {
    try {
      const payload = {
        code,
        pendingTotpToken,
        deviceId: getDeviceId(),
        deviceType: 'web'
      }
      const data: any = await $fetch('/api/auth/totp/login', { method: 'POST', body: payload })
      if (data?.success) {
        await handleSuccessfulAuth(data)
        return true
      }
      return false
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('error.invalidTotpCode'), color: 'error' })
      throw e
    }
  }

  const passkeyLogin = async (): Promise<boolean> => {
    try {
      const startRes: any = await $fetch('/api/auth/passkey/login/start', { method: 'POST' })
      const opts = startRes.data

      const publicKey: PublicKeyCredentialRequestOptions = {
        challenge: b64urlToBuf(opts.challenge),
        rpId: opts.rpId,
        timeout: opts.timeout,
        allowCredentials: opts.allowCredentials?.map((c: any) => ({
          id: b64urlToBuf(c.id),
          type: 'public-key' as const,
          transports: c.transports
        })),
        userVerification: opts.userVerification as UserVerificationRequirement | undefined
      }

      const credential = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null
      if (!credential) throw new Error('Passkey authentication cancelled')

      const assertion = credential.response as AuthenticatorAssertionResponse
      const serialized = {
        id: credential.id,
        rawId: bufToB64url(credential.rawId),
        type: 'public-key' as const,
        response: {
          clientDataJSON: bufToB64url(assertion.clientDataJSON),
          authenticatorData: bufToB64url(assertion.authenticatorData),
          signature: bufToB64url(assertion.signature),
          userHandle: assertion.userHandle ? bufToB64url(assertion.userHandle) : undefined
        }
      }

      const finishRes: any = await $fetch('/api/auth/passkey/login/finish', {
        method: 'POST',
        body: {
          credential: serialized,
          deviceId: getDeviceId(),
          deviceType: 'web'
        }
      })

      if (finishRes?.success) {
        await handleSuccessfulAuth(finishRes)
        return true
      }
      return false
    } catch (e: any) {
      if ((e as any)?.name === 'NotAllowedError') {
        const t = useNuxtApp().$i18n.t
        if (toast) toast.add({ title: t('auth.passkeyCancelled'), color: 'neutral' })
        return false
      }
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('error.authenticationFailed'), color: 'error' })
      throw e
    }
  }

  const logout = async () => {
    try {
      // if (refreshToken.value) {
      // Use $fetch directly to avoid circular dependency
      const fetchOptions: any = { method: 'POST', headers: token.value ? { Authorization: `Bearer ${token.value}` } : {} }
      await $fetch('/api/auth/logout', fetchOptions)
      // await $fetch('/api/auth/logout', {
      //   method: 'POST',
      //   // body: { refreshToken: refreshToken.value }, // Managed by cookie now
      //   // Include header just in case
      //   headers: token.value ? { Authorization: `Bearer ${token.value}` } : {}
      // })
      // }
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('error.logout_failed'), color: 'error' })
    }

    token.value = null
    user.value = null

    // Clear the shadow logged-in hint cookie
    const loggedInCookie = useCookie('auth_logged_in')
    loggedInCookie.value = null

    const currentPath = router.currentRoute.value.fullPath

    // Don't redirect to login if we are already there to avoid recursion
    if (!currentPath.includes('/login')) {
      const path = localePath('/login')
      router.push({ path, query: { redirect: currentPath } })
    }
  }

  const refreshPromise = useState<Promise<boolean> | null>('auth_refresh_promise', () => null)

  const refreshAccessToken = async (): Promise<boolean> => {
    // If a refresh is already in progress, wait for it
    if (refreshPromise.value) return refreshPromise.value

    refreshPromise.value = (async () => {
      try {
        const fetchOptions: any = { method: 'POST' }

        if (import.meta.server) {
          // On server, forward the cookies so HttpOnly refresh token is sent
          const headers = useRequestHeaders(['cookie'])
          if (!headers.cookie?.includes('auth_refresh_token')) return false
          fetchOptions.headers = headers
        } else {
          // On client, use the non-HttpOnly shadow cookie as a fast hint
          const loggedInCookie = useCookie('auth_logged_in')
          if (!loggedInCookie.value) return false
        }

        const data: any = await $fetch('/api/auth/refresh' as any, fetchOptions)

        if (data?.success && data.data?.accessToken) {
          tokenCookie.value = data.data.accessToken
          token.value = data.data.accessToken
          return true
        }
        return false
      } catch (e: any) {
        if (import.meta.client) {
          const loggedInCookie = useCookie('auth_logged_in')
          loggedInCookie.value = null
        }
        console.error('[Auth] Refresh Failed:', e.message, e.statusCode)
        return false
      } finally {
        refreshPromise.value = null
      }
    })()

    return refreshPromise.value
  }

  const fetchUser = async (): Promise<void> => {
    if (!token.value) return

    try {
      // Use $fetch directly to avoid circular dependency with $api
      const res: any = await $fetch('/api/auth/me' as any, {
        headers: { Authorization: `Bearer ${token.value}` }
      })
      user.value = res?.data
    } catch (e: any) {
      if (e.statusCode === 401) {
        // Try to refresh token
        const refreshed = await refreshAccessToken()

        if (refreshed && token.value) {
          // Retry fetch user
          try {
            const data: any = await $fetch('/api/auth/me' as any, {
              headers: { Authorization: `Bearer ${token.value}` }
            })
            user.value = data?.data
            return
          } catch (retryError) {
            // If retry fails, fall through to logout
          }
        }

        // Clear local state immediately
        token.value = null
        user.value = null
        tokenCookie.value = null

        try {
          await logout()
        } catch (err) {
          // If logout fails, we still must redirect
          const currentPath = router.currentRoute.value.fullPath
          if (!currentPath.includes('/login')) {
            const path = localePath('/login')
            router.push({ path, query: { redirect: currentPath } })
          }
        }
      } else {
        const t = useNuxtApp().$i18n.t
        if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('users.fetch_error'), color: 'error' })
      }
    }
  }

  /**
   * Unified Profile Update
   * Sends all data to backend which handles separation between User and Customer models.
   */
  const updateProfile = async (payload: any) => {
    try {
      const { imageStorageMode } = useSystemConfig()
      const body = {
        ...payload,
        avatar: formatImage(payload.avatar, imageStorageMode.value),
        bankAccounts: Array.isArray(payload.bankAccounts)
          ? payload.bankAccounts.map((ba: any) => ({
            ...ba,
            qrCode: formatImage(ba.qrCode, imageStorageMode.value)
          }))
          : payload.bankAccounts
      }
      const res: any = await $fetch('/api/auth/profile', {
        method: 'PUT',
        body,
        headers: { Authorization: `Bearer ${token.value}` }
      } as any)

      // Update local user state
      if (user.value && res?.data) {
        Object.assign(user.value, res.data)
      }

      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.success'), description: t('success.update'), color: 'success' })
      return true
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('error.update'), color: 'error' })
      throw e
    }
  }

  // Aliases for backward compatibility or specific semantic usage
  const updateUserProfile = (payload: any) => updateProfile(payload)
  const updateCustomerProfile = (payload: any) => updateProfile(payload)

  const changePassword = async (payload: any) => {
    try {
      await $fetch('/api/auth/profile/password', {
        method: 'PUT',
        body: payload,
        headers: { Authorization: `Bearer ${token.value}` }
      } as any)

      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.success'), description: t('users.password_updated'), color: 'success' })
      return true
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('users.password_error'), color: 'error' })
      throw e
    }
  }

  // Session Management State
  const sessions = useState<any[]>('auth_sessions', () => [])
  const sessionsCursor = useState<string | null>('auth_sessions_cursor', () => null)
  const canLoadMoreSessions = useState<boolean>('auth_sessions_can_load_more', () => true)
  const currentSessionId = useState<string | null>('auth_current_session_id', () => null)
  const sessionsLoading = useState<boolean>('auth_sessions_loading', () => false)

  const fetchSessions = async (reset = false) => {
    if (sessionsLoading.value && !reset) return
    if (!canLoadMoreSessions.value && !reset) return

    if (reset) {
      sessions.value = []
      sessionsCursor.value = null
      canLoadMoreSessions.value = true
    }

    sessionsLoading.value = true
    try {
      const res: any = await $fetch('/api/auth/profile/sessions', {
        headers: { Authorization: `Bearer ${token.value}` },
        query: { cursor: sessionsCursor.value, limit: 10 }
      })

      if (res?.data) {
        const items = res.data.items || []
        currentSessionId.value = res.data.currentSessionId || currentSessionId.value

        if (reset) {
          sessions.value = items
        } else {
          const existingIds = new Set(sessions.value.map(s => s._id))
          const newItems = items.filter((i: any) => !existingIds.has(i._id))
          sessions.value.push(...newItems)
        }

        sessionsCursor.value = res.data.nextCursor || null
        canLoadMoreSessions.value = !!res.data.nextCursor
      }
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('users.fetch_error'), color: 'error' })
    } finally {
      sessionsLoading.value = false
    }
  }

  const revokeSession = async (sessionId: string) => {
    try {
      // @ts-ignore
      await $fetch<any>(`/api/auth/profile/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token.value}` }
      })

      if (sessionId === currentSessionId.value) {
        const t = useNuxtApp().$i18n.t
        if (toast) toast.add({ title: t('users.session_revoked'), color: 'success' })
        await logout()
        return true
      }

      // Update local state
      const session = sessions.value.find(s => s._id === sessionId)
      if (session) {
        session.isActive = false
      }

      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('users.session_revoked'), color: 'success' })
      return true
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('users.revoke_error'), description: t(e.statusMessage), color: 'error' })
      return false
    }
  }

  const deleteSession = async (sessionId: string) => {
    try {
      await $fetch(`/api/auth/profile/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token.value}` }
      })

      if (sessionId === currentSessionId.value) {
        const t = useNuxtApp().$i18n.t
        if (toast) toast.add({ title: t('users.session_deleted'), color: 'success' })
        await logout()
        return true
      }

      // Remove from local state
      sessions.value = sessions.value.filter(s => s._id !== sessionId)

      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('users.session_deleted'), color: 'success' })
      return true
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('common.error'), description: t(e.statusMessage) || t('error.delete'), color: 'error' })
      return false
    }
  }

  const revokeAllSessions = async () => {
    try {
      await $fetch('/api/auth/profile/sessions', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token.value}` }
      })
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('users.all_sessions_revoked'), color: 'success' })
      await logout()
      return true
    } catch (e: any) {
      const t = useNuxtApp().$i18n.t
      if (toast) toast.add({ title: t('users.revoke_error'), description: t(e.statusMessage), color: 'error' })
      return false
    }
  }

  return {
    user,
    token,
    sessions,
    sessionsLoading,
    canLoadMoreSessions,
    currentSessionId,
    login,
    verifyTotp,
    passkeyLogin,
    logout,
    fetchUser,
    updateProfile,
    updateUserProfile,
    updateCustomerProfile,
    changePassword,
    refreshAccessToken,
    fetchSessions,
    revokeSession,
    deleteSession,
    revokeAllSessions
  }
}
