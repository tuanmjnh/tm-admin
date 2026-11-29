/**
 * Composable: useWebPush
 * Manages Web Push notifications on the client side
 */

export const useWebPush = () => {
  // State
  const isSupported = ref(false)
  const isSubscribed = ref(false)
  const permission = ref<NotificationPermission>('default')
  const subscription = ref<PushSubscription | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  const { systemConfig } = useSystemConfig()
  const { t } = useI18n()

  /**
   * Check if Web Push is supported
   */
  const checkSupport = () => {
    if (typeof window === 'undefined') return false

    const supported =
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window

    isSupported.value = supported

    if (supported) {
      permission.value = Notification.permission
    }

    return supported
  }

  /**
   * Request notification permission
   */
  const requestPermission = async (): Promise<NotificationPermission> => {
    if (!checkSupport()) {
      error.value = 'Web Push notifications are not supported in this browser'
      return 'denied'
    }

    try {
      const result = await Notification.requestPermission()
      permission.value = result

      if (result === 'granted') {
        console.log('✅ Notification permission granted')
      } else if (result === 'denied') {
        console.log('❌ Notification permission denied')
        error.value = t('notification.browser_not_supported_desc')
      }

      return result
    } catch (err: any) {
      console.error('Error requesting notification permission:', err)
      error.value = err.message
      return 'denied'
    }
  }

  /**
   * Convert VAPID key from base64 to Uint8Array
   */
  const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')

    const rawData = window.atob(base64)
    const outputArray = new Uint8Array(rawData.length)

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i)
    }
    return outputArray
  }

  /**
   * Register device for push notifications
   */
  const registerDevice = async (deviceType: 'mobile' | 'desktop' | 'tablet' = 'desktop'): Promise<boolean> => {
    if (!checkSupport()) {
      error.value = 'Web Push notifications are not supported'
      return false
    }

    if (permission.value !== 'granted') {
      const result = await requestPermission()
      if (result !== 'granted') {
        return false
      }
    }

    isLoading.value = true
    error.value = null

    try {
      const registration = await navigator.serviceWorker.ready
      let subscriptionData: any = {}

      const provider = systemConfig.value.notification_provider || 'firebase'

      if (provider === 'firebase') {
        // --- 1. FIREBASE FCM PATH ---
        console.log('🔥 Initializing Firebase Cloud Messaging...')

        const firebaseConfig = {
          apiKey: systemConfig.value.firebase_api_key,
          authDomain: systemConfig.value.firebase_auth_domain,
          projectId: systemConfig.value.firebase_project_id,
          storageBucket: systemConfig.value.firebase_storage_bucket,
          messagingSenderId: systemConfig.value.firebase_messaging_sender_id,
          appId: systemConfig.value.firebase_app_id,
          measurementId: systemConfig.value.firebase_measurement_id
        }

        if (!firebaseConfig.apiKey || !firebaseConfig.messagingSenderId) {
          throw new Error('Firebase Client SDK is not configured in system settings')
        }

        // Import SDKs
        const { initializeApp, getApps, getApp } = await import('firebase/app')
        const { getMessaging, getToken } = await import('firebase/messaging')

        // Initialize or get app
        const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp()
        const messaging = getMessaging(app)

        // Sync config with Service Worker for background handling
        if (registration.active) {
          registration.active.postMessage({
            type: 'SET_FIREBASE_CONFIG',
            config: firebaseConfig
          })
        }

        const fcmToken = await getToken(messaging, {
          serviceWorkerRegistration: registration,
          vapidKey: systemConfig.value.vapid_public_key
        })

        if (!fcmToken) {
          throw new Error('Failed to retrieve FCM Token')
        }

        console.log('✅ FCM Token retrieved:', fcmToken)
        subscriptionData = { fcmToken }
      } else {
        // --- 2. STANDARD WEB PUSH (VAPID) PATH ---
        const vapidPublicKey = systemConfig.value.vapid_public_key

        if (!vapidPublicKey) {
          throw new Error('VAPID public key not configured in system settings')
        }

        console.log('🔑 Using VAPID Public Key:', vapidPublicKey)

        const pushSubscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as any
        })

        console.log('✅ Push subscription created:', pushSubscription)
        subscriptionData = { subscription: pushSubscription.toJSON() }
        subscription.value = pushSubscription
      }

      // Send registration to server
      const response = await $api<IApiResponse<any>>('/api/v1/notify/subscribe', {
        method: 'POST',
        body: {
          ...subscriptionData,
          deviceType
        }
      })

      if (response.success) {
        isSubscribed.value = true
        console.log('✅ Device registered for push notifications using:', provider)
        return true
      } else {
        throw new Error('Failed to save subscription on server')
      }
    } catch (err: any) {
      console.error('❌ Error registering device:', err)
      error.value = err.message
      if (err.message.includes('firebase')) {
        error.value = 'Firebase SDK error or library not installed. Run "pnpm add firebase".'
      }
      return false
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Unregister device from push notifications
   */
  const unregisterDevice = async (): Promise<boolean> => {
    if (!subscription.value) {
      console.log('No active subscription to unregister')
      return false
    }

    isLoading.value = true
    error.value = null

    try {
      // Unsubscribe from push manager
      const success = await subscription.value.unsubscribe()

      if (success) {
        // Remove subscription from server
        await $api('/api/v1/notify/unsubscribe', {
          method: 'POST',
          body: {
            endpoint: subscription.value.endpoint
          }
        })

        subscription.value = null
        isSubscribed.value = false
        console.log('✅ Device unregistered from push notifications')
        return true
      }

      return false
    } catch (err: any) {
      console.error('❌ Error unregistering device:', err)
      error.value = err.message
      return false
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Check current subscription status
   */
  const checkSubscription = async (): Promise<boolean> => {
    if (!checkSupport()) return false

    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) return false

      const pushSubscription = await registration.pushManager.getSubscription()

      if (pushSubscription) {
        subscription.value = pushSubscription
        isSubscribed.value = true
        return true
      }

      isSubscribed.value = false
      return false
    } catch (err: any) {
      console.error('Error checking subscription:', err)
      return false
    }
  }

  /**
   * Show a test notification
   */
  const showTestNotification = async () => {
    const currentPermission = Notification.permission
    permission.value = currentPermission

    if (permission.value !== 'granted') {
      await requestPermission()
    }

    if (permission.value === 'granted') {
      try {
        const registration = await navigator.serviceWorker.ready
        await (registration as any).showNotification('Nuxt4 CMS Test', {
          body: 'Hệ thống thông báo đẩy đã hoạt động thành công!',
          icon: '/pwa-192x192.png',
          badge: '/favicon.ico',
          tag: 'test-notif',
          requireInteraction: true,
          vibrate: [200, 100, 200]
        })
      } catch (err) {
        console.error('❌ Error showing test notification:', err)
      }
    }
  }

  // Initialize on mount or client side
  if (getCurrentInstance()) {
    onMounted(() => {
      checkSupport()
      checkSubscription()
    })
  } else if (import.meta.client) {
    checkSupport()
    checkSubscription()
  }

  return {
    // State
    isSupported,
    isSubscribed,
    permission,
    subscription,
    isLoading,
    error,

    // Methods
    requestPermission,
    registerDevice,
    unregisterDevice,
    checkSubscription,
    showTestNotification
  }
}
