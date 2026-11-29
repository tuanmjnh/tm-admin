export const useShipping = () => {
  const toast = useToast()
  const { t } = useI18n()

  const carriers = ref<any[]>([])
  const rates = ref<any[]>([])
  const shipments = ref<any[]>([])
  const currentShipment = ref<any>(null)

  const loading = reactive({
    carriers: false,
    rates: false,
    action: false,
    tracking: false,
    shipments: false
  })

  const fetchCarriers = async () => {
    loading.carriers = true
    try {
      const res: any = await $fetch('/api/v1/admin/settings/shipping')
      if (res?.success) {
        carriers.value = res.data || []
      }
      return res?.data
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: t(err?.data?.statusMessage || err?.statusMessage || 'common.error', err?.data?.message || err?.message),
        color: 'error'
      })
      return []
    } finally {
      loading.carriers = false
    }
  }

  const connectCarrier = async (payload: {
    code: string
    environment?: 'sandbox' | 'production'
    credentials: any
    warehouseMappings?: any[]
    settings?: any
  }) => {
    loading.action = true
    try {
      const res: any = await $fetch('/api/v1/admin/settings/shipping', {
        method: 'POST',
        body: payload
      })
      toast.add({
        title: t('common.success'),
        description: res?.message || t('shipping.toast.connect_success'),
        color: 'success'
      })
      await fetchCarriers()
      return res?.data
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: t(err?.data?.statusMessage || err?.statusMessage || 'common.error', err?.data?.message || err?.message),
        color: 'error'
      })
      return null
    } finally {
      loading.action = false
    }
  }

  const updateCarrierStatus = async (code: string, isActive?: boolean, isDefault?: boolean) => {
    loading.action = true
    try {
      const res: any = await $fetch('/api/v1/admin/settings/shipping/status', {
        method: 'PUT',
        body: { code, isActive, isDefault }
      })
      toast.add({
        title: t('common.success'),
        description: res?.message || t('shipping.toast.status_updated'),
        color: 'success'
      })
      await fetchCarriers()
      return res?.data
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: t(err?.data?.statusMessage || err?.statusMessage || 'common.error', err?.data?.message || err?.message),
        color: 'error'
      })
      return null
    } finally {
      loading.action = false
    }
  }

  const disconnectCarrier = async (code: string) => {
    loading.action = true
    try {
      const res: any = await $fetch('/api/v1/admin/settings/shipping/disconnect', {
        method: 'POST',
        body: { code }
      })
      toast.add({
        title: t('common.success'),
        description: res?.message || t('shipping.toast.disconnected'),
        color: 'success'
      })
      await fetchCarriers()
      return res?.data
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: t(err?.data?.statusMessage || err?.statusMessage || 'common.error', err?.data?.message || err?.message),
        color: 'error'
      })
      return null
    } finally {
      loading.action = false
    }
  }

  const updateCarrierConfig = async (code: string, payload: { warehouseMappings?: any[]; settings?: any }) => {
    loading.action = true
    try {
      const res: any = await $fetch(`/api/v1/admin/settings/shipping/${code}`, {
        method: 'PUT',
        body: payload
      })
      toast.add({
        title: t('common.success'),
        description: res?.message || t('shipping.toast.config_saved'),
        color: 'success'
      })
      await fetchCarriers()
      return res?.data
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: t(err?.data?.statusMessage || err?.statusMessage || 'common.error', err?.data?.message || err?.message),
        color: 'error'
      })
      return null
    } finally {
      loading.action = false
    }
  }

  const fetchRates = async (params: {
    orderId?: string
    warehouseId?: string
    shippingAddress?: any
    weight?: number
    dimensions?: any
    codAmount?: number
  }) => {
    loading.rates = true
    try {
      const res: any = await $fetch('/api/v1/admin/shipping/rates', {
        method: 'POST',
        body: params
      })
      rates.value = res?.data || []
      return rates.value
    } catch (err: any) {
      rates.value = []
      return []
    } finally {
      loading.rates = false
    }
  }

  const trackShipment = async (shipmentId: string, refresh = false) => {
    loading.tracking = true
    try {
      const res: any = await $fetch(`/api/v1/admin/shipping/shipments/${shipmentId}/track`, {
        query: { refresh: String(refresh) }
      })
      currentShipment.value = res?.data || null
      return res?.data
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: t(err?.data?.statusMessage || err?.statusMessage || 'common.error', err?.data?.message || err?.message),
        color: 'error'
      })
      return null
    } finally {
      loading.tracking = false
    }
  }

  const cancelShipment = async (shipmentId: string) => {
    loading.action = true
    try {
      const res: any = await $fetch(`/api/v1/admin/shipping/shipments/${shipmentId}/cancel`, {
        method: 'POST'
      })
      toast.add({
        title: t('common.success'),
        description: res?.message || t('shipping.toast.cancel_success'),
        color: 'success'
      })
      return res?.data
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: t(err?.data?.statusMessage || err?.statusMessage || 'common.error', err?.data?.message || err?.message),
        color: 'error'
      })
      return null
    } finally {
      loading.action = false
    }
  }

  const fetchCustomerTracking = async (orderId: string) => {
    loading.tracking = true
    try {
      const res: any = await $fetch(`/api/v1/customer/orders/${orderId}/tracking`)
      return res?.data
    } catch (err: any) {
      return null
    } finally {
      loading.tracking = false
    }
  }

  return {
    carriers,
    rates,
    shipments,
    currentShipment,
    loading,
    fetchCarriers,
    connectCarrier,
    updateCarrierStatus,
    disconnectCarrier,
    updateCarrierConfig,
    fetchRates,
    trackShipment,
    cancelShipment,
    fetchCustomerTracking
  }
}
