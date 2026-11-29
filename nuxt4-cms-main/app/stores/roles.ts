export const useRoleStore = defineStore('roles', () => {
  // State
  const roles = ref<Models.Role[]>([])
  const cursor = ref<string | number | Date | null>(null)
  const canLoadMore = ref(true)

  const options = ref<Models.Role[]>([])

  // Actions (Mutations only - No API calls)
  const setRoles = (items: Models.Role[], nextCursor?: string | number | Date | null) => {
    // Avoid duplicates
    const existingIds = new Set(roles.value.map(r => r._id))
    const newItems = items.filter(r => !existingIds.has(r._id))

    // Ensure uniqueness when appending
    roles.value.push(...newItems)

    if (nextCursor !== undefined) {
      cursor.value = nextCursor
      canLoadMore.value = !!nextCursor
    } else {
      // If nextCursor is not provided, we assume end of list if items is empty,
      // but usually the caller decides. Here we just update if passed.
    }
  }

  const setOptions = (items: Models.Role[]) => {
    options.value = items
  }

  const resetRoles = () => {
    roles.value = []
    cursor.value = null
    canLoadMore.value = true
  }

  const addRole = (item: Models.Role) => {
    // Prepend to list
    roles.value.push(item)
    // Add to options as well if it's new
    const exists = options.value.find(r => r._id === item._id)
    if (!exists) options.value.push(item)
  }

  const updateRoleInStore = (id: string, item: Models.Role) => {
    const index = roles.value.findIndex(r => r._id === id)
    if (index !== -1) {
      roles.value[index] = { ...roles.value[index], ...item }
    }
    // Update options as well
    const optIndex = options.value.findIndex(r => r._id === id)
    if (optIndex !== -1) {
      options.value[optIndex] = { ...options.value[optIndex], ...item }
    }
  }

  const removeRoles = (ids: string[]) => {
    roles.value = roles.value.filter(r => !ids.includes(r._id))
    options.value = options.value.filter(r => !ids.includes(r._id))
  }

  return {
    roles,
    options,
    cursor,
    canLoadMore,
    setRoles,
    setOptions,
    resetRoles,
    addRole,
    updateRoleInStore,
    removeRoles
  }
})
