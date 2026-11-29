export const useCustomerDashboard = () => {
  const period = ref('30d')
  const loading = ref(false)
  const data = ref<any>(null)
  const error = ref<any>(null)

  const refresh = async () => {
    loading.value = true
    error.value = null
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/customer/dashboard', {
        query: { period: period.value }
      })
      data.value = res.data
    } catch (e: any) {
      error.value = e
      console.error('Customer Dashboard fetch error:', e)
    } finally {
      loading.value = false
    }
  }

  // Initial fetch
  onMounted(() => {
    refresh()
  })

  // Watch period change
  watch(period, () => {
    refresh()
  })

  const overview = computed(() => data.value?.overview || {
    revenue: 0,
    orders: 0,
    items: 0,
    posts: 0,
    customers: 0
  })

  const chartData = computed(() => data.value?.chart || [])

  const recent = computed(() => data.value?.recent || {
    orders: [],
    customers: [],
    posts: []
  })

  return {
    data,
    loading,
    error,
    refresh,
    overview,
    chartData,
    recent,
    period
  }
}
