import { createPayrollSchema } from '~~/shared/schemas/hr'

export const useAdminPayroll = () => {
  const { t } = useI18n()
  const schema = createPayrollSchema(t)
  const loading = ref({ list: false, action: false })
  const payrolls = ref<Models.Payroll[]>([])

  const fetchPayrolls = async (params: any = {}) => {
    loading.value.list = true
    try {
      const res = await $api<IApiResponse<Models.Payroll[]>>('/api/v1/admin/hr/payroll', { params })
      if (res.success) {
        payrolls.value = res.data
        return res
      }
    } finally {
      loading.value.list = false
    }
  }

  const updateStatus = async (id: string, status: 'pending' | 'paid') => {
    loading.value.action = true
    try {
      const res = await $api<IApiResponse<Models.Payroll>>(`/api/v1/admin/hr/payroll/${id}`, {
        method: 'PUT',
        body: { status }
      })
      if (res.success) {
        useToast().add({ title: useI18n().t('success.update') })
        return res.data
      }
    } finally {
      loading.value.action = false
    }
  }

  return {
    loading,
    payrolls,
    schema,
    fetchPayrolls,
    updateStatus
  }
}
