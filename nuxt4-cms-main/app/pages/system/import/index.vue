<script setup lang="ts">
const localePath = useLocalePath()
const router = useRouter()
const toast = useToast()
const { t } = useI18n()
const { contentLocale } = useContentLocale()

const {
  loading: isLoading,
  importTarget,
  sampleCsvHeaders,
  sampleCsvRows,
  sampleJsonData,
  priceTypes,
  currentColumns,
  templateUrl,
  loadTemplates,
  parseRawRows,
  submitImport,
  autoFixSlug,
  // New Destructured State/Methods
  importData,
  importSummary,
  importErrors,
  importType,
  file,
  googleSheetUrl,
  pastedText,
  jsonData,
  isGoogleConnected,
  processCsv,
  fetchGoogleSheet,
  processText,
  processJson,
  clearData
} = useAdminImport()

// --- Local UI State ---
const isRedirecting = ref(false)
const importResult = ref<any>(null)
const showErrorSlideover = ref(false)
const route = useRoute()

onMounted(() => {
  loadTemplates()
  if (route.query.target) {
    importTarget.value = route.query.target as string
  }
})

// --- Methods ---
const selectTarget = (key: string) => {
  importTarget.value = key
  clearData(true)
}

const handleMainAction = async () => {
  if (importType.value === 'google') await fetchGoogleSheet(googleSheetUrl.value, contentLocale.value)
  else if (importType.value === 'paste') await processText(pastedText.value, contentLocale.value)
  else if (importType.value === 'json') await processJson(jsonData.value, contentLocale.value)
}

// --- Import Submit ---
const onImportSubmit = async () => {
  if (!importData.value.length) return

  const res = await submitImport(importData.value, contentLocale.value)
  if (res?.success) {
    importResult.value = res
    isRedirecting.value = true

    // Auto redirect after 2s
    setTimeout(() => {
      const target = importTarget.value
      if (target === 'item_categories') router.push(localePath('/products/categories'))
      else if (target === 'items') router.push(localePath('/products/items'))
      else if (target === 'serials') router.push(localePath('/products/items'))
      else if (target === 'post_categories') router.push(localePath('/content/categories'))
      else if (target === 'posts') router.push(localePath('/content/posts'))
      else if (target === 'pages') router.push(localePath('/content/pages'))
      else router.push(localePath('/products/items'))
    }, 2000)
  }
}

// --- UI Helpers & Actions ---
const targets = [
  { key: 'item_categories', label: t('categories.product'), icon: 'i-lucide-layers' },
  { key: 'items', label: t('products.items'), icon: 'i-lucide-package' },
  { key: 'serials', label: t('products.serials'), icon: 'i-lucide-qr-code' },
  { key: 'post_categories', label: t('categories.content'), icon: 'i-lucide-folder-tree' },
  { key: 'posts', label: t('content.posts'), icon: 'i-lucide-file-text' },
  { key: 'pages', label: t('content.pages'), icon: 'i-lucide-file-code' }
]

const targetActions = computed(() => {
  const mainGroup = targets.map(cfg => ({
    label: cfg.label,
    icon: cfg.icon,
    color: importTarget.value === cfg.key ? 'primary' as const : 'neutral' as const,
    onSelect: () => selectTarget(cfg.key)
  }))

  const result: any[][] = [mainGroup]

  if (importTarget.value.includes('categories')) {
    result.push([
      {
        label: t('common.auto_fix_slug'),
        icon: autoFixSlug.value ? 'i-lucide-check-circle' : 'i-lucide-circle',
        color: autoFixSlug.value ? 'primary' as const : 'neutral' as const,
        onSelect: (e: Event) => {
          e.preventDefault()
          autoFixSlug.value = !autoFixSlug.value
        }
      }
    ])
  }
  return result
})

const currentTargetLabel = computed(() => targets.find(c => c.key === importTarget.value)?.label || t('products.items'))
const currentTargetIcon = computed(() => targets.find(c => c.key === importTarget.value)?.icon || 'i-lucide-list-filter')
const templateName = computed(() => `${importTarget.value}_import_template`)

// Template Actions
const templateActions = computed(() => {
  const result: any[][] = []
  const coreActions = []

  if (sampleCsvHeaders.value?.length) {
    coreActions.push({
      label: t('common.download_csv'),
      icon: 'i-lucide-file-spreadsheet',
      onSelect: () => exportToCsv(templateName.value, sampleCsvHeaders.value, sampleCsvRows.value || [])
    })
  }
  if (sampleJsonData.value?.length) {
    coreActions.push({
      label: t('common.download_json'),
      icon: 'i-lucide-file-json',
      onSelect: () => exportToJson(templateName.value, sampleJsonData.value)
    })
  }
  if (templateUrl.value) {
    coreActions.push({
      label: t('common.google_template'),
      icon: 'i-simple-icons-googlesheets',
      onSelect: () => window.open(templateUrl.value, '_blank')
    })
  }

  if (coreActions.length) result.push(coreActions)
  return result
})

const sourceSelectorRef = ref<any>(null)
const showConfirmModal = ref(false)
const confirmModalConfig = reactive({ title: '', description: '', color: 'neutral' as any })
const confirmAction = ref<() => void>(() => { })

const triggerConfirm = (type: 'remove' | 'change' | 'reset' | 'import') => {
  if (type === 'remove') {
    confirmModalConfig.title = t('common.confirm_remove_title')
    confirmModalConfig.description = t('common.confirm_remove_desc')
    confirmModalConfig.color = 'error'
    confirmAction.value = () => { clearData(); showConfirmModal.value = false }
  } else if (type === 'change') {
    confirmModalConfig.title = t('common.confirm_change_title')
    confirmModalConfig.description = t('common.confirm_change_desc')
    confirmModalConfig.color = 'warning'
    confirmAction.value = () => {
      if (importType.value === 'json') sourceSelectorRef.value?.triggerJsonUpload()
      else sourceSelectorRef.value?.triggerCsvUpload()
      showConfirmModal.value = false
    }
  } else if (type === 'reset') {
    confirmModalConfig.title = t('common.confirm_reset_title')
    confirmModalConfig.description = t('common.confirm_reset_desc')
    confirmModalConfig.color = 'error'
    confirmAction.value = () => { clearData(); showConfirmModal.value = false }
  } else if (type === 'import') {
    confirmModalConfig.title = t('common.confirm_import_title')
    confirmModalConfig.description = t('common.confirm_import_desc', [importData.value.length])
    confirmModalConfig.color = 'primary'
    confirmAction.value = () => {
      onImportSubmit()
      showConfirmModal.value = false
    }
  }
  showConfirmModal.value = true
}

const processActions = computed(() => {
  const actions: any[][] = []
  const currentGroup = []

  if (importType.value === 'google') {
    currentGroup.push({
      label: importData.value.length > 0 ? t('common.refresh_data') : t('common.load_sheet'),
      icon: importData.value.length > 0 ? 'i-lucide-refresh-cw' : 'i-lucide-cloud-download',
      onSelect: () => fetchGoogleSheet(googleSheetUrl.value, contentLocale.value),
      disabled: !googleSheetUrl.value || isLoading.value
    })
  } else if (importType.value === 'paste') {
    currentGroup.push({
      label: importData.value.length > 0 ? t('common.refresh_data') : t('common.process_data'),
      icon: importData.value.length > 0 ? 'i-lucide-refresh-cw' : 'i-lucide-play',
      onSelect: () => processText(pastedText.value, contentLocale.value),
      disabled: !pastedText.value || isLoading.value
    })
  } else if (importType.value === 'json') {
    currentGroup.push({
      label: importData.value.length > 0 ? t('common.refresh_data') : t('common.process_data'),
      icon: importData.value.length > 0 ? 'i-lucide-refresh-cw' : 'i-lucide-play',
      onSelect: () => processJson(jsonData.value, contentLocale.value),
      disabled: !jsonData.value || isLoading.value
    })
  } else if (file.value) {
    currentGroup.push({
      label: t('common.refresh_data'),
      icon: 'i-lucide-refresh-cw',
      onSelect: () => processCsv(file.value!, contentLocale.value),
      disabled: isLoading.value
    })
  }

  if (currentGroup.length > 0) actions.push(currentGroup)

  if (file.value || (importType.value === 'google' && importData.value.length > 0)) {
    const fileActions = []
    if (file.value) {
      fileActions.push({
        label: t('common.change_source'),
        icon: 'i-lucide-file-cog',
        onSelect: () => triggerConfirm('change')
      })
    }
    fileActions.push({
      label: t('common.remove_source'),
      icon: 'i-lucide-trash-2',
      onSelect: () => triggerConfirm('remove'),
      color: 'error'
    })
    actions.push(fileActions)
  }

  if (importData.value.length > 0) {
    actions.push([{
      label: t('common.clear_all'),
      icon: 'i-lucide-trash-2',
      onSelect: () => triggerConfirm('reset'),
      color: 'danger'
    }])
  }

  return actions
})

const totalActionsCount = computed(() => processActions.value.reduce((acc, group) => acc + group.length, 0))

const isMainActionDisabled = computed(() => {
  if (importType.value === 'google') return !googleSheetUrl.value
  if (importType.value === 'paste') return !pastedText.value
  if (importType.value === 'csv') return !file.value
  if (importType.value === 'json') {
    if (!jsonData.value) return true
    if (Array.isArray(jsonData.value)) return jsonData.value.length === 0
    return Object.keys(jsonData.value).length === 0
  }
  return false
})
</script>

<template>
  <!-- Success Redirect View -->
  <template v-if="isRedirecting">
    <div class="flex-1 flex flex-col items-center justify-center min-h-[500px] gap-8 p-6">
      <div class="relative flex items-center justify-center p-12">
        <div class="absolute inset-0 bg-primary-500/10 dark:bg-primary-400/5 rounded-full blur-3xl animate-pulse" />
        <UIcon name="i-lucide-loader-2" class="size-24 animate-spin text-primary-500/20" />
        <div class="absolute inset-0 flex items-center justify-center">
          <div
            class="size-14 bg-primary-500 rounded-full flex items-center justify-center shadow-2xl shadow-primary-500/50 animate-bounce">
            <UIcon name="i-lucide-check" class="size-8 text-white" />
          </div>
        </div>
      </div>

      <div class="text-center space-y-3 max-w-md">
        <h2 class="text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white">
          {{ $t('common.import_success') }}
        </h2>
        <div class="flex items-center justify-center gap-2 text-gray-500 font-semibold italic opacity-80 animate-pulse">
          <span>{{ $t('common.system_is_redirecting') }}</span>
          <div class="flex gap-1.5">
            <span class="size-1.5 bg-primary-400 rounded-full animate-bounce" />
            <span class="size-1.5 bg-primary-400 rounded-full animate-bounce [animation-delay:0.2s]" />
            <span class="size-1.5 bg-primary-400 rounded-full animate-bounce [animation-delay:0.4s]" />
          </div>
        </div>
      </div>

      <div class="w-full max-w-sm space-y-8 mt-4">
        <UProgress indeterminate color="primary" size="sm" class="shadow-sm shadow-primary-500/20" />

        <div v-if="importResult?.stats"
          class="bg-white dark:bg-gray-900/50 backdrop-blur-sm p-6 rounded-[2.5rem] border border-gray-100 dark:border-gray-800 flex justify-around shadow-2xl shadow-gray-200/50 dark:shadow-none">
          <div class="text-center">
            <div class="text-3xl font-black text-primary-600 mb-1">{{ importResult.stats.upserted }}</div>
            <div class="text-[10px] uppercase font-black tracking-[0.2em] opacity-30">{{ $t('common.create') }}</div>
          </div>
          <div class="w-px h-12 bg-gray-100 dark:bg-gray-800" />
          <div class="text-center">
            <div class="text-3xl font-black text-primary-600 mb-1">{{ importResult.stats.modified }}</div>
            <div class="text-[10px] uppercase font-black tracking-[0.2em] opacity-30">{{ $t('common.update') }}</div>
          </div>
        </div>
      </div>
    </div>
  </template>

  <template v-else>
    <!-- Header -->
    <div class="flex-1 flex flex-col min-h-0 relative h-full">
      <div
        class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 px-4 sm:px-6">
        <div class="flex flex-col gap-0.5">
          <div class="flex items-center gap-2">
            <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-left" size="sm" class="-ml-2"
              @click="router.back()" />
            <h1 class="text-xl font-bold tracking-tight text-gray-900 dark:text-white">
              {{ $t('common.import_data') }}
            </h1>

            <!-- Target Guide Info Popover -->
            <UPopover :content="{ side: 'bottom', align: 'start' }">
              <UButton color="warning" variant="ghost" icon="i-lucide-help-circle" size="xs"
                :title="$t('common.import_guide_title')" class="opacity-70 hover:opacity-100" />
              <template #content>
                <div class="p-4 max-w-sm sm:max-w-md space-y-3">
                  <div class="flex items-center gap-2 border-b border-gray-100 dark:border-gray-800 pb-2">
                    <UIcon :name="currentTargetIcon" class="size-5 text-primary" />
                    <span class="font-bold text-sm text-gray-900 dark:text-white">
                      {{ $t(`common.import_guide.${importTarget}.title`) }}
                    </span>
                  </div>
                  <p class="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                    {{ $t(`common.import_guide.${importTarget}.description`) }}
                  </p>

                  <div
                    class="bg-gray-50 dark:bg-gray-800/60 rounded-lg p-2.5 space-y-1.5 border border-gray-100 dark:border-gray-800">
                    <div class="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      {{ $t(`common.import_guide.${importTarget}.fields`) }}
                    </div>
                    <div class="flex flex-wrap gap-1">
                      <UBadge v-for="h in sampleCsvHeaders" :key="h" color="neutral" variant="subtle" size="xs"
                        class="font-mono text-[10px]">
                        {{ h }}
                      </UBadge>
                    </div>
                  </div>

                  <div v-if="importTarget.includes('categories')" class="space-y-2 text-xs">
                    <div class="flex items-start gap-1.5 text-primary-600 dark:text-primary-400">
                      <UIcon name="i-lucide-info" class="size-4 shrink-0 mt-0.5" />
                      <span>{{ $t(`common.import_guide.${importTarget}.pid_note`) }}</span>
                    </div>
                    <div class="flex items-start gap-1.5 text-gray-500">
                      <UIcon name="i-lucide-wand-sparkles" class="size-4 shrink-0 mt-0.5" />
                      <span>{{ $t(`common.import_guide.${importTarget}.auto_fix_slug`) }}</span>
                    </div>
                  </div>

                  <div v-else-if="importTarget === 'items'" class="space-y-2 text-xs text-gray-600 dark:text-gray-300">
                    <div class="flex items-start gap-1.5 text-primary-600 dark:text-primary-400">
                      <UIcon name="i-lucide-info" class="size-4 shrink-0 mt-0.5" />
                      <span>{{ $t('common.import_guide.items.categories_note') }}</span>
                    </div>
                    <div class="flex items-start gap-1.5 text-gray-500">
                      <UIcon name="i-lucide-layers" class="size-4 shrink-0 mt-0.5" />
                      <span>{{ $t('common.import_guide.items.variants_note') }}</span>
                    </div>
                  </div>

                  <div v-else-if="importTarget === 'posts'"
                    class="text-xs text-primary-600 dark:text-primary-400 flex items-start gap-1.5">
                    <UIcon name="i-lucide-info" class="size-4 shrink-0 mt-0.5" />
                    <span>{{ $t('common.import_guide.posts.categories_note') }}</span>
                  </div>

                  <div v-else-if="importTarget === 'pages'"
                    class="text-xs text-primary-600 dark:text-primary-400 flex items-start gap-1.5">
                    <UIcon name="i-lucide-info" class="size-4 shrink-0 mt-0.5" />
                    <span>{{ $t('common.import_guide.pages.parent_note') }}</span>
                  </div>

                  <div v-else-if="importTarget === 'serials'" class="text-xs text-gray-500 flex items-start gap-1.5">
                    <UIcon name="i-lucide-info" class="size-4 shrink-0 mt-0.5" />
                    <span>{{ $t('common.import_guide.serials.note') }}</span>
                  </div>
                </div>
              </template>
            </UPopover>
          </div>
          <div class="flex items-center gap-2 ml-6.5">
            <div class="text-[10px] font-extrabold uppercase tracking-widest text-primary shrink-0">
              {{ currentTargetLabel }}
            </div>
            <!-- Summary Description -->
            <div v-if="importData.length > 0 && importSummary"
              class="flex items-center gap-x-1 sm:gap-x-2 flex-wrap min-w-0 overflow-hidden">
              <span class="hidden sm:inline text-gray-300 dark:text-gray-700 mx-0.5 shrink-0">•</span>

              <!-- Source Name -->
              <div v-if="file || googleSheetUrl || importType"
                class="flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-primary-500 dark:text-primary-400 shrink-0 min-w-0 max-w-[100px] xs:max-w-[150px] sm:max-w-none">
                <UIcon
                  :name="file ? 'i-lucide-file-text' : (importType === 'google' ? 'i-simple-icons-googlesheets' : (importType === 'paste' ? 'i-lucide-clipboard-paste' : 'i-lucide-braces'))"
                  class="size-3 sm:size-3.5 opacity-70 shrink-0" />
                <span class="truncate">{{ file ? file.name : (importType === 'google' ? 'Google Sheet' :
                  (importType === 'paste' ? $t('common.clipboard') : 'JSON')) }}</span>
              </div>

              <span class="text-gray-200 dark:text-gray-800 shrink-0 mx-0.5">/</span>

              <div
                class="flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-gray-500 shrink-0">
                <UIcon name="i-lucide-package" class="size-3 sm:size-3.5 opacity-60 shrink-0" />
                <span>{{ importSummary.totalItems }}</span>
                <span class="hidden xs:inline">{{ importSummary.totalVariants > 0 ? $t('products.items') :
                  $t('common.records') }}</span>
              </div>

              <template v-if="importSummary.totalVariants > 0">
                <span class="text-gray-200 dark:text-gray-800 shrink-0 mx-0.5">/</span>
                <div
                  class="flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-gray-500 shrink-0">
                  <UIcon name="i-lucide-layers" class="size-3 sm:size-3.5 opacity-60 shrink-0" />
                  <span>{{ importSummary.totalVariants }}</span>
                  <span class="hidden xs:inline">{{ $t('products.variants') }}</span>
                </div>
              </template>

              <template v-if="importSummary.errorCount > 0 || importSummary.warningCount > 0">
                <span class="text-gray-200 dark:text-gray-800 shrink-0 mx-0.5">/</span>
                <div
                  class="flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors hover:underline underline-offset-4 shrink-0"
                  :class="importSummary.errorCount > 0 ? 'text-error-500 hover:text-error-600' : 'text-warning-500 hover:text-warning-600'"
                  @click="showErrorSlideover = true">
                  <UIcon :name="importSummary.errorCount > 0 ? 'i-lucide-alert-circle' : 'i-lucide-help-circle'"
                    class="size-3 sm:size-3.5" />
                  <span>
                    {{ importSummary.errorCount > 0 ? `${importSummary.errorCount}` :
                      `${importSummary.warningCount}` }}
                    <span class="hidden xs:inline">{{ importSummary.errorCount > 0 ? $t('common.errors') :
                      $t('common.warnings') }}</span>
                  </span>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- Main Content -->
      <div class="flex-1 flex flex-col min-h-0 pb-[72px]">
        <SystemImportSourceSelector ref="sourceSelectorRef" v-model="importType" v-model:file="file"
          v-model:google-sheet-url="googleSheetUrl" v-model:pasted-text="pastedText" v-model:json-data="jsonData"
          :is-loading="isLoading" :local-preview-data="importData" @process-csv="processCsv($event, contentLocale)"
          @process-json="processJson($event, contentLocale)" />

        <!-- Loading Skeleton -->
        <div v-if="isLoading && !importData.length" class="flex-1 min-h-0 flex flex-col px-4 sm:px-6 py-6">
          <div
            class="border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden flex-1 flex flex-col bg-white dark:bg-gray-900 shadow-sm">
            <div
              class="bg-gray-50/50 dark:bg-gray-800/50 h-12 border-b border-gray-200 dark:border-gray-800 flex items-center px-4 gap-6">
              <USkeleton v-for="i in 4" :key="i" class="h-4 w-24 sm:w-32" />
            </div>
            <div class="flex-1 p-4 space-y-6">
              <div v-for="i in 8" :key="i" class="flex items-center gap-6">
                <USkeleton class="h-4 w-4 rounded shrink-0" />
                <USkeleton class="h-4 w-32 sm:w-48" />
                <USkeleton class="h-4 w-full" />
                <div class="hidden md:flex gap-4 shrink-0">
                  <USkeleton class="h-4 w-20" />
                  <USkeleton class="h-4 w-20" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <SystemImportPreviewTable v-if="importData.length > 0" :data="importData" :columns="currentColumns"
          :price-types="priceTypes" :is-loading="isLoading" />
      </div>
    </div>

    <!-- Footer Actions -->
    <LazySharedAbsoluteFooter class="px-2 sm:px-6">
      <template #left>
        <div class="flex items-center gap-1 sm:gap-2">
          <!-- Target Selector -->
          <UDropdownMenu :items="targetActions" :content="{ side: 'top', align: 'start', sideOffset: 8 }">
            <UButton color="neutral" variant="ghost" class="opacity-70 hover:opacity-100" :label="currentTargetLabel"
              :trailing-icon="importTarget.includes('categories') && autoFixSlug ? undefined : 'i-lucide-chevron-up'"
              :ui="{ label: 'hidden md:flex' }">
              <template #leading>
                <div class="relative">
                  <UIcon :name="currentTargetIcon" class="size-4" />
                  <div v-if="importTarget.includes('categories') && autoFixSlug"
                    class="absolute -top-1 -right-1 size-2 bg-primary-500 rounded-full border border-white dark:border-gray-900" />
                </div>
              </template>
            </UButton>
          </UDropdownMenu>
          <div class="w-px h-4 bg-gray-200 dark:bg-gray-800 mx-1 hidden sm:block" />

          <!-- Template Download Tool -->
          <UDropdownMenu v-if="templateActions.length > 0" :items="templateActions"
            :content="{ side: 'top', align: 'start', sideOffset: 8 }">
            <UButton color="neutral" variant="ghost" icon="i-lucide-download" size="md"
              class="opacity-70 hover:opacity-100 p-2" :label="$t('common.download_template')"
              :ui="{ label: 'hidden md:flex' }" />
          </UDropdownMenu>

          <!-- Helpful hint -->
          <div v-if="importData.length > 0"
            class="hidden md:ml-2 lg:flex items-center gap-2 text-[10px] opacity-50 uppercase tracking-widest font-bold">
            <UIcon name="i-lucide-info" class="w-3 h-3" />
            <span>{{ $t('common.review_data') }}</span>
          </div>
        </div>
      </template>

      <template #right>
        <div class="flex items-center gap-2 sm:gap-4 flex-1 justify-end sm:flex-initial">
          <!-- Main Primary Action -->
          <UButton v-if="!importData.length" color="primary" icon="i-lucide-play" variant="soft"
            :label="importType === 'google' ? $t('common.load_sheet') : $t('common.process_data')" :loading="isLoading"
            :disabled="isMainActionDisabled" @click="handleMainAction" />

          <!-- Settings / Secondary Actions Dropdown -->
          <UDropdownMenu v-if="totalActionsCount > 1 || (importData.length > 0 && totalActionsCount > 0)"
            :items="processActions" :content="{ side: 'top', align: 'end', sideOffset: 8 }">
            <UButton color="neutral" variant="outline" icon="i-lucide-settings-2" :loading="isLoading" />
          </UDropdownMenu>

          <!-- Final Import Action -->
          <UButton v-if="importData.length > 0" color="primary" icon="i-lucide-check-circle" variant="soft"
            :loading="isLoading" :label="$t('common.import_data')" @click="triggerConfirm('import')" />
        </div>
      </template>
    </LazySharedAbsoluteFooter>
  </template>

  <SystemImportErrorSlideover v-model="showErrorSlideover" :errors="importErrors" />

  <LazyBaseConfirmModal v-model="showConfirmModal" :title="confirmModalConfig.title"
    :description="confirmModalConfig.description" :color="confirmModalConfig.color"
    :confirm-label="$t('common.confirm')" :cancel-label="$t('common.cancel')" @confirm="confirmAction()"
    @cancel="showConfirmModal = false" />
</template>
