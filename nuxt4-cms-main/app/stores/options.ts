export const useOptionStore = defineStore('options', () => {
  // State
  const options = ref<Models.Option[]>([])
  const pagination = ref({
    cursor: null as any,
    limit: 20
  })
  const canLoadMore = ref(true)
  const option = ref<Models.Option | null>(null)

  const loading = reactive({
    list: false,
    item: false,
    action: false,
    options: false
  })

  // Computed state for suggestions
  const optionSuggestions = computed(() => options.value.map(o => ({
    label: o.title,
    code: o.code,
    values: o.values || []
  })))

  // Actions
  const setOptions = (items: Models.Option[]) => {
    options.value = items
  }

  const addOptions = (items: Models.Option[]) => {
    const existingIds = new Set(options.value.map(p => p._id))
    const newItems = items.filter((p: any) => !existingIds.has(p._id))
    options.value.push(...newItems) // Use push for infinite scroll normally? OR push? If sorted by -createdAt, adding older items (cursor) means append.
    // Usually infinite scroll appends.
  }

  const removeOptions = (ids: string[]) => {
    options.value = options.value.filter(p => !p._id || !ids.includes(p._id))
  }

  const updateOptionItem = (id: string, item: Models.Option) => {
    const index = options.value.findIndex(p => p._id === id)
    if (index !== -1) {
      options.value[index] = item
    }
    if (option.value && option.value._id === id) {
      option.value = item
    }
  }

  const setOption = (item: Models.Option | null) => {
    option.value = item
  }

  const setPagination = (val: { cursor: any, limit: number }) => {
    pagination.value = val
  }

  const setCanLoadMore = (val: boolean) => {
    canLoadMore.value = val
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  return {
    options,
    pagination,
    canLoadMore,
    option,
    loading,
    optionSuggestions,

    setOptions,
    addOptions,
    removeOptions,
    updateOptionItem,
    setOption,
    setPagination,
    setCanLoadMore,
    setLoading
  }
})
