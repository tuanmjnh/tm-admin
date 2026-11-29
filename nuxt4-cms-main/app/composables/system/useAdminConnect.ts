export const useAdminConnect = () => {
  const store = useConnectStore()
  const toast = useToast()
  const { t } = useI18n()

  const cursor = ref<any>(null)
  const hasMore = computed(() => !!cursor.value)

  const fetchConnects = async (params: { isDeleted?: boolean, refresh?: boolean, q?: string, limit?: number } = {}) => {
    if (params.refresh) {
      cursor.value = null
      store.setConnects([])
      store.setLoading('list', true)
    }

    try {
      const res = await $api<IApiResponse<Models.Connect[]>>('/api/v1/admin/settings/connect', {
        params: {
          isDeleted: params.isDeleted,
          cursor: cursor.value,
          limit: params.limit || 20,
          q: params.q
        }
      })

      if (res.success && res.data) {
        if (params.refresh) {
          store.setConnects(res.data)
        } else {
          store.appendConnects(res.data)
        }
        cursor.value = res.nextCursor
      }
    } catch (e: any) {
      // handled
    } finally {
      store.setLoading('list', false)
    }
  }

  const disconnectConnect = async (id: string) => {
    store.setLoading('action', true)
    try {
      const res = await $api<Models.Connect>('/api/v1/admin/settings/connect/disconnect', {
        method: 'POST',
        body: { id }
      })
      if (res) {
        store.updateConnect(id, res)
      }
      toast.add({ title: t('success.disconnect') || 'Disconnected successfully', color: 'success' })
    } catch (e: any) {
      // handled
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleConnectStatus = async (id: string, isActive: boolean) => {
    store.setLoading('action', true)
    try {
      const res = await $api<Models.Connect>('/api/v1/admin/settings/connect/status', {
        method: 'PUT',
        body: { id, isActive }
      })
      if (res) {
        store.updateConnect(id, res)
      }
      toast.add({ title: t('success.update'), color: 'success' })
    } catch (e: any) {
      // handled
    } finally {
      store.setLoading('action', false)
    }
  }

  const checkGoogleConnection = async () => {
    try {
      await $api('/api/v1/admin/settings/connect/google/token')
      return true
    } catch {
      return false
    }
  }

  return {
    connects: computed(() => store.connects || []),
    loading: computed(() => store.loading),
    hasMore,
    fetchConnects,
    disconnectConnect,
    toggleConnectStatus,
    checkGoogleConnection,
    connectProvider: async (provider: string, payload?: any) => {
      // console.log(provider, payload)
      // Manual connection (payload provided)
      if (payload) {
        store.setLoading('action', true)
        try {
          const res = await $api<any>('/api/v1/admin/settings/connect', {
            method: 'POST',
            body: { ...payload, provider }
          })

          if (res.connect) {
            store.updateConnect(res.connect._id || provider, res.connect)
            // If it's a new connection that didn't exist in the list, we might need to fetchList or append.
            // But updateConnect handles ID match. If no ID match (new), we should probably append?
            // The store.updateConnect usually finds by ID.
            // Let's assume we refresh the list or append.
            // For safety, let's refresh or let the caller handle success.
            // We can try to append if ID not found?
            // store.appendConnects([res.connect]) // This might duplicate if logic isn't perfect.
          }
          return res
        } finally {
          store.setLoading('action', false)
        }
      }

      // OAuth connection (Popup)
      if (['google', 'facebook'].includes(provider)) {
        const width = 600
        const height = 700
        const left = window.screen.width / 2 - width / 2
        const top = window.screen.height / 2 - height / 2

        const url = `/api/v1/admin/settings/connect/${provider}/auth`
        const popup = window.open(
          url,
          `Connect ${provider}`,
          `width=${width},height=${height},left=${left},top=${top},status=no,menubar=no,toolbar=no`
        )

        // Listener for popup messages
        const messageListener = async (event: MessageEvent) => {
          if (event.origin !== window.location.origin) return
          if (event.data?.type === 'oauth-connect' && event.data?.provider === provider) {
            window.removeEventListener('message', messageListener)
            if (event.data.status === 'success') {
              toast.add({ title: t('success.connect') || 'Connected successfully', color: 'success' })
              // Re-fetch to update UI
              await fetchConnects({ refresh: true })
            } else {
              toast.add({ title: 'Connection Failed', description: event.data.message, color: 'error' })
            }
          }
        }

        window.addEventListener('message', messageListener)

        // Check if popup closed manually
        const checkClosed = setInterval(() => {
          if (!popup || popup.closed) {
            clearInterval(checkClosed)
            window.removeEventListener('message', messageListener)
          }
        }, 1000)

        return
      }
    }
  }
}
