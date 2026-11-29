import { type RoleInput, createRoleSchema } from '~~/shared/schemas/role'

export const useAdminRole = () => {
  const store = useRoleStore()
  const toast = useToast()
  const { t } = useI18n()
  const schema = createRoleSchema(t)

  // Loading states
  const loading = reactive({
    list: false,
    action: false
  })

  /**
   * Fetch role options (cached)
   * @param force Force refresh
   */
  const fetchOptions = async (force = false) => {
    if (!force && store.options.length > 0) return

    loading.list = true // or use a separate loading state for options if desired, but list is fine or silent
    try {
      const res = await $api<IApiResponse<Models.Role[]>>('/api/v1/admin/system/roles/list', {
        method: 'POST',
        body: {
          limit: 0,
          fields: 'title isDefault types description icon'
        } // Fetch all with limited fields
      })
      if (res.data) {
        store.setOptions(res.data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      loading.list = false
    }
  }

  /**
   * Fetch roles list
   * @param params search parameters
   * @param reset whether to reset the list (for new search or refresh)
   */
  const fetchRoles = async (params: any = {}, reset = false) => {
    // If not creating a new search (reset) and no more data, stop
    if (!reset && !store.canLoadMore) return
    if (loading.list) return

    if (reset) {
      store.resetRoles()
    }

    loading.list = true
    try {
      const res = await $api<IApiResponse<Models.Role[]>>('/api/v1/admin/system/roles/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: store.cursor,
          limit: 20
        }
      })

      if (res.data) {
        store.setRoles(res.data, res.nextCursor)
      }
    } catch (e: any) {
      // Error is handled globally or we can add specific handling here
      console.error(e)
    } finally {
      loading.list = false
    }
  }

  /**
   * Create a new role
   * @param payload Role data
   */
  const createRole = async (payload: RoleInput) => {
    loading.action = true
    try {
      const res = await $api<IApiResponse<Models.Role>>('/api/v1/admin/system/roles', {
        method: 'POST',
        body: payload
      })

      const data = res.data
      if (data) {
        store.addRole(data)
        toast.add({ title: t('success.create'), color: 'success' })
        return true
      }
      return false
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message || t('error.create_failed'), color: 'error' })
      return false
    } finally {
      loading.action = false
    }
  }

  /**
   * Update an existing role
   * @param id Role ID
   * @param payload Update data
   */
  const updateRole = async (id: string, payload: Partial<RoleInput>) => {
    loading.action = true
    try {
      const res = await $api<IApiResponse<Models.Role>>(`/api/v1/admin/system/roles/${id}`, {
        method: 'PUT',
        body: payload
      })

      const data = res.data
      if (data) {
        store.updateRoleInStore(id, data)
        toast.add({ title: t('success.update'), color: 'success' })
        return true
      }
      return false
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message || t('error.update_failed'), color: 'error' })
      return false
    } finally {
      loading.action = false
    }
  }

  /**
   * Toggle isDeleted status (Soft delete / Restore)
   * @param ids List of IDs
   * @param isDeleted true to delete, false to restore
   */
  const toggleTrashRoles = async (ids: string[], isDeleted: boolean) => {
    if (!ids.length) return false

    loading.action = true
    try {
      await $api<IApiResponse<any>>('/api/v1/admin/system/roles', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      // Assuming success if no error thrown
      store.removeRoles(ids)
      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      loading.action = false
    }
  }

  /**
   * Permanently delete roles
   * @param ids List of IDs
   */
  const deleteRolesPermanently = async (ids: string[]) => {
    if (!ids.length) return false

    loading.action = true
    try {
      await $api<IApiResponse<any>>('/api/v1/admin/system/roles', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeRoles(ids)
      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      loading.action = false
    }
  }

  /**
   * Get role by ID (usually for editing)
   * If exists in store, return it. Otherwise fetch.
   */
  const getRoleById = async (id: string): Promise<Models.Role | null> => {
    // Check store first
    const existing = store.roles.find(r => r._id === id)
    if (existing) return existing

    // Fetch from API if not found
    try {
      const res = await $api<IApiResponse<Models.Role>>(`/api/v1/admin/system/roles/${id}`)
      if (res.data) {
        return res.data
      }
    } catch (e) {
      // silent fail or log
    }
    return null
  }

  /**
   * Save sort order
   */
  const saveSortRole = async (items: Models.Role[]) => {
    // Assuming edit right is enough
    // if (!currentRights.value.edit) ... (Rights logic inside this composable is checking store.currentRights? No, it uses usePermission in page mostly, or check line 7, but useAdminRole has useI18n, but not usePermission imported inside? line 7 only.
    // Wait, useAdminRole doesn't import usePermission. I should probably just implement the call and let component handle permission check or add it here if I pass it or import it.
    // Looking at useAdminRole, it doesn't use currentRights. The page passes it or checks it.
    // However, other methods inside useAdminRole don't check permissions?
    // createRole checks nothing.
    // updateRole checks nothing.
    // So I should follow the pattern.

    loading.action = true
    try {
      const updates = items.map((item, index) => ({
        _id: item._id,
        sort: index
      }))

      await $api('/api/v1/admin/system/roles/sort', {
        method: 'PUT',
        body: updates
      })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      loading.action = false
    }
  }

  /**
   * Check if role code or title exists
   */
  const checkExists = async (params: { title?: string, code?: string, excludeId?: string }) => {
    try {
      const res = await $api<{ exists: boolean }>('/api/v1/admin/system/roles/check', {
        method: 'POST',
        body: params
      })
      return res.exists
    } catch (error) {
      return false
    }
  }

  /**
   * Validate role form
   */
  const validate = async (state: any): Promise<any[]> => {
    const errors: any[] = []
    if (state.code) {
      const exists = await checkExists({ code: state.code, excludeId: state._id })
      if (exists) {
        errors.push({
          name: 'code',
          message: t('error.role_code_exists')
        })
      }
    }
    return errors
  }

  return {
    loading,
    store, // Expose store for components to access state directly (Getters/State)
    schema,
    validate,
    fetchRoles,
    fetchOptions,
    createRole,
    updateRole,
    saveSortRole,
    toggleTrashRoles,
    deleteRolesPermanently,
    getRoleById,
    checkExists
  }
}
