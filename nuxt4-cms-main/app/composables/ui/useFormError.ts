export const useFormError = () => {
  const { t, te } = useI18n()
  const { contentLocales } = useContentLocale()
  const toast = useToast()

  const onError = (event: any, fieldLabels: Record<string, string> = {}) => {
    const groups: Record<string, string[]> = {}

    if (event.errors && Array.isArray(event.errors)) {
      event.errors.forEach((e: any) => {
        const path = e.path || e.name || ''
        const parts = path.split('.')
        const message = e.message
        let label = parts[0]

        if (parts.length === 2) {
          const [field, code] = parts
          const locale = contentLocales.value.find((l: any) => l.code === code)

          const labelKey = fieldLabels[field] || `common.${field}`
          const resolvedLabel = te(labelKey) ? t(labelKey) : field

          if (locale) {
            label = `${resolvedLabel} (${locale.label || code})`
          } else {
            label = resolvedLabel
          }
        } else {
          const field = parts[0]
          const labelKey = fieldLabels[field] || `common.${field}`
          label = te(labelKey) ? t(labelKey) : field
        }

        if (!groups[message]) {
          groups[message] = []
        }
        if (!groups[message].includes(label)) {
          groups[message].push(label)
        }
      })
    }

    const descriptions = Object.entries(groups).map(([msg, fields]) => {
      return `${msg}:\n${fields.join('.\n')}`
    })

    if (descriptions.length > 0) {
      toast.add({
        title: t('error.validation'),
        description: descriptions.join('.\n'),
        color: 'error',
        ui: { description: 'whitespace-pre-line' }
      })
    }
  }

  return {
    onError
  }
}
