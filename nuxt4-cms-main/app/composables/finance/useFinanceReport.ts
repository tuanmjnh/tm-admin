import { startOfMonth, endOfMonth } from 'date-fns'

export const useFinanceReport = () => {
  const { t } = useI18n()
  const toast = useToast()

  // State
  const dashboardStats = useState<any>('finance-dashboard-stats', () => ({
    revenue: 0,
    expense: 0,
    profit: 0,
    netCashFlow: 0,
    changes: {
      revenue: 0,
      expense: 0,
      profit: 0,
      netCashFlow: 0
    }
  }))

  const topDebtors = useState<any[]>('finance-top-debtors', () => [])
  const topProducts = useState<any[]>('finance-top-products', () => [])

  // Charts Data
  const revenueChart = useState<any[]>('finance-revenue-chart', () => [])
  const categoryReport = useState<any[]>('finance-category-report', () => [])
  const inventoryValueReport = useState<any>('finance-inventory-report', () => null)
  const pnlStatement = useState<any>('finance-pnl-statement', () => ({
    revenue: 0,
    cogs: 0,
    grossProfit: 0,
    operatingExpenses: 0,
    netProfit: 0,
    margin: 0
  }))
  const debtDetails = useState<any[]>('finance-debt-details', () => [])
  const partnerTransactions = useState<any[]>('finance-partner-transactions', () => [])

  const nextCursors = reactive({
    debtors: null as any,
    topProducts: null as any,
    debtDetails: null as any,
    partnerTransactions: null as any
  })

  const loading = reactive({
    dashboard: false,
    chart: false,
    debtors: false,
    category: false,
    inventory: false,
    pnl: false,
    debtDetails: false,
    topProducts: false,
    partnerTransactions: false
  })

  const dateRange = useState<any>('finance-date-range', () => {
    const start = startOfMonth(new Date())
    start.setHours(0, 0, 0, 0)
    const end = endOfMonth(new Date())
    end.setHours(23, 59, 59, 999)
    return {
      start,
      end,
      label: t('common.this_month')
    }
  })

  const periodOptions = [
    'Today', 'Yesterday', 'This Week', 'Last Week', 'This Month', 'Last Month',
    'This Quarter', 'Last Quarter', 'This Year', 'Last Year', 'Custom'
  ]

  /**
   * Fetch KPI Indicators
   */
  const fetchDashboardStats = async (params?: { startDate?: number, endDate?: number, ignoreDate?: boolean }) => {
    loading.dashboard = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/stats', {
        params: {
          startDate: params?.ignoreDate ? undefined : (params?.startDate || dateRange.value.start?.getTime()),
          endDate: params?.ignoreDate ? undefined : (params?.endDate || dateRange.value.end?.getTime())
        }
      })
      if (res.success) {
        dashboardStats.value = res.data
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.dashboard = false
    }
  }

  /**
   * Fetch P&L Statement
   */
  const fetchPnLStatement = async () => {
    loading.pnl = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/pnl', {
        params: {
          startDate: dateRange.value.start?.getTime(),
          endDate: dateRange.value.end?.getTime()
        }
      })
      if (res.success) {
        pnlStatement.value = res.data
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.pnl = false
    }
  }

  /**
   * Fetch Revenue/Expense Chart Data
   */
  const fetchRevenueChartData = async () => {
    loading.chart = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/revenue-chart', {
        params: {
          startDate: dateRange.value.start?.getTime(),
          endDate: dateRange.value.end?.getTime()
        }
      })
      if (res.success) {
        revenueChart.value = res.data
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.chart = false
    }
  }

  /**
   * Fetch Top Debtors(Customers with unpaid status)
   */
  const fetchTopDebtors = async (loadMore = false) => {
    if (loading.debtors) return
    loading.debtors = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/top-debtors', {
        params: {
          cursor: loadMore ? nextCursors.debtors : undefined,
          limit: 10,
          startDate: dateRange.value.start?.getTime(),
          endDate: dateRange.value.end?.getTime()
        }
      })
      if (res.success) {
        if (loadMore) {
          topDebtors.value = [...topDebtors.value, ...res.data]
        } else {
          topDebtors.value = res.data
        }
        nextCursors.debtors = res.nextCursor
      }
    } catch (error: any) {
      console.warn('Failed to fetch debtors', error)
    } finally {
      loading.debtors = false
    }
  }

  /**
   * Fetch Detailed Debt Report
   */
  const fetchDebtDetails = async (params: { partnerType: 'Customer' | 'Supplier', keyword?: string, loadMore?: boolean, ignoreDate?: boolean }) => {
    if (loading.debtDetails && params.loadMore) return
    if (!params.loadMore) {
      nextCursors.debtDetails = undefined
    }
    loading.debtDetails = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/debt-details', {
        params: {
          partnerType: params.partnerType,
          keyword: params.keyword,
          cursor: params.loadMore ? nextCursors.debtDetails : undefined,
          limit: 20,
          startDate: params.ignoreDate ? undefined : dateRange.value.start?.getTime(),
          endDate: params.ignoreDate ? undefined : dateRange.value.end?.getTime()
        }
      })
      if (res.success) {
        if (params.loadMore) {
          debtDetails.value = [...debtDetails.value, ...res.data]
        } else {
          debtDetails.value = res.data
        }
        nextCursors.debtDetails = res.nextCursor
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.debtDetails = false
    }
  }

  /**
   * Fetch Top Selling Products
   */
  const fetchTopProducts = async (loadMore = false) => {
    if (loading.topProducts) return
    loading.topProducts = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/top-products', {
        params: {
          startDate: dateRange.value.start?.getTime(),
          endDate: dateRange.value.end?.getTime(),
          cursor: loadMore ? nextCursors.topProducts : undefined,
          limit: 10
        }
      })
      if (res.success) {
        if (loadMore) {
          topProducts.value = [...topProducts.value, ...res.data]
        } else {
          topProducts.value = res.data
        }
        nextCursors.topProducts = res.nextCursor
      }
    } catch (error: any) {
      console.warn('Failed to fetch top products', error)
    } finally {
      loading.topProducts = false
    }
  }

  /**
   * Fetch Category Performance
   */
  const fetchCategoryReport = async () => {
    loading.category = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/categories', {
        params: {
          startDate: dateRange.value.start?.getTime(),
          endDate: dateRange.value.end?.getTime()
        }
      })
      if (res.success) {
        categoryReport.value = res.data || []
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.category = false
    }
  }

  /**
   * Fetch Inventory Value
   */
  const fetchInventoryValue = async (warehouseId?: string) => {
    loading.inventory = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/inventory-value', {
        params: { warehouseId }
      })
      if (res.success) {
        inventoryValueReport.value = res.data
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.inventory = false
    }
  }

  /**
   * Fetch Partner Transactions (Ledger)
   */
  const fetchPartnerTransactions = async (params: { partnerId: string, partnerType: 'Customer' | 'Supplier', loadMore?: boolean }) => {
    if (loading.partnerTransactions) return
    loading.partnerTransactions = true
    try {
      const res: any = await $api('/api/v1/admin/finance/reports/partner-transactions', {
        params: {
          partnerId: params.partnerId,
          partnerType: params.partnerType,
          cursor: params.loadMore ? nextCursors.partnerTransactions : undefined,
          limit: 20
        }
      })
      if (res.success) {
        if (params.loadMore) {
          partnerTransactions.value = [...partnerTransactions.value, ...res.data]
        } else {
          partnerTransactions.value = res.data
        }
        nextCursors.partnerTransactions = res.nextCursor
      }
    } catch (error: any) {
      toast.add({ title: t('error.title'), description: error.message, color: 'error' })
    } finally {
      loading.partnerTransactions = false
    }
  }

  return {
    dashboardStats,
    revenueChart,
    topDebtors,
    categoryReport,
    inventoryValueReport,
    pnlStatement,
    debtDetails,
    partnerTransactions,
    topProducts,
    nextCursors,
    loading,
    dateRange,
    periodOptions,
    fetchDashboardStats,
    fetchPnLStatement,
    fetchRevenueChartData,
    fetchTopDebtors,
    fetchDebtDetails,
    fetchCategoryReport,
    fetchInventoryValue,
    fetchPartnerTransactions,
    fetchTopProducts
  }
}
