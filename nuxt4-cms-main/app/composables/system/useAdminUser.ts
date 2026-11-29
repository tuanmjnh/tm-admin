import { storeToRefs } from 'pinia'
import { type UserInput, createUserSchema } from '~~/shared/schemas/user'

// ============================================
// Store - Business Logic Layer
// ============================================
export const useAdminUser = () => {
  const store = useUserStore()
  const { users, user, loading, canLoadMore, sessions, canLoadMoreSessions, currentSessionId, cursor, duplicateData } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { imageStorageMode } = useSystemConfig()
  const schema = createUserSchema(t)

  const preparePayload = (data: any) => {
    const mode = imageStorageMode.value
    const payload = {
      ...data,
      profile: data.profile ? {
        ...data.profile,
        avatar: formatImage(data.profile.avatar, mode)
      } : undefined
    }
    return payload
  }
  const { currentRights } = usePermission('/system/users')

  // ============================================
  // DEFAULT DATA
  // ============================================

  const defaultUser: UserInput = {
    email: '',
    username: '',
    password: '',
    type: 'system',
    roleId: undefined,
    profile: {
      fullName: '',
      phone: '',
      gender: 'other',
      birthday: undefined,
      address: '',
      bio: '',
      city: '',
      country: 'Vietnam',
      avatar: undefined
    },
    isActive: true,
    isDeleted: false
  }

  const getInitialFormData = (): UserInput => {
    return JSON.parse(JSON.stringify(defaultUser))
  }

  // ============================================
  // BUSINESS LOGIC - API Calls & Data Processing
  // ============================================

  const fetchUsers = async (params: any = {}, reset = false) => {
    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) {
      store.resetList()
    }

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<Models.User[]>>('/api/v1/admin/system/users/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: cursor.value,
          limit: 20
        }
      })

      if (res.data) {
        if (reset) {
          store.setUsers(res.data)
        } else {
          store.addUsers(res.data)
        }

        if (res.nextCursor) {
          store.setCursor(res.nextCursor)
          store.setCanLoadMore(true)
        } else {
          store.setCanLoadMore(false)
          store.setCursor(null)
        }
      }
    } catch (e: any) {
      // handled toast.add({ title: t('error.fetch_list'), description: t(e.statusMessage) || e.message, color: 'error' })
      throw e
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchUser = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.User>>(`/api/v1/admin/system/users/${id}`)
      const userData = res.data
      store.setUser(userData)
      return userData
    } catch (e: any) {
      // handled toast.add({ title: t('error.fetch_item'), description: t(e.statusMessage) || e.message, color: 'error' })
      throw e
    } finally {
      store.setLoading('item', false)
    }
  }

  const saveUser = async (payload: UserInput) => {
    const isNew = !payload._id

    // Permission check
    if (isNew && !currentRights.value.create) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return
    }
    if (!isNew && !currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return
    }

    // Data transformation & validation
    const processedPayload = preparePayload(payload)

    store.setLoading('action', true)
    try {
      if (isNew) {
        // Create
        const res = await $api<IApiResponse<Models.User>>('/api/v1/admin/system/users', {
          method: 'POST',
          body: processedPayload
        })
        const savedItem = res.data
        if (savedItem) {
          store.addUser(savedItem)
          toast.add({ title: t('success.create'), color: 'success' })
        }
        return savedItem
      } else {
        // Update
        const res = await $api<IApiResponse<Models.User>>(`/api/v1/admin/system/users/${payload._id}`, {
          method: 'PUT',
          body: processedPayload
        })
        const savedItem = res.data
        if (savedItem) {
          store.updateUserInList(payload._id!, savedItem)
          toast.add({ title: t('success.update'), color: 'success' })
        }
        return savedItem
      }
    } catch (e: any) {
      // handled toast.add({ title: t('error.title'), description: t(e.statusMessage || e.message), color: 'error' })
      throw e
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashUser = async (ids: string[], isDeleted: boolean) => {
    // Permission check
    if (!currentRights.value.trash) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api<IApiResponse<any>>('/api/v1/admin/system/users', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removeUsers(ids)
      toast.add({ title: t(isDeleted ? 'success.delete' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t(isDeleted ? 'error.delete' : 'error.restore'), description: e.message, color: 'error' })
      throw e
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteUser = async (ids: string[]) => {
    // Permission check
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    store.setLoading('action', true)
    try {
      await $api<IApiResponse<any>>('/api/v1/admin/system/users', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeUsers(ids)
      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('error.permanent'), description: e.message, color: 'error' })
      throw e
    } finally {
      store.setLoading('action', false)
    }
  }

  // ============================================
  // SESSION MANAGEMENT
  // ============================================

  const fetchSessions = async (userId: string, reset = false) => {
    if (loading.value.sessions && !reset) return
    if (!canLoadMoreSessions.value && !reset) return

    if (reset) {
      store.resetSessions()
    }

    store.setLoading('sessions', true)
    try {
      // Models.UserSession seems fine here as it's separate from User schema usually
      const res = await $api<IApiResponse<{ items: Models.UserSession[], currentSessionId: string }>>(`/api/v1/admin/system/users/${userId}/sessions`, {
        method: 'GET',
        query: {
          cursor: store.sessionsCursor,
          limit: 10
        }
      })

      const items = res.data?.items || []
      if (items.length) {
        if (reset) {
          store.setSessions(items)
          store.setCurrentSessionId(res.data.currentSessionId || null)
        } else {
          store.addSessions(items)
        }
      }

      if (res.nextCursor) {
        store.setSessionsCursor(res.nextCursor)
        store.setCanLoadMoreSessions(true)
      } else {
        store.setCanLoadMoreSessions(false)
        store.setSessionsCursor(null)
      }
    } catch (e: any) {
      // handled toast.add({ title: t('error.fetch_list'), description: e.message, color: 'error' })
      throw e
    } finally {
      store.setLoading('sessions', false)
    }
  }

  const revokeSession = async (userId: string, sessionId: string) => {
    // Permission check
    if (!(currentRights.value as any).revoke_sessions) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    try {
      await $api(`/api/v1/admin/system/users/${userId}/sessions`, {
        method: 'PATCH',
        body: { sessionId }
      })

      // Check if we just revoked our own session
      const { user: authUser, logout } = useAuth()
      if (userId === authUser.value?._id && sessionId === currentSessionId.value) {
        toast.add({ title: t('users.session_revoked'), color: 'success' })
        logout()
        return true
      }

      // Update UI
      const session = sessions.value.find(s => s._id === sessionId)
      if (session) {
        session.isActive = false
        session.revokedAt = Date.now()
      }

      toast.add({ title: t('users.session_revoked'), color: 'success' })
      return true
    } catch (error: any) {
      // handled toast.add({ title: t('error.revoke_session'), description: error.message, color: 'error' })
      throw error
    }
  }

  const revokeAllSessions = async (userId: string) => {
    // Permission check
    if (!(currentRights.value as any).revoke_sessions) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    try {
      await $api(`/api/v1/admin/system/users/${userId}/sessions`, {
        method: 'PATCH'
      })

      const { user: authUser, logout } = useAuth()
      if (userId === authUser.value?._id) {
        toast.add({ title: t('users.all_sessions_revoked'), color: 'success' })
        logout()
        return true
      }

      await fetchSessions(userId, true)
      toast.add({ title: t('users.all_sessions_revoked'), color: 'success' })
      return true
    } catch (error: any) {
      throw error
    }
  }

  const deleteSession = async (userId: string, sessionId: string) => {
    // Permission check
    if (!(currentRights.value as any).revoke_sessions) { // Use same permission for now or add delete_sessions
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    try {
      await $api(`/api/v1/admin/system/users/${userId}/sessions`, {
        method: 'DELETE',
        body: { sessionId }
      })

      // Check if we just deleted our own session
      const { user: authUser, logout } = useAuth()
      if (userId === authUser.value?._id && sessionId === currentSessionId.value) {
        toast.add({ title: t('users.session_deleted'), color: 'success' })
        logout()
        return true
      }

      store.removeSession(sessionId)
      toast.add({ title: t('users.session_deleted'), color: 'success' })
      return true
    } catch (error: any) {
      throw error
    }
  }

  // ============================================
  // VALIDATION
  // ============================================

  const checkExist = async (criteria: { username?: string, email?: string, excludeId?: string }) => {
    try {
      const res = await $api<IApiResponse<{ username: boolean, email: boolean }>>('/api/v1/admin/system/users/check', {
        method: 'POST',
        body: criteria
      })
      return res.data
    } catch (error) {
      console.error(error)
      return { username: false, email: false }
    }
  }

  const validate = async (opts: any): Promise<any[]> => {
    const errors: any[] = []
    const state = opts?.state || opts
    if (state?.username || state?.email) {
      const exists = await checkExist({
        username: state.username,
        email: state.email,
        excludeId: state._id || user.value?._id
      })
      if (exists?.username) {
        errors.push({
          name: 'username',
          message: t('error.exist_username')
        })
      }
      if (exists?.email) {
        errors.push({
          name: 'email',
          message: t('error.exist_email')
        })
      }
    }
    return errors
  }

  // ============================================
  // PASSWORD MANAGEMENT
  // ============================================

  const changePassword = async (id: string, password: string) => {
    // Permission check - reuse edit permission?
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    try {
      await $api(`/api/v1/admin/system/users/${id}/change-password`, {
        method: 'POST',
        body: { password }
      })
      toast.add({
        title: t('success.update'),
        description: t('users.change_password_success'),
        color: 'success',
        ui: { description: 'whitespace-pre-line' }
      })
      return true
    } catch (e: any) {
      // toast.add({ title: t('error.update'), description: e.message, color: 'error' })
      throw e
    }
  }

  const resetPassword = async (id: string, username?: string) => {
    // Permission check
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return null
    }

    try {
      const res = await $api<{ success: boolean, newPassword?: string }>(`/api/v1/admin/system/users/${id}/reset-password`, {
        method: 'POST'
      })
      toast.add({
        title: t('success.update'),
        description: t('users.reset_password_success', [username, res.newPassword]),
        color: 'success',
        ui: { description: 'whitespace-pre-line' }
      })
      return res.newPassword
    } catch (e: any) {
      // toast.add({ title: t('error.update'), description: e.message, color: 'error' })
      throw e
    }
  }

  const toggleActive = async (ids: string | string[], isActive: boolean) => {
    // Permission check
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }

    try {
      await $api(`/api/v1/admin/system/users/status`, {
        method: 'PATCH',
        body: { ids, isActive }
      })

      const idList = Array.isArray(ids) ? ids : [ids]
      idList.forEach(id => store.updateUserInList(id, { isActive }))

      toast.add({ title: t('success.update'), color: 'success' })
      return true
    } catch (e: any) {
      // handled
      throw e
    }
  }

  const fetchStaffProfile = async (userId: string) => {
    try {
      const res = await $api<IApiResponse<any>>(`/api/v1/admin/system/users/${userId}/staff-profile`)
      return res.data
    } catch (e: any) {
      console.error('Failed to fetch staff profile', e)
      return {
        positionCode: 'staff',
        workStatus: 'probation',
        jobDescription: ''
      }
    }
  }

  return {
    // State (from store)
    users,
    user,
    loading,
    canLoadMore,
    sessions,
    canLoadMoreSessions,
    currentSessionId,
    duplicateData,
    schema,
    validate,

    // Business Logic
    fetchUsers,
    fetchUser,
    saveUser,
    toggleTrashUser,
    deleteUser,
    fetchSessions,
    revokeSession,
    revokeAllSessions,
    deleteSession,
    checkExist,
    getInitialFormData,
    changePassword,
    resetPassword,
    toggleActive,
    fetchStaffProfile
  }
}
