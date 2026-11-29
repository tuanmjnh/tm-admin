export const useCompanyStore = defineStore('company', () => {
  const company = ref<Models.Company | null>(null)

  const loading = reactive({
    fetch: false,
    update: false
  })

  return {
    company,
    loading
  }
})
