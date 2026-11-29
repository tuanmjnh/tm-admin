import { type BroadcastNotificationInput, broadcastNotificationSchema } from '~~/shared/schemas/notification'

export const useAdminNotification = () => {
  const toast = useToast()
  const { t } = useI18n()
  const loading = reactive({
    list: false,
    action: false,
    details: false
  })
  const schema = broadcastNotificationSchema(t)

  const notifications = useState<any[]>('admin-notifications', () => [])
  const pagination = useState('admin-notifications-pagination', () => ({
    cursor: null as string | number | null,
    nextCursor: null as string | number | null,
    limit: 20,
    total: 0
  }))

  const detailItems = useState<any[]>('admin-notification-details', () => [])
  const detailPagination = useState('admin-notification-details-pagination', () => ({
    nextCursor: null as string | number | null,
    limit: 20
  }))

  // getInitialFormData
  const getInitialFormData = (): BroadcastNotificationInput => ({
    title: '',
    message: '',
    type: 'system',
    priority: 'normal',
    actionUrl: '',
    recipientType: 'all',
    roles: [],
    userIds: '',
    excludeUserIds: '',
    data: {},
    correlationId: undefined,
    expiresAt: undefined
  })

  // canLoadMore based on nextCursor
  const canLoadMore = computed(() => !!pagination.value.nextCursor)
  const canLoadMoreDetails = computed(() => !!detailPagination.value.nextCursor)

  const fetchNotifications = async (params: any = {}, reset = false) => {
    if (loading.list && !reset) return
    if (!reset && !canLoadMore.value) return

    loading.list = true
    try {
      const query: any = {
        limit: pagination.value.limit,
        ...params
      }

      if (!reset && pagination.value.nextCursor) {
        query.cursor = pagination.value.nextCursor
      }

      const res = await $api<IApiResponse<any>>('/api/v1/admin/notifications', {
        method: 'GET',
        query
      })

      if (res.success) {
        const newItems = res.data || []

        if (reset) {
          notifications.value = newItems
        } else {
          notifications.value = [...notifications.value, ...newItems]
        }

        // Update pagination from response
        if (res.pagination) {
          pagination.value = {
            cursor: query.cursor || null,
            nextCursor: res.pagination.nextCursor || null,
            limit: res.pagination.limit,
            total: res.pagination.total || 0
          }
        }
      }
    } catch (error: any) {
      toast.add({
        title: 'Error',
        description: error.data?.message || error.message || 'Failed to fetch notifications',
        color: 'error'
      })
    } finally {
      loading.list = false
    }
  }

  const broadcastNotification = async (input: BroadcastNotificationInput) => {
    loading.action = true
    try {
      const payload: any = {
        title: input.title,
        message: input.message,
        type: input.type,
        priority: input.priority,
        actionUrl: input.actionUrl,
        recipientType: input.recipientType,
        correlationId: input.correlationId || `admin_broadcast_${Date.now()}`,
        data: input.data || {},
        expiresAt: input.expiresAt || null
      }

      if (input.recipientType === 'role' && input.roles?.length) {
        payload.roles = input.roles
      } else if (input.recipientType === 'users' && input.userIds) {
        // Convert comma string to array
        payload.userIds = input.userIds.split(',').map((id: string) => id.trim()).filter((id: string) => id)
      }

      if (input.excludeUserIds) {
        payload.excludeUserIds = input.excludeUserIds.split(',').map((id: string) => id.trim()).filter((id: string) => id)
      }

      await $api<IApiResponse<any>>('/api/v1/admin/notifications', {
        method: 'POST',
        body: payload
      })

      // Add to local list (optimistic or partial update) to avoid full refresh
      // Since it's a broadcast to potentially many, we represent it as a single entry in this admin view logic
      // mirroring the backend structure where we might be grouping by correlationId or similar if we were sorting that way.
      // However, the admin view lists *notifications* which are individual user-notifications usually.
      // If the admin view IS showing Sent Broadcasts, then we add it.
      // Checking the fetchNotifications, it fetches from /api/v1/admin/notifications.
      // Let's assume we want to show it immediately.

      const newNotification = {
        _id: `temp_${Date.now()}`, // Temporary ID until refresh
        ...payload,
        createdAt: new Date().toISOString(),
        recipientCount: payload.recipientType === 'all' ? 'All' : (payload.userIds?.length || payload.roles?.length || 0),
        readCount: 0,
        isRead: false
      }

      notifications.value = [newNotification, ...notifications.value]

      toast.add({
        title: t('success.create'),
        description: t('notification.broadcast_success'),
        color: 'success'
      })
      return true
    } catch (error: any) {
      // toast.add({
      //   title: t('error.create'),
      //   description: error.message || 'Failed to broadcast notification',
      //   color: 'error'
      // })
      return false
    } finally {
      loading.action = false
    }
  }

  const deleteNotification = async (ids: string[]) => {
    loading.action = true
    try {
      await $api<IApiResponse<any>>('/api/v1/admin/notifications', {
        method: 'DELETE',
        body: { ids }
      })

      toast.add({
        title: t('success.success'),
        description: t('success.delete'),
        color: 'success'
      })

      // Remove from local list
      notifications.value = notifications.value.filter(n => !ids.includes(n._id))
      return true
    } catch (error: any) {
      // toast.add({
      //   title: 'Error',
      //   description: error.message || 'Failed to delete notifications',
      //   color: 'error'
      // })
      return false
    } finally {
      loading.action = false
    }
  }

  const getStats = async () => {
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/admin/notifications/stats', { method: 'GET' })
      return res.success ? res.data : null
    } catch (error) {
      // console.error('Failed to get stats', error)
      return null
    }
  }

  const fetchNotificationDetails = async (id: string, params: any = {}, reset = false) => {
    if (loading.details && !reset) return
    if (!reset && !canLoadMoreDetails.value) return

    loading.details = true
    try {
      const query: any = {
        limit: detailPagination.value.limit,
        ...params
      }

      if (!reset && detailPagination.value.nextCursor) {
        query.cursor = detailPagination.value.nextCursor
      }

      const res = await $api<IApiResponse<any>>(`/api/v1/admin/notifications/${id}`, {
        method: 'GET',
        query
      })

      if (res.success) {
        const newItems = res.data?.recipients || []

        if (reset) {
          detailItems.value = newItems
        } else {
          detailItems.value = [...detailItems.value, ...newItems]
        }

        if (res.pagination) {
          detailPagination.value = {
            nextCursor: res.pagination.nextCursor || null,
            limit: res.pagination.limit
          }
        }
      }
      return res
    } catch (error) {
      return null
    } finally {
      loading.details = false
    }
  }

  return {
    notifications,
    pagination,
    detailItems,
    detailPagination,
    loading,
    canLoadMore,
    canLoadMoreDetails,
    schema,
    fetchNotifications,
    fetchNotificationDetails,
    broadcastNotification,
    deleteNotification,
    getStats,
    getInitialFormData
  }
}
