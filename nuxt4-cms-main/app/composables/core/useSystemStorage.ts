export const useSystemStorage = () => {
  const { t } = useI18n()
  const toast = useToast()

  const clearLocalStorage = () => {
    if (typeof window === 'undefined') return
    try {
      localStorage.clear()
      toast.add({
        title: t('settings.storage.local_storage_cleared'),
        icon: 'i-lucide-check-circle',
        color: 'primary'
      })
    } catch (error) {
      console.error('Failed to clear local storage:', error)
      toast.add({
        title: t('settings.storage.clear_failed'),
        icon: 'i-lucide-alert-circle',
        color: 'error'
      })
    }
  }

  const clearSessionStorage = () => {
    if (typeof window === 'undefined') return
    try {
      sessionStorage.clear()
      toast.add({
        title: t('settings.storage.session_storage_cleared'),
        icon: 'i-lucide-check-circle',
        color: 'primary'
      })
    } catch (error) {
      console.error('Failed to clear session storage:', error)
      toast.add({
        title: t('settings.storage.clear_failed'),
        icon: 'i-lucide-alert-circle',
        color: 'error'
      })
    }
  }

  const clearCookies = () => {
    if (typeof window === 'undefined') return
    try {
      const cookies = document.cookie.split(';')
      for (const cookie of cookies) {
        const eqPos = cookie.indexOf('=')
        const name = eqPos > -1 ? cookie.substr(0, eqPos) : cookie
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`
      }
      toast.add({
        title: t('settings.storage.cookies_cleared'),
        icon: 'i-lucide-check-circle',
        color: 'primary'
      })
    } catch (error) {
      console.error('Failed to clear cookies:', error)
      toast.add({
        title: t('settings.storage.clear_failed'),
        icon: 'i-lucide-alert-circle',
        color: 'error'
      })
    }
  }

  const clearPwaData = async () => {
    if (typeof window === 'undefined') return
    try {
      // 1. Unregister Service Workers
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations()
        for (const registration of registrations) {
          await registration.unregister()
        }
      }

      // 2. Clear Cache Storage
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        for (const cacheName of cacheNames) {
          await caches.delete(cacheName)
        }
      }

      toast.add({
        title: t('settings.storage.pwa_data_cleared'),
        icon: 'i-lucide-check-circle',
        color: 'primary'
      })
    } catch (error) {
      console.error('Failed to clear PWA data:', error)
      toast.add({
        title: t('settings.storage.clear_failed'),
        icon: 'i-lucide-alert-circle',
        color: 'error'
      })
    }
  }

  const clearAllStorage = async () => {
    clearLocalStorage()
    clearSessionStorage()
    clearCookies()
    await clearPwaData()
    toast.add({
      title: t('settings.storage.all_cleared_reload'),
      icon: 'i-lucide-refresh-cw',
      color: 'primary'
    })
    setTimeout(() => {
      window.location.reload()
    }, 1500)
  }

  return {
    clearLocalStorage,
    clearSessionStorage,
    clearCookies,
    clearPwaData,
    clearAllStorage,
    clearSiteData: async () => {
      if (typeof window === 'undefined') return
      try {
        // Clear all storage types
        localStorage.clear()
        sessionStorage.clear()
        // Clear cookies
        const cookies = document.cookie.split(';')
        for (const cookie of cookies) {
          const eqPos = cookie.indexOf('=')
          const name = eqPos > -1 ? cookie.substr(0, eqPos) : cookie
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`
        }

        // Clear Service Workers and Caches
        if ('serviceWorker' in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations()
          for (const registration of registrations) {
            await registration.unregister()
          }
        }
        if ('caches' in window) {
          const cacheNames = await caches.keys()
          for (const cacheName of cacheNames) {
            await caches.delete(cacheName)
          }
        }

        // Clear IndexedDB
        if ('indexedDB' in window && indexedDB.databases) {
          const dbs = await indexedDB.databases()
          for (const db of dbs) {
            if (db.name) indexedDB.deleteDatabase(db.name)
          }
        }

        toast.add({
          title: t('settings.storage.site_data_cleared'),
          icon: 'i-lucide-check-circle',
          color: 'primary'
        })

        setTimeout(() => {
          window.location.reload()
        }, 1500)
      } catch (error) {
        console.error('Failed to clear site data:', error)
        toast.add({
          title: t('settings.storage.clear_failed'),
          icon: 'i-lucide-alert-circle',
          color: 'error'
        })
      }
    }
  }
}
