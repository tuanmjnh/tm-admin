import { defineStore } from 'pinia'

export const useUserStore = defineStore('users', () => {
  // ============================================
  // STATE - WAREHOUSE (Data storage only)
  // ============================================

  // List state
  const users = ref<Models.User[]>([])
  const cursor = ref<string | number | Date | null>(null)
  const canLoadMore = ref(true)

  // Detail state
  const user = ref<Models.User | null>(null)

  // Sessions state
  const sessions = ref<Models.UserSession[]>([])
  const sessionsCursor = ref<string | number | Date | null>(null)
  const canLoadMoreSessions = ref(true)
  const currentSessionId = ref<string | null>(null)

  // Loading states
  const loading = reactive({
    list: false,
    item: false,
    action: false,
    sessions: false
  })

  // Duplicate data (for copy functionality)
  const duplicateData = ref<Models.User | null>(null)

  // ============================================
  // SETTERS - RECEIVE GOODS INTO WAREHOUSE
  // ============================================

  const setUsers = (data: Models.User[]) => {
    users.value = data
  }

  const addUsers = (data: Models.User[]) => {
    const existingIds = new Set(users.value.map(u => u._id))
    const newItems = data.filter(u => !existingIds.has(u._id))
    users.value.push(...newItems)
  }

  const setUser = (data: Models.User) => {
    user.value = data
  }

  const updateUserInList = (id: string, data: Partial<Models.User>) => {
    const index = users.value.findIndex(u => u._id === id)
    if (index !== -1) {
      users.value[index] = { ...users.value[index], ...data } as Models.User
    }
    if (user.value && user.value._id === id) {
      user.value = { ...user.value, ...data } as Models.User
    }
  }

  const addUser = (data: Models.User) => {
    users.value.push(data)
  }

  const removeUsers = (ids: string[]) => {
    users.value = users.value.filter(u => !ids.includes(u._id))
  }

  const setCursor = (value: string | number | Date | null) => {
    cursor.value = value
  }

  const setCanLoadMore = (value: boolean) => {
    canLoadMore.value = value
  }

  const resetList = () => {
    users.value = []
    cursor.value = null
    canLoadMore.value = true
  }

  // Sessions setters
  const setSessions = (data: Models.UserSession[]) => {
    sessions.value = data
  }

  const addSessions = (data: Models.UserSession[]) => {
    sessions.value.push(...data)
  }

  const setSessionsCursor = (value: string | number | Date | null) => {
    sessionsCursor.value = value
  }

  const setCanLoadMoreSessions = (value: boolean) => {
    canLoadMoreSessions.value = value
  }

  const resetSessions = () => {
    sessions.value = []
    sessionsCursor.value = null
    canLoadMoreSessions.value = true
    currentSessionId.value = null
  }

  const setCurrentSessionId = (id: string | null) => {
    currentSessionId.value = id
  }

  const removeSession = (sessionId: string) => {
    sessions.value = sessions.value.filter(s => s._id !== sessionId)
  }

  // Duplicate data
  const setDuplicateData = (data: any) => {
    duplicateData.value = data
  }

  const clearDuplicateData = () => {
    duplicateData.value = null
  }

  // Loading setters
  const setLoading = (key: keyof typeof loading, value: boolean) => {
    loading[key] = value
  }

  // ============================================
  // GETTERS - GOODS SHIPPED FROM WAREHOUSE
  // ============================================

  const getUserById = (id: string) => {
    return users.value.find(u => u._id === id)
  }

  const getUsersCount = computed(() => users.value.length)

  const activeUsers = computed(() => users.value.filter(u => u.isActive))

  return {
    // State
    users,
    cursor,
    canLoadMore,
    user,
    sessions,
    sessionsCursor,
    canLoadMoreSessions,
    currentSessionId,
    loading,
    duplicateData,

    // Setters
    setUsers,
    addUsers,
    setUser,
    updateUserInList,
    addUser,
    removeUsers,
    setCursor,
    setCanLoadMore,
    resetList,
    setSessions,
    addSessions,
    setSessionsCursor,
    setCanLoadMoreSessions,
    resetSessions,
    removeSession,
    setCurrentSessionId,
    setDuplicateData,
    clearDuplicateData,
    setLoading,

    // Getters
    getUserById,
    getUsersCount,
    activeUsers
  }
})
