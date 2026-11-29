export function useAPI<T>(url: string | (() => string), options: any = {}) {
  const { token, refreshAccessToken } = useAuth()
  const nuxtApp = useNuxtApp()
  const locale = nuxtApp.$i18n.locale
  const toast = useToast()

  // Use computed for reactive headers so useFetch re-executes when token changes
  const headers = computed(() => {
    const h: any = { 'Accept-Language': locale.value }
    if (token.value) h.Authorization = `Bearer ${token.value}`
    if (options.headers) Object.assign(h, options.headers)
    return h
  })

  const defaults: any = {
    headers,
    async onResponseError({ response, request }: any) {
      const statusCode = response.status
      const errorData = response._data || {}
      const message = errorData.statusMessage || errorData.message || response.statusText || 'Unknown error'

      // Handle 401 Unauthorized - Trigger Refresh
      if (statusCode === 401) {
        if (typeof url === 'string' && url.includes('/api/auth/')) return
        console.warn('[API] 401 Detected, attempting refresh...', request)
        await refreshAccessToken()
        return
      }

      // Log other errors
      console.error('[API Error]', { statusCode, message, data: errorData.data, request })

      // Handle other errors UI
      try {
        const errorTitle = nuxtApp.$i18n.t('common.error')
        let errorDescription = nuxtApp.$i18n.t(message, message)

        if (message === 'error.validation' || message === 'Validation error') {
          const issues = errorData.data?.issues || errorData.data || []
          if (Array.isArray(issues) && issues.length > 0) {
            const details = issues.map((i: any) => {
              const field = Array.isArray(i.path) ? i.path.join('.') : (i.path || 'unknown')
              return `• ${field}: ${i.message}`
            }).join('\n')
            errorDescription = `${errorDescription}\n${details}`
          }
        }

        // Only show toast if NOT silent
        if (!options.silent) {
          toast.add({
            title: errorTitle,
            description: errorDescription,
            color: 'error',
            duration: (message === 'error.validation') ? 10000 : 5000
          })
        }
      } catch (error) {
        console.error('[Error Handler]', error)
      }
    }
  }

  return useFetch<T>(url, {
    ...defaults,
    ...options,
    headers: headers, // Pass the computed ref
    watch: [token, ...(options.watch || [])] // Re-fetch when token changes
  } as any)
}

export async function $api<T>(url: string, options: any = {}): Promise<T> {
  const { token, logout, refreshAccessToken } = useAuth()
  const nuxtApp = useNuxtApp()
  const locale = nuxtApp.$i18n.locale

  const headers: any = { 'Accept-Language': locale.value }
  if (token.value) headers.Authorization = `Bearer ${token.value}`

  const defaults: any = {
    headers,
    onResponseError({ response }: any) {
      if (response.status === 401) return

      const errorData = response._data || {}
      const message = errorData.statusMessage || errorData.message || response.statusText || 'Unknown error'
      console.error('[API Error]', message, errorData.data)

      // const toast = nuxtApp.runWithContext(() => useToast())
      const toast = useToast()
      const errorTitle = nuxtApp.$i18n.t('common.error')
      let errorDescription = message.includes('.') ? nuxtApp.$i18n.t(message, message) : message

      // Handle Zod Validation Errors
      if (message === 'error.validation' || message === 'Validation error') {
        const issues = errorData.data?.issues || errorData.data || []
        if (Array.isArray(issues) && issues.length > 0) {
          const details = issues.map((i: any) => {
            const field = Array.isArray(i.path) ? i.path.join('.') : (i.path || 'unknown')
            return `• ${field}: ${i.message}`
          }).join('\n')
          errorDescription = `${nuxtApp.$i18n.t(message, message)}\n${details}`
        }
      }

      // Only show toast if NOT silent
      if (!options.silent) {
        toast.add({
          title: errorTitle,
          description: errorDescription,
          color: 'error',
          duration: 10000
        })
      }
    }
    // onRequest({ options }: any) {
    //   const mode = useAppConfig().system?.image_storage_mode || 'string'
    //   // console.log('mode', mode)
    //   if (mode === 'string' && options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    //     options.body = ObjectToImageString(options.body, mode)
    //   }
    // }
  }

  // Merge headers
  if (options.headers) defaults.headers = { ...defaults.headers, ...options.headers }

  try {
    const params: any = { ...defaults, ...options }
    const res: any = await $fetch(url, params)
    return res
  } catch (error: any) {
    if (error.statusCode === 401) {
      // 1. Avoid infinite loop for auth routes
      if (url.includes('/api/auth/')) throw error

      // 2. Try refresh
      const refreshed = await refreshAccessToken()
      if (refreshed && token.value) {
        // 3. Retry with FRESH token and merged headers
        const newHeaders = {
          ...headers,
          ...options.headers,
          Authorization: `Bearer ${token.value}`
        }
        // @ts-ignore
        return await $fetch(url, { ...options, headers: newHeaders })
      } else {
        logout()
      }
    }
    throw error // Re-throw if not 401 or refresh failed
  }
}

export const useApiHelper = () => {
  const toast = useToast()
  const { t } = useI18n()

  const handleApiError = (error: any) => {
    console.error('API Error:', error)
    const msg = error?.statusMessage || error?.data?.message || error?.message || 'Unknown error'

    // Attempt to translate if it's a key
    const title = t('common.error')
    const description = t(msg, msg) // Fallback to msg if translation missing

    if (!error.silent) {
      toast.add({ title, description, color: 'error' })
    }
  }

  return {
    handleApiError
  }
}
