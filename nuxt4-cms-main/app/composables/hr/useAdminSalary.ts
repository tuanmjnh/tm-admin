import { createSalaryConfigSchema } from '~~/shared/schemas/hr'

export const useAdminSalary = () => {
  const { t } = useI18n()
  const schema = createSalaryConfigSchema(t)
  const loading = ref({ item: false, action: false })
  const currentConfig = ref<Models.SalaryConfig | null>(null)

  const fetchSalaryConfig = async (userId: string) => {
    loading.value.item = true
    try {
      const res = await $api<IApiResponse<Models.SalaryConfig>>('/api/v1/admin/hr/salary', { params: { userId } })
      if (res.success) {
        currentConfig.value = res.data
        return res.data
      }
    } finally {
      loading.value.item = false
    }
  }

  const saveSalaryConfig = async (data: any) => {
    loading.value.action = true
    try {
      const res = await $api<IApiResponse<Models.SalaryConfig>>('/api/v1/admin/hr/salary', {
        method: 'POST',
        body: data
      })
      if (res.success) {
        useToast().add({ title: useI18n().t('success.save') })
        return res.data
      }
    } finally {
      loading.value.action = false
    }
  }

  return {
    loading,
    currentConfig,
    schema,
    fetchSalaryConfig,
    saveSalaryConfig
  }
}
