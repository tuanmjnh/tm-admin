import { defineStore } from 'pinia'

export const useCustomerSegmentStore = defineStore('CustomerSegment', () => {
  // State
  const segments = ref<Models.CustomerSegment[]>([])
  const pagination = ref({
    cursor: null as any,
    limit: 50
  })
  const canLoadMore = ref(true)

  const loading = reactive({
    list: false,
    action: false
  })

  // Actions
  const setSegments = (items: Models.CustomerSegment[], reset = false) => {
    if (reset) {
      segments.value = items
    } else {
      const existingIds = new Set(segments.value.map(c => c._id))
      const newItems = items.filter(c => !existingIds.has(c._id))
      segments.value.push(...newItems)
    }
  }

  const resetState = () => {
    segments.value = []
    pagination.value = { cursor: null, limit: pagination.value.limit || 50 }
    canLoadMore.value = true
  }

  const addSegment = (item: Models.CustomerSegment) => {
    segments.value.push(item)
  }

  const updateSegmentInList = (id: string, item: Models.CustomerSegment) => {
    const index = segments.value.findIndex(c => c._id === id)
    if (index !== -1) {
      segments.value[index] = item
    }
  }

  const removeSegments = (ids: string[]) => {
    segments.value = segments.value.filter(c => !ids.includes(c._id))
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  return {
    segments,
    pagination,
    canLoadMore,
    loading,

    setSegments,
    resetState,
    addSegment,
    updateSegment: updateSegmentInList,
    removeSegments,
    setLoading
  }
})
