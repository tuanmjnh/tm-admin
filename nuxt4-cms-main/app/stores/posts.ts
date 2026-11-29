import { defineStore } from 'pinia'

export const usePostStore = defineStore('posts', () => {
  // State
  const posts = ref<Models.Content[]>([])
  const postsCursor = ref<any>(null)
  const canLoadMore = ref(true)
  const duplicateData = ref<Models.Content | null>(null)

  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Actions
  const setCursor = (cursor: any) => {
    postsCursor.value = cursor
    if (!cursor) canLoadMore.value = false
    else canLoadMore.value = true
  }

  const appendPosts = (items: Models.Content[], reset = false) => {
    if (reset) {
      posts.value = items
    } else {
      const existingIds = new Set(posts.value.map(p => p._id))
      const newItems = items.filter(item => !existingIds.has(item._id))
      posts.value.push(...newItems)
    }
  }

  const prependPost = (item: Models.Content) => {
    posts.value.push(item)
  }

  const updatePost = (id: string, item: Models.Content) => {
    const index = posts.value.findIndex(p => p._id === id)
    if (index !== -1) {
      posts.value[index] = item
    }
  }

  const removePosts = (ids: string[]) => {
    posts.value = posts.value.filter(p => !ids.includes(p._id as string))
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  const setDuplicateData = (data: Models.Content) => {
    duplicateData.value = JSON.parse(JSON.stringify(data))
  }

  const clearDuplicateData = () => {
    duplicateData.value = null
  }

  const resetState = () => {
    posts.value = []
    postsCursor.value = null
    canLoadMore.value = true
  }

  return {
    posts,
    postsCursor,
    canLoadMore,
    loading,
    duplicateData,

    setCursor,
    appendPosts,
    prependPost,
    updatePost,
    removePosts,
    setLoading,
    setDuplicateData,
    clearDuplicateData,
    resetState
  }
})
