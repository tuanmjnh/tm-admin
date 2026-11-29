export const usePayment = () => {
  const { t } = useI18n()
  const toast = useToast()

  // State
  const payments = useState<Models.Payment[]>('finance-payments', () => [])
  const loading = reactive({
    list: false
  })
  const pagination = reactive({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0
  })

  const filters = reactive({
    q: '',
    status: null,
    method: null,
    startDate: undefined as number | undefined,
    endDate: undefined as number | undefined
  })

  /**
   * Fetch Payments
   */
  const fetchPayments = async () => {
    loading.list = true
    try {
      const res: any = await $api('/api/v1/admin/finance/payments', {
        params: {
          q: filters.q || undefined,
          page: pagination.page,
          limit: pagination.limit,
          status: filters.status || undefined,
          method: filters.method || undefined,
          startDate: filters.startDate,
          endDate: filters.endDate
        }
      })
      if (res.success) {
        payments.value = res.data
        pagination.total = res.total
        pagination.totalPages = res.totalPages
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.list = false
    }
  }

  return {
    payments,
    loading,
    pagination,
    filters,
    fetchPayments
  }
}
