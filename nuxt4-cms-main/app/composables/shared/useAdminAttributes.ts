import { storeToRefs } from 'pinia'
import { type AttributeInput, createAttributeSchema } from '~~/shared/schemas/attribute'

export const useAdminAttributes = (type: string = 'content', permissionPath?: string | string[]) => {
    const store = useAttributeStore()
    const { list, loading, loaded, duplicateData, data, canLoadMore, pagination } = storeToRefs(store)
    const toast = useToast()
    const { t } = useI18n()
    const { syncAttributesMode } = useSystemConfig()

    // Default permission mapping
    const defaultPermission = type === 'item' ? '/products/attributes' : (type === 'content' ? '/content/attributes' : `/admin/${type}/attributes`)
    const { currentRights } = usePermission(permissionPath || defaultPermission)

    const schema = createAttributeSchema(t)

    const isLocalMode = computed(() => syncAttributesMode.value === 'local')

    const defaultAttribute: AttributeInput = {
        title: '',
        slug: '',
        type: type,
        values: [''],
        sort: 0,
        isDeleted: false
    }

    const getInitialFormData = (): AttributeInput => {
        if (duplicateData.value) {
            const data = {
                ...defaultAttribute,
                ...duplicateData.value,
                _id: undefined,
                title: duplicateData.value.title + ' (Copy)',
                slug: undefined,
                sort: 0,
                type: type // Ensure type is correct even if copied from another type (unlikely but safe)
            }
            store.clearDuplicateData()
            return JSON.parse(JSON.stringify(data))
        }
        return JSON.parse(JSON.stringify(defaultAttribute))
    }

    const fetchAttributes = async (force = false) => {
        // We still allow fetching to populate the cache if empty
        // In local mode, ensure we fetch if the list only contains local items
        if (!force && loaded.value && data.value.length > 0) {
            const hasRealItems = data.value.some(a => a._id && !a._id.toString().startsWith('local_'))
            if (hasRealItems) return
        }

        store.setLoading('options', true)
        try {
            const res = await $api<IApiResponse<Models.Attribute[]>>('/api/v1/admin/attributes/list', {
                method: 'POST',
                body: { limit: 100, type }
            })
            if (res?.data) {
                store.setAttributes(res.data)
            }
        } catch (e) {
            // Silent
        } finally {
            store.setLoading('options', false)
        }
    }

    const fetchList = async (params: any = {}, reset = false) => {
        // Ensure initial data is loaded in local mode IF we haven't loaded before
        if (isLocalMode.value && !loaded.value) {
            await fetchAttributes(true)
        }

        if (isLocalMode.value) {
            if (reset) {
                store.setCanLoadMore(false)
                store.setPagination({ cursor: null, limit: pagination.value.limit })
                // treatment list as filtered view of data
                if (type) {
                    const filtered = data.value.filter(a => a.type === type && ((a.isDeleted || false) === (params.isDeleted || false)))
                    store.setList(filtered)
                } else {
                    store.setList(data.value)
                }
            }
            return
        }

        if (loading.value.list && !reset) return
        if (!canLoadMore.value && !reset) return

        if (reset) {
            store.setPagination({ cursor: null, limit: pagination.value.limit })
            store.setCanLoadMore(true)
        }

        store.setLoading('list', true)
        try {
            const res = await $api<IApiResponse<Models.Attribute[]>>('/api/v1/admin/attributes/list', {
                method: 'POST',
                body: {
                    limit: pagination.value.limit,
                    cursor: pagination.value.cursor,
                    type, // Filter by type
                    ...params
                }
            })
            if (res?.data) {
                if (reset) {
                    store.setList(res.data)
                } else {
                    store.addList(res.data)
                }
                store.setPagination({ cursor: res.nextCursor, limit: pagination.value.limit })
                store.setCanLoadMore(!!res.nextCursor)
            }
        } catch (e: any) {
            // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
        } finally {
            store.setLoading('list', false)
        }
    }

    const fetchAttribute = async (id: string) => {
        if (isLocalMode.value) {
            return data.value.find(a => a._id === id)
        }

        store.setLoading('item', true)
        try {
            const res = await $api<IApiResponse<Models.Attribute>>(`/api/v1/admin/attributes/${id}`)
            return res.data
        } catch (e: any) {
            // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
        } finally {
            store.setLoading('item', false)
        }
    }

    const saveAttribute = async (payload: AttributeInput) => {
        const isNew = !payload._id
        if (isNew && !currentRights.value.create) {
            toast.add({ title: t('error.no_permission'), color: 'error' })
            return false
        }
        if (!isNew && !currentRights.value.edit) {
            toast.add({ title: t('error.no_permission'), color: 'error' })
            return false
        }

        store.setLoading('action', true)
        try {
            // Filter empty values
            const cleanValues = payload.values?.filter(v => v && v.trim()) || []

            if (isLocalMode.value) {
                const savedItem: Models.Attribute = {
                    ...JSON.parse(JSON.stringify(payload)),
                    _id: payload._id || `local_${Date.now()}`,
                    type,
                    values: cleanValues,
                    createdAt: (payload as any).createdAt || new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                }

                if (isNew) {
                    store.addAttributeToList(savedItem)
                    store.setAttributes([savedItem])
                } else {
                    store.updateAttributeItem(savedItem._id as string, savedItem)
                }

                toast.add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
                return true
            }

            const url = isNew ? '/api/v1/admin/attributes' : `/api/v1/admin/attributes/${payload._id}`
            const method = isNew ? 'POST' : 'PUT'

            const body = {
                ...payload,
                type,
                values: cleanValues
            }

            const res = await $api<IApiResponse<Models.Attribute>>(url, { method, body })
            const savedItem = res.data

            if (isNew) {
                store.addAttributeToList(savedItem)
                // Update cache
                store.setAttributes([savedItem])
            } else {
                store.updateAttributeItem(savedItem._id as string, savedItem)
            }

            toast.add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
            return true
        } catch (e: any) {
            // handled  toast.add({ title: t('common.error'), description: e.message, color: 'error' })
            return false
        } finally {
            store.setLoading('action', false)
        }
    }

    const saveSortAttribute = async (items: Models.Attribute[]) => {
        if (!currentRights.value.edit) {
            toast.add({ title: t('error.no_permission'), color: 'error' })
            return false
        }

        if (isLocalMode.value) {
            items.forEach((item, index) => {
                store.updateAttributeItem(item._id as string, { ...item, sort: index })
            })
            return true
        }

        const updates = items.map((item, index) => ({
            _id: item._id,
            sort: index
        }))

        try {
            await $api('/api/v1/admin/attributes/sort', {
                method: 'PUT',
                body: updates
            })
            return true
        } catch (e: any) {
            toast.add({ title: t('common.error'), description: e.message || 'Failed to update sort order', color: 'error' })
            return false
        }
    }

    const toggleTrashAttribute = async (ids: string[], isDeleted: boolean) => {
        if ((isDeleted && !currentRights.value.trash) || (!isDeleted && !(currentRights.value as any).trash)) {
            toast.add({ title: t('error.no_permission'), color: 'error' })
            return false
        }

        store.setLoading('action', true)
        try {
            if (isLocalMode.value) {
                ids.forEach(id => {
                    const item = data.value.find(a => a._id === id)
                    if (item) {
                        store.updateAttributeItem(id, {
                            ...item,
                            isDeleted,
                            deletedAt: isDeleted ? Date.now() : null as any
                        })
                    }
                })
                store.removeAttributes(ids)
                toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
                return true
            }

            await $api('/api/v1/admin/attributes', {
                method: 'PATCH',
                body: { ids, isDeleted }
            })
            store.removeAttributes(ids)
            toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
            return true
        } catch (e: any) {
            // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
            return false
        } finally {
            store.setLoading('action', false)
        }
    }

    const deleteAttribute = async (ids: string[]) => {
        if (!currentRights.value.delete) {
            toast.add({ title: t('error.no_permission'), color: 'error' })
            return false
        }
        store.setLoading('action', true)
        try {
            if (!isLocalMode.value) {
                await $api('/api/v1/admin/attributes', {
                    method: 'DELETE',
                    body: { ids }
                })
            }
            store.removeAttributes(ids)
            toast.add({ title: t('success.permanent'), color: 'success' })
            return true
        } catch (e: any) {
            // handledtoast.add({ title: t('common.error'), description: e.message, color: 'error' })
            return false
        } finally {
            store.setLoading('action', false)
        }
    }

    // --- Helper methods for InputAttributes (Search) ---
    const searchNames = async (query: string, limit = 20) => {
        if (isLocalMode.value) {
            const filtered = data.value.filter(a => a.type === type && (a.title.toLowerCase().includes(query.toLowerCase())))
            return filtered.slice(0, limit).map(a => a.title)
        }

        try {
            const res = await $api<IApiResponse<Models.Attribute[]>>('/api/v1/admin/attributes/list', {
                method: 'POST',
                body: {
                    fields: 'title slug values type',
                    q: query,
                    type, // Filter by type
                    limit
                }
            })
            if (res.data) {
                store.setAttributes(res.data)
                return res.data.map(a => a.title)
            }
            return []
        } catch (e) {
            return []
        }
    }

    const searchValues = async (attributeTitle: string, query: string) => {
        if (!attributeTitle) return []

        // Try to find in loaded data first
        let attr = data.value.find(a => a.title.toLowerCase() === attributeTitle.toLowerCase() && a.type === type)

        if (!attr && !isLocalMode.value) {
            try {
                const res = await $api<IApiResponse<Models.Attribute[]>>('/api/v1/admin/attributes/list', {
                    method: 'POST',
                    body: {
                        q: attributeTitle,
                        type,
                        limit: 1
                    }
                })
                if (res.data?.[0] && res.data[0].title.toLowerCase() === attributeTitle.toLowerCase()) {
                    attr = res.data[0]
                    store.setAttributes([attr])
                }
            } catch (e) {
                // Silent
            }
        }

        const values = attr?.values || []
        if (!query) return values
        return values.filter((v: string) => v.toLowerCase().includes(query.toLowerCase()))
    }

    const checkExist = async (criteria: { title?: string, excludeId?: string }) => {
        if (isLocalMode.value) {
            const exists = data.value.some(a =>
                a.type === type &&
                !a.isDeleted &&
                a._id !== criteria.excludeId &&
                a.title.toLowerCase() === criteria.title?.toLowerCase()
            )
            return { title: exists }
        }

        try {
            const res = await $api<IApiResponse<{ title: boolean }>>('/api/v1/admin/attributes/check', {
                method: 'POST',
                body: { ...criteria, type }
            })
            return res.data
        } catch (error) {
            console.error(error)
            return { title: false }
        }
    }

    const validate = async (opts: any): Promise<any[]> => {
        const errors: any[] = []
        const state = opts?.state || opts
        if (state?.title) {
            const exists = await checkExist({
                title: state.title,
                excludeId: state._id
            })

            if (exists?.title) {
                errors.push({
                    name: 'title',
                    message: t('error.exist_title')
                })
            }
        }
        return errors
    }

    return {
        list,
        loading,
        canLoadMore,
        duplicateData,
        schema,
        attributes: data,
        isLocalMode,

        getInitialFormData,
        fetchAttributes,
        fetchList,
        fetchAttribute,
        saveAttribute,
        saveSortAttribute,
        toggleTrashAttribute,
        deleteAttribute,

        // Custom Search
        searchNames,
        searchValues,

        checkExist,
        validate,

        setDuplicateData: store.setDuplicateData,
        clearDuplicateData: store.clearDuplicateData
    }
}
