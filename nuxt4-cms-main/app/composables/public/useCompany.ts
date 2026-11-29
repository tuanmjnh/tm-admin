export const useCompany = () => {
  const store = useCompanyStore()

  const fetchCompany = async () => {
    // If we already have data and are not force refreshing, maybe skip?
    // But for now, let's just fetch.
    // Use public endpoint
    try {
      const res = await $api<IApiResponse<Models.Company>>('/api/v1/public/company')
      if (res.success) {
        store.company = res.data
      }
    } catch (e: any) {
      console.error('Failed to fetch company info', e)
    }
  }

  return {
    company: computed(() => store.company),
    fetchCompany
  }
}
