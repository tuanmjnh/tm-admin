export const useDocumentTemplate = () => {
  const templates = useState<any[]>('document_templates_list', () => [])
  const currentTemplate = useState<any>('document_current_template', () => null)
  const loading = ref(false)
  const { t } = useI18n()
  const toast = useToast()
  const route = useRoute()
  const { user } = useAuth()

  const isCustomerScope = () => {
    const path = route.path
    return path === '/customer' || path.includes('/customer/') || user.value?.type === 'customer'
  }
  const templatesEndpoint = () => isCustomerScope()
    ? '/api/v1/customer/commerce/templates'
    : '/api/v1/admin/commerce/templates'

  const fetchTemplates = async (type: string = 'quotation') => {
    loading.value = true
    try {
      const res: any = await $fetch(templatesEndpoint(), {
        query: { type }
      })
      if (res?.success) {
        templates.value = res.data || []
        if (!currentTemplate.value && templates.value.length) {
          const defaultTpl = templates.value.find(t => t.isDefault) || templates.value[0]
          currentTemplate.value = JSON.parse(JSON.stringify(defaultTpl))
        }
      }
      return templates.value
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: err?.data?.message || err?.message,
        color: 'error'
      })
      return []
    } finally {
      loading.value = false
    }
  }

  const saveTemplate = async (templateData: any) => {
    loading.value = true
    try {
      const payload = { ...templateData }
      let res: any
      if (payload._id && String(payload._id).trim()) {
        const id = String(payload._id).trim()
        delete payload._id
        res = await $fetch(`/api/v1/admin/commerce/templates/${id}` as any, {
          method: 'PUT',
          body: payload
        })
      } else {
        delete payload._id
        res = await $fetch('/api/v1/admin/commerce/templates', {
          method: 'POST',
          body: payload
        })
      }
      if (res?.success) {
        toast.add({ title: t('common.saved'), color: 'success' })
        await fetchTemplates(templateData.type || 'quotation')
        currentTemplate.value = res.data
        return res.data
      }
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: err?.data?.message || err?.message,
        color: 'error'
      })
    } finally {
      loading.value = false
    }
  }

  const deleteTemplate = async (id: string) => {
    loading.value = true
    try {
      const res: any = await $fetch(`/api/v1/admin/commerce/templates/${id}` as any, {
        method: 'DELETE'
      })
      if (res?.success) {
        toast.add({ title: t('common.deleted'), color: 'success' })
        await fetchTemplates()
      }
    } catch (err: any) {
      toast.add({
        title: t('common.error'),
        description: err?.data?.message || err?.message,
        color: 'error'
      })
    } finally {
      loading.value = false
    }
  }

  return {
    templates,
    currentTemplate,
    loading,
    isCustomerScope,
    fetchTemplates,
    saveTemplate,
    deleteTemplate
  }
}
