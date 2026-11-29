export const useDuplicateData = () => {
  const { t } = useI18n()
  const toast = useToast()
  const duplicateState = useState<any | null>('duplicate-data-state', () => null)

  const formatDuplicateTitle = (title: Models.LocalizedString | string | undefined): any => {
    if (!title) return title
    if (typeof title === 'string') return `${title} (Copy)`
    // LocalizedString object
    const result = { ...title } as any
    Object.keys(result).forEach(lang => {
      if (result[lang] && typeof result[lang] === 'string') {
        result[lang] = `${result[lang]} (Copy)`
      }
    })
    return result
  }

  const setDuplicateData = (data: any) => {
    // Clone to remove Proxies and ensure clean state
    const cleanData = JSON.parse(JSON.stringify(data))

    // Always remove IDs if they exist in the root
    delete cleanData._id
    delete cleanData.id
    delete cleanData.createdAt
    delete cleanData.updatedAt

    duplicateState.value = cleanData
    toast.add({ title: t('success.data_copied'), color: 'info' })
  }

  const getDuplicateData = () => {
    return duplicateState.value
  }

  const clearDuplicateData = () => {
    duplicateState.value = null
  }

  return {
    duplicateState,
    setDuplicateData,
    getDuplicateData,
    clearDuplicateData,
    formatDuplicateTitle
  }
}
