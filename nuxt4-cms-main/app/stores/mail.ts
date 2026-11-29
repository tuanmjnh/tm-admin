import { defineStore } from 'pinia'

export const useMailStore = defineStore('mail', () => {
  // State
  const mails = ref<any[]>([])
  const mailCursor = ref<any>(null)
  const canLoadMore = ref(true)

  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Actions
  const setCursor = (cursor: any) => {
    mailCursor.value = cursor || null
    canLoadMore.value = !!cursor
  }

  const appendMails = (items: any[], reset = false) => {
    if (reset) {
      mails.value = items
    } else {
      const existingIds = new Set(mails.value.map(m => m.id))
      const newItems = items.filter(item => !existingIds.has(item.id))
      mails.value.push(...newItems)
    }
  }

  const removeMail = (id: string) => {
    mails.value = mails.value.filter(m => m.id !== id)
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  const resetState = () => {
    mails.value = []
    mailCursor.value = null
    canLoadMore.value = true
  }

  return {
    mails,
    mailCursor,
    canLoadMore,
    loading,

    setCursor,
    appendMails,
    removeMail,
    setLoading,
    resetState
  }
})
