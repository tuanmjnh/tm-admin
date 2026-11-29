import { REF_MODELS, PAYMENT_METHODS, TRANSACTION_SOURCES, PAYMENT_TYPES, PARTNER_TYPES } from '~~/shared/utils/constants'
import { createTransactionSchema } from '~~/shared/schemas/transaction'

export const useTransaction = () => {
  const { t } = useI18n()
  const toast = useToast()

  const schema = createTransactionSchema(t)

  // State
  const transactions = useState<Models.PaymentTransaction[]>('finance-transactions', () => [])
  const loading = reactive({
    list: false,
    create: false
  })
  const pagination = reactive({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    nextCursor: null as string | number | null
  })
  const summary = reactive({
    income: 0,
    expense: 0,
    balance: 0
  })

  const filters = reactive({
    type: null as string | null,
    source: null as string | null,
    category: null as string | null,
    keyword: null as string | null,
    startDate: null as number | null,
    endDate: null as number | null
  })

  /**
   * Fetch Transactions
   */
  const fetchTransactions = async (isIncremental: boolean = false) => {
    if (loading.list) return
    loading.list = true
    try {
      if (!isIncremental) {
        pagination.page = 1
        pagination.nextCursor = null
      }

      const res: any = await $api('/api/v1/admin/finance/transactions', {
        params: {
          page: isIncremental ? undefined : pagination.page,
          cursor: isIncremental ? (pagination.nextCursor || undefined) : undefined,
          limit: pagination.limit,
          type: filters.type || undefined,
          source: filters.source || undefined,
          category: filters.category || undefined,
          keyword: filters.keyword || undefined,
          startDate: filters.startDate || undefined,
          endDate: filters.endDate || undefined
        }
      })
      if (res.success) {
        if (isIncremental) {
          transactions.value = [...transactions.value, ...res.data]
        } else {
          transactions.value = res.data
        }
        pagination.total = res.total
        pagination.nextCursor = res.nextCursor
        if (res.totalPages) pagination.totalPages = res.totalPages
        else if (res.pagination?.pages) pagination.totalPages = res.pagination.pages

        if (res.summary) {
          summary.income = res.summary.income || 0
          summary.expense = res.summary.expense || 0
          summary.balance = res.summary.balance || 0
        }
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.list = false
    }
  }

  /**
   * Create Transaction (Manual)
   */
  const createTransaction = async (data: any) => {
    loading.create = true
    try {
      const res: any = await $api('/api/v1/admin/finance/transactions', {
        method: 'POST',
        body: data
      })
      if (res.success) {
        toast.add({ title: t('finance.transaction_created') })
        // Refresh list if desired, or let caller handle
        return res.data
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
      return null
    } finally {
      loading.create = false
    }
  }

  const refModelOptions = computed(() => REF_MODELS.map(m => ({
    label: t(`finance.ref_models.${m}`),
    value: m
  })))

  const paymentMethodOptions = computed(() => PAYMENT_METHODS.map(m => ({
    label: t(`finance.payment_methods.${m}`),
    value: m
  })))

  const sourceOptions = computed(() => TRANSACTION_SOURCES.map(s => ({
    label: t(`finance.sources.${s}`),
    value: s
  })))

  const paymentTypeOptions = computed(() => PAYMENT_TYPES.map(val => ({
    label: t(`finance.payment_types.${val}`),
    value: val
  })))

  const partnerTypeOptions = computed(() => PARTNER_TYPES.map(p => ({
    label: t(`finance.partner_types.${p}`),
    value: p
  })))

  const getPaymentMethodLabel = (code?: string) => {
    const val = code || 'cash'
    return paymentMethodOptions.value.find(o => o.value === val)?.label || val
  }

  const getPaymentTypeLabel = (code?: string) => {
    return paymentTypeOptions.value.find(o => o.value === code)?.label || code
  }

  const getRefModelLabel = (code?: string) => {
    return refModelOptions.value.find(o => o.value === (code || 'None'))?.label || code
  }

  return {
    transactions,
    loading,
    pagination,
    summary,
    filters,
    fetchTransactions,
    createTransaction,
    refModelOptions,
    paymentMethodOptions,
    paymentTypeOptions,
    partnerTypeOptions,
    getPaymentMethodLabel,
    getPaymentTypeLabel,
    getRefModelLabel,
    sourceOptions,
    schema
  }
}
