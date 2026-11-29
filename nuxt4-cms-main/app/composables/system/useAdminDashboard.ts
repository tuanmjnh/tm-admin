import { startOfMonth, endOfMonth } from 'date-fns'

export const useAdminDashboard = () => {
  const { t } = useI18n()
  const dateRange = useState<any>('admin-dashboard-range', () => {
    const start = startOfMonth(new Date())
    start.setHours(0, 0, 0, 0)
    const end = endOfMonth(new Date())
    end.setHours(23, 59, 59, 999)
    return { start, end, label: t('common.this_month') }
  })
  const loading = ref(false)
  const data = ref<any>(null)
  const error = ref<any>(null)

  const refresh = async () => {
    loading.value = true
    error.value = null
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/admin/dashboard', {
        query: {
          startDate: dateRange.value.start?.getTime(),
          endDate: dateRange.value.end?.getTime()
        }
      })
      data.value = res.data
    } catch (e: any) {
      error.value = e
      console.error('Dashboard fetch error:', e)
    } finally {
      loading.value = false
    }
  }

  // Initial fetch
  onMounted(() => {
    refresh()
  })

  // Watch dateRange change
  watch(dateRange, () => {
    refresh()
  }, { deep: true })

  const overview = computed(() => data.value?.overview || {
    revenue: 0,
    orders: 0,
    items: 0,
    posts: 0,
    customers: 0,
    connections: 0
  })

  const chartData = computed(() => data.value?.chart || [])

  const recent = computed(() => data.value?.recent || {
    orders: [],
    customers: [],
    posts: []
  })

  const performance = computed(() => data.value?.performance || { views: 0, likes: 0, shares: 0, comments: 0 })

  return {
    data,
    loading,
    error,
    refresh,
    overview,
    performance,
    chartData,
    recent,
    dateRange
  }
}
