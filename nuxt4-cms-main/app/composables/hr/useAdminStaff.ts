import { createStaffProfileSchema } from '~~/shared/schemas/hr'

export const useAdminStaff = () => {
  const { t } = useI18n()
  const schema = createStaffProfileSchema(t)
  const loading = ref({ list: false, item: false, action: false })
  const staff = ref<Models.StaffProfile[]>([])
  const currentProfile = ref<Models.StaffProfile | null>(null)
  const canLoadMore = ref(true)
  const cursor = ref<string | null>(null)

  const fetchStaff = async (params: any = {}, isRefresh = false) => {
    if (loading.value.list && !isRefresh) return
    if (isRefresh) {
      staff.value = []
      cursor.value = null
      canLoadMore.value = true
    }

    if (!canLoadMore.value && !isRefresh) return

    loading.value.list = true
    try {
      const res = await $api<IApiResponse<Models.StaffProfile[]>>('/api/v1/admin/hr/staff', {
        params: {
          ...params,
          cursor: cursor.value
        }
      })
      if (res.success) {
        if (isRefresh) {
          staff.value = res.data
        } else {
          staff.value.push(...res.data)
        }
        cursor.value = (res as any).nextCursor || null
        canLoadMore.value = !!(res as any).nextCursor
        return res
      }
    } finally {
      loading.value.list = false
    }
  }

  const saveProfile = async (data: any) => {
    loading.value.action = true
    try {
      const isNew = !data._id
      const method = isNew ? 'POST' : 'PUT'
      const url = isNew ? '/api/v1/admin/hr/staff' : `/api/v1/admin/hr/staff/${data._id}`
      const res = await $api<IApiResponse<Models.StaffProfile>>(url, { method, body: data })
      if (res.success) {
        useToast().add({ title: t(isNew ? 'success.create' : 'success.update'), color: 'success' })
        return res.data
      }
    } finally {
      loading.value.action = false
    }
  }

  const toggleTrashStaff = async (ids: string[], isTrash: boolean) => {
    loading.value.action = true
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/admin/hr/staff', {
        method: 'PATCH',
        body: { ids, isDeleted: isTrash }
      })
      if (res.success) {
        useToast().add({
          title: isTrash ? t('success.delete') : t('success.restore'),
          color: 'success'
        })
        return res
      }
    } finally {
      loading.value.action = false
    }
  }

  const deleteStaff = async (ids: string[]) => {
    loading.value.action = true
    try {
      const res = await $api<IApiResponse<any>>('/api/v1/admin/hr/staff', {
        method: 'DELETE',
        body: { ids }
      })
      if (res.success) {
        useToast().add({
          title: t('success.permanent'),
          color: 'success'
        })
        return res
      }
    } finally {
      loading.value.action = false
    }
  }

  return {
    loading,
    staff,
    currentProfile,
    canLoadMore,
    schema,
    fetchStaff,
    saveProfile,
    toggleTrashStaff,
    deleteStaff
  }
}
