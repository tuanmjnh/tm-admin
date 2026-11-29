export const useCustomerCatalog = () => {
  const loading = ref(false)
  const items = ref<any[]>([])
  const total = ref(0)

  const fetchItems = async (params: any, append = false) => {
    loading.value = true
    try {
      const response = await $api<any>('/api/v1/customer/items', { params })
      const newItems = response?.data || []

      if (append) {
        items.value = [...items.value, ...newItems]
      } else {
        items.value = newItems
      }

      total.value = response?.total || 0
      return {
        ...response, // items, total, etc.
        nextCursor: response?.nextCursor
      }
    } catch (error: any) {
      console.error('Failed to fetch items:', error)
      throw error
    } finally {
      loading.value = false
    }
  }

  const fetchProduct = async (id: string) => {
    try {
      const response = await $fetch<any>(`/api/v1/customer/items/${id}`)
      return response?.data
    } catch (error) {
      console.error('Failed to fetch product:', id, error)
      throw error
    }
  }

  return {
    loading,
    items,
    total,
    fetchItems,
    fetchProduct
  }
}
