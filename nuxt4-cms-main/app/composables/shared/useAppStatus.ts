export const useAppStatus = () => {
  const { system } = useAppConfig()
  const { t } = useI18n()

  /**
   * Generic helper to find status definition
   */
  const getStatus = (key: string, value: string) => {
    const list = (system as any)?.[key] || []
    const def = list.find((s: any) => s.value === value)
    return {
      label: def ? t(def.label) : value,
      color: def?.color || 'neutral',
      description: def?.description ? t(def.description) : undefined,
      value
    }
  }

  /**
   * Generic helper to get options list with translated labels
   */
  const getStatusOptions = (key: string) => {
    const list = (system as any)?.[key] || []
    return list.map((s: any) => ({
      ...s,
      label: t(s.label),
      description: s.description ? t(s.description) : undefined
    }))
  }

  return {
    getStatus,
    getStatusOptions,
    // Aliases for backward compatibility
    getOrderStatus: (val: string) => getStatus('purchase_order_status', val),
    getPaymentStatus: (val: string) => getStatus('payment_status', val),
    orderStatusOptions: computed(() => getStatusOptions('purchase_order_status')),
    paymentStatusOptions: computed(() => getStatusOptions('payment_status'))
  }
}
