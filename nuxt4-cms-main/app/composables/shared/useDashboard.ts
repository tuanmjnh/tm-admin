export const useDashboard = () => {
  const isNotificationsSlideoverOpen = useState('notifications-slideover-open', () => false)
  const isDashboardSearchOpen = useState('dashboard-search-open', () => false)
  const isThemeCustomizerOpen = useState('isThemeCustomizerOpen', () => false)
  const isSettingsOpen = useState('isSettingsOpen', () => false)
  const { t } = useI18n()

  const toggleDashboardSearch = () => {
    isDashboardSearchOpen.value = !isDashboardSearchOpen.value
  }

  // Theme Constants
  const colors = [
    { label: 'Black', value: 'black' },
    { label: 'Red', value: 'red' },
    { label: 'Orange', value: 'orange' },
    { label: 'Amber', value: 'amber' },
    { label: 'Yellow', value: 'yellow' },
    { label: 'Lime', value: 'lime' },
    { label: 'Green', value: 'green' },
    { label: 'Emerald', value: 'emerald' },
    { label: 'Teal', value: 'teal' },
    { label: 'Cyan', value: 'cyan' },
    { label: 'Sky', value: 'sky' },
    { label: 'Blue', value: 'blue' },
    { label: 'Indigo', value: 'indigo' },
    { label: 'Violet', value: 'violet' },
    { label: 'Purple', value: 'purple' },
    { label: 'Fuchsia', value: 'fuchsia' },
    { label: 'Pink', value: 'pink' },
    { label: 'Rose', value: 'rose' }
  ]

  const grays = [
    { label: 'Slate', value: 'slate' },
    { label: 'Gray', value: 'gray' },
    { label: 'Zinc', value: 'zinc' },
    { label: 'Neutral', value: 'neutral' },
    { label: 'Stone', value: 'stone' }
  ]

  const radiuses = [0, 0.125, 0.25, 0.375, 0.5]
  const navbarTypes = ['Sidebar', 'Floating', 'Inset']
  const directions = ['LTR', 'RTL']

  // Theme State
  const appConfig = useAppConfig()
  const colorMode = useColorMode()

  const primary = useCookie<string>('theme-primary', { default: () => 'blue', maxAge: 31536000 })
  // const gray = useCookie<string>('theme-gray', { default: () => 'stone', maxAge: 31536000 })
  const radius = useCookie<number>('theme-radius', { default: () => 0.125, maxAge: 31536000 })
  const navbarType = useCookie<string>('theme-navbar-type', { default: () => 'Sidebar', maxAge: 31536000 })
  const direction = useCookie<string>('theme-direction', { default: () => 'LTR', maxAge: 31536000 })
  const editorType = useCookie<string>('theme-editor-type', { default: () => 'Tiptap', maxAge: 31536000 })
  const editMode = useCookie<string>('theme-edit-mode', { default: () => 'current', maxAge: 31536000 })
  const quickSyncOptions = useCookie<Record<string, any>>('quick-sync-options', {
    default: () => ({
      images: {
        banner: true,
        gallery: true
      },
      seo: {
        title: true,
        description: true,
        image: true
      },
      force: false
    }),
    maxAge: 31536000
  })

  const editorTypes = ['Tiptap', 'Tinymce']
  const editModes = ['current', 'new-tab']

  // Sync with appConfig
  watch(primary, (val) => {
    appConfig.ui.colors.primary = val
  }, { immediate: true })

  // watch(gray, (val) => {
  //   appConfig.ui.colors.gray = val
  // }, { immediate: true })

  watch(radius, (val) => {
    if (import.meta.client)
      document.documentElement.style.setProperty('--ui-radius', `${val}rem`)
  }, { immediate: true })

  watch(direction, (val) => {
    if (import.meta.client)
      document.documentElement.dir = val.toLowerCase()
  }, { immediate: true })

  // Theme (Color Mode)
  const theme = computed({
    get: () => colorMode.preference,
    set: (val) => { colorMode.preference = val }
  })

  const periodOptions = computed(() => [
    { label: t('common.last_7_days'), value: '7d' },
    { label: t('common.last_30_days'), value: '30d' },
    { label: t('common.last_year'), value: '1y' }
  ])

  return {
    // Dashboard
    isNotificationsSlideoverOpen,
    isDashboardSearchOpen,
    toggleDashboardSearch,
    periodOptions,

    // Theme
    isThemeCustomizerOpen,
    isSettingsOpen,
    primary,
    // gray,
    radius,
    navbarType,
    direction,
    theme,
    colors,
    grays,
    radiuses,
    navbarTypes,
    directions,
    editorType,
    editorTypes,
    editMode,
    editModes,
    quickSyncOptions
  }
}
