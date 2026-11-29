import { storeToRefs } from 'pinia'
import type { z } from 'zod'
import { createOptionSchema } from '~~/shared/schemas/option'
type OptionInput = z.infer<ReturnType<typeof createOptionSchema>>

export const useAdminOption = () => {
  const store = useOptionStore()
  const { options, pagination, loading, canLoadMore, option, optionSuggestions } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/products/options')

  const schema = createOptionSchema(t)

  const fetchList = async (params: any, reset = false) => {
    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) {
      store.setPagination({ cursor: null, limit: pagination.value.limit })
      store.setCanLoadMore(true)
    }

    store.setLoading('list', true)
    try {
      const res = await $api<IApiResponse<Models.Option[]>>('/api/v1/admin/products/options/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })

      if (res.data) {
        if (reset) {
          store.setOptions(res.data)
        } else {
          store.addOptions(res.data)
        }
        store.setPagination({ cursor: res.nextCursor, limit: pagination.value.limit })
        store.setCanLoadMore(!!res.nextCursor)
      }
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.setLoading('list', false)
    }
  }

  const fetchOption = async (id: string) => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<Models.Option>>(`/api/v1/admin/products/options/${id}`)
      store.setOption(res.data)
      return res.data
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return null
    } finally {
      store.setLoading('item', false)
    }
  }

  const createOption = async (payload: OptionInput) => {
    // if (!currentRights.value.create) ...
    store.setLoading('action', true)
    try {
      const res = await $api<IApiResponse<Models.Option>>('/api/v1/admin/products/options', {
        method: 'POST',
        body: payload
      })
      store.addOptions([res.data]) // Prepend?
      // Actually fetchList usually sorts by createdAt desc, so prepend is better if store handles it that way.
      // Store 'addOptions' implementation used 'push'. Let's trust list refresh or update store method logic.
      // If store lists newly created items, we might need unshift.

      toast.add({ title: t('success.create') })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const updateOption = async (id: string, payload: OptionInput) => {
    store.setLoading('action', true)
    try {
      const res = await $api<IApiResponse<Models.Option>>(`/api/v1/admin/products/options/${id}`, {
        method: 'PUT',
        body: payload
      })
      store.updateOptionItem(id, res.data)
      toast.add({ title: t('success.update') })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const deleteOption = async (ids: string[]) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/products/options', {
        method: 'DELETE',
        body: { ids }
      })
      store.removeOptions(ids)
      toast.add({ title: t('success.delete') })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const toggleTrashOption = async (ids: string[], isDeleted: boolean) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/products/options', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })
      store.removeOptions(ids)
      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const searchOptions = async (query: string, limit = 20): Promise<any[]> => {
    store.setLoading('options', true)
    try {
      const res = await $api<IApiResponse<Models.Option[]>>('/api/v1/admin/products/options/list', {
        method: 'POST',
        body: {
          q: query,
          limit
        }
      })
      if (res.data) {
        // Cache in store
        const currentOptions = [...options.value]
        res.data.forEach(newOpt => {
          let index = currentOptions.findIndex(o => o._id === newOpt._id)
          if (index === -1) {
            index = currentOptions.findIndex(o => o.title.toLowerCase() === newOpt.title.toLowerCase())
          }

          if (index !== -1) {
            currentOptions[index] = newOpt
          } else {
            currentOptions.push(newOpt)
          }
        })
        store.setOptions(currentOptions)

        // Return suggestions
        return res.data.map(o => ({
          label: o.title,
          code: o.code,
          values: o.values || []
        }))
      }
      return []
    } catch (e) {
      return []
    } finally {
      store.setLoading('options', false)
    }
  }

  return {
    options,
    loading,
    schema,
    option,
    pagination,
    optionSuggestions,

    fetchList,
    fetchOption,
    createOption,
    updateOption,
    deleteOption,
    toggleTrashOption,
    canLoadMore,
    searchOptions
  }
}
