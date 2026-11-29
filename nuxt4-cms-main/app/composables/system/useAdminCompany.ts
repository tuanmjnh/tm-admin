import { createCompanySchema } from '~~/shared/schemas/company'

export const useAdminCompany = () => {
  const store = useCompanyStore()
  const toast = useToast()
  const { t } = useI18n()

  const { imageStorageMode } = useSystemConfig()
  const { initLocalizedField } = useContentLocale()
  const schema = createCompanySchema(t)

  const preparePayload = (data: any) => {
    const mode = imageStorageMode.value
    const payload = {
      ...data,
      logo: formatImage(data.logo, mode),
      favicon: formatImage(data.favicon, mode),
      banner: formatImage(data.banner, mode),
      gallery: Array.isArray(data.gallery) ? data.gallery.map((g: any) => ({
        url: g.url || (typeof g === 'string' ? g : ''),
        title: g.title || initLocalizedField(),
        excerpt: g.excerpt || initLocalizedField(),
        badge: g.badge || initLocalizedField(),
        link: g.link || '',
        sort: typeof g.sort === 'number' ? g.sort : 0
      })) : [],
      bankAccounts: Array.isArray(data.bankAccounts) ? data.bankAccounts.map((ba: any) => ({
        ...ba,
        qrCode: formatImage(ba.qrCode, mode)
      })) : []
    }

    if (payload.seo) {
      payload.seo = {
        ...payload.seo,
        image: formatImage(payload.seo.image, mode)
      }
    }

    return payload
  }

  const fetchCompany = async () => {
    store.loading.fetch = true
    try {
      const res = await $api<IApiResponse<Models.Company>>('/api/v1/admin/settings/company')
      store.company = res.data || null
    } catch (e: any) {
      // Global error handler usually catches this
    } finally {
      store.loading.fetch = false
    }
  }

  const updateCompany = async (payload: any) => {
    store.loading.update = true
    try {
      const submissionData = preparePayload(payload)
      const res = await $api<IApiResponse<Models.Company>>('/api/v1/admin/settings/company', {
        method: 'POST',
        body: submissionData
      })
      if (res.data) {
        store.company = res.data
      }
      toast.add({ title: t('success.update'), color: 'success' })
    } catch (e: any) {
      // Global error handler usually catches this
    } finally {
      store.loading.update = false
    }
  }

  return {
    schema,
    company: computed(() => store.company),
    loading: computed(() => store.loading),
    fetchCompany,
    updateCompany
  }
}
