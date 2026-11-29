export const useConnectStore = defineStore('connect', () => {
  const connects = ref<Models.Connect[]>([])

  const loading = reactive({
    list: false,
    action: false
  })
  // Actions
  const setConnects = (items: Models.Connect[]) => {
    connects.value = items
  }

  const addConnect = (item: Models.Connect) => {
    connects.value.push(item)
  }

  const appendConnects = (items: Models.Connect[]) => {
    connects.value.push(...items)
  }

  const updateConnect = (id: string, item: Models.Connect) => {
    const index = connects.value.findIndex(c => c._id === id)
    if (index !== -1) {
      connects.value[index] = item
    }
  }

  const removeConnect = (id: string) => {
    connects.value = connects.value.filter(c => c._id !== id)
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  return {
    connects,
    loading,

    setConnects,
    addConnect,
    appendConnects,
    updateConnect,
    removeConnect,
    setLoading
  }
})
