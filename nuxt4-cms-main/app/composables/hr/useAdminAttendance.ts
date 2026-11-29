import { createAttendanceSchema } from '~~/shared/schemas/hr'

export const useAdminAttendance = () => {
  const { t } = useI18n()
  const schema = createAttendanceSchema(t)
  const loading = ref({ list: false, item: false, action: false })
  const attendances = ref<Models.Attendance[]>([])

  const fetchAttendances = async (params: any = {}) => {
    loading.value.list = true
    try {
      const res = await $api<IApiResponse<Models.Attendance[]>>('/api/v1/admin/hr/attendance', { params })
      if (res.success) {
        attendances.value = res.data
        return res
      }
    } finally {
      loading.value.list = false
    }
  }

  const saveAttendance = async (data: any) => {
    loading.value.action = true
    try {
      const method = data._id ? 'PUT' : 'POST'
      const url = data._id ? `/api/v1/admin/hr/attendance/${data._id}` : '/api/v1/admin/hr/attendance'
      const res = await $api<IApiResponse<Models.Attendance>>(url, { method, body: data })
      if (res.success) {
        useToast().add({ title: t('success.save') })
        return res.data
      }
    } finally {
      loading.value.action = false
    }
  }

  return {
    loading,
    attendances,
    schema,
    fetchAttendances,
    saveAttendance
  }
}
