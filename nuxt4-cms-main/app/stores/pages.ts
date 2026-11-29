import { defineStore } from 'pinia'

export const usePageStore = defineStore('pages', () => {
  // State
  const pages = ref<Models.Content[]>([])
  const duplicateData = ref<Models.Content | null>(null)

  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Tree Helpers
  const buildTree = (items: any[], parentId: string | null = null, linkParent = 'parent'): any[] => {
    return items
      .filter((item) => {
        const pid = typeof item[linkParent] === 'object' && item[linkParent] ? item[linkParent]._id : item[linkParent]
        return (pid || null) === parentId
      })
      .map((item) => ({
        ...item,
        children: buildTree(items, item._id, linkParent)
      }))
  }

  const pagesTree = computed(() => buildTree(pages.value))

  const flattenOptions = (tree: any[], level = 0): any[] => {
    let options: any[] = []
    const currentLocale = useNuxtApp().$i18n.locale.value as string

    for (const node of tree) {
      const title = node.title?.[currentLocale] || node.title?.en || 'Untitled'

      options.push({
        label: `${'— '.repeat(level)}${title}`,
        value: node._id
      })

      if (node.children?.length) {
        options.push(...flattenOptions(node.children, level + 1))
      }
    }
    return options
  }

  const pageParentOptions = computed(() => flattenOptions(pagesTree.value))

  // Actions
  const setPages = (items: Models.Content[]) => {
    pages.value = items
  }

  const addPage = (item: Models.Content) => {
    pages.value.push(item)
  }

  const updatePageInList = (id: string, item: Models.Content) => {
    const index = pages.value.findIndex(p => p._id === id)
    if (index !== -1) {
      pages.value[index] = item
    }
  }

  const removePages = (ids: string[]) => {
    pages.value = pages.value.filter(p => !ids.includes(p._id as string))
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

  return {
    pages,
    loading,
    duplicateData,
    pagesTree,
    pageParentOptions,

    setPages,
    addPage,
    updatePage: updatePageInList,
    removePages,
    setLoading,
    setDuplicateData,
    clearDuplicateData
  }
})
