<script setup lang="ts">
const { fetchSystemConfig, updateSystemConfig, fetchDefaultConfig } = useSystemConfig()
const { currencyList, formatCurrency } = useCurrency()
const toast = useToast()
const { t } = useI18n()
import * as locales from '@nuxt/ui/locale'
const allLocalesList = computed(() => Object.values(locales))
// Fetch configs
const { data, refresh, pending: isLoading } = await fetchSystemConfig()

// Local editable state
const editableConfigs = ref<any[]>([])

// Clone API data to local state
watch(() => data.value?.data, (val) => {
  if (val) editableConfigs.value = structuredClone(val)
}, { immediate: true })

// Auto-update currency display format based on selected currency
watch(() => {
  const financeItem = editableConfigs.value.find(i => i.key === 'finance_settings')
  return financeItem?.value?.default_currency
}, (newCurrencyCode) => {
  if (newCurrencyCode) {
    const financeItem = editableConfigs.value.find(i => i.key === 'finance_settings')
    if (financeItem) {
      const currency = currencyList.value.find(c => c.code === newCurrencyCode)
      if (currency) {
        if (currency.symbol) {
          financeItem.value.currency_display = 'symbol'
        } else {
          financeItem.value.currency_display = 'code'
        }
      }
    }
  }
})

// Computed display format options that react to currency changes
const displayFormatOptions = computed(() => {
  const financeItem = editableConfigs.value.find(i => i.key === 'finance_settings')
  const currentCurrency = currencyList.value.find(c => c.code === financeItem?.value?.default_currency)
  return [
    { label: t('common.symbol'), value: 'symbol', display: currentCurrency?.symbol || '₫' },
    { label: t('common.code'), value: 'code', display: financeItem?.value?.default_currency || 'VND' },
    { label: t('common.name'), value: 'name', display: currentCurrency?.name || 'Vietnamese Dong' }
  ]
})

// Date & Time utilities
const {
  dateSettings: dtSettings,
  formatDateTime: formatDT,
  getDateFormatOptions,
  getTimeFormatOptions,
  getDayOptions,
  getTimezones
} = useDateTime()

// Format preview for finance settings
const formatCurrencyPreview = (settings: any) => {
  if (!settings) return '0'
  try {
    return formatCurrency(1234567.89, {
      currency: settings.default_currency,
      display: settings.currency_display,
      thousandSeparator: settings.thousand_separator,
      decimalSeparator: settings.decimal_separator,
      decimalDigits: settings.decimal_digits
    })
  } catch (e) {
    return 'Invalid format'
  }
}

// Format preview for date settings
const formatDatePreview = (settings: any) => {
  if (!settings) return ''
  try {
    const now = new Date()
    return formatDT(now, `${settings.date_format} ${settings.time_format}`)
  } catch (e) {
    return 'Invalid format'
  }
}

// Structure configs & Groups definition
const configGroups = [
  { id: 'branding', label: 'Branding', icon: 'i-lucide-palette' },
  { id: 'system', label: 'System', icon: 'i-lucide-cpu' },
  { id: 'localization', label: 'Localization & Finance', icon: 'i-lucide-languages' },
  { id: 'mail', label: 'Email', icon: 'i-lucide-mail' },
  { id: 'security', label: 'Security', icon: 'i-lucide-shield-check' },
  { id: 'storage', label: 'Storage', icon: 'i-lucide-cloud' },
  { id: 'social', label: 'Social & Auth', icon: 'i-lucide-users-round' },
  { id: 'provider', label: 'Provider', icon: 'i-lucide-cloud' }
]

// Structure configs by group and subGroup
const groupedConfigs = computed(() => {
  const items = editableConfigs.value || []
  const groups: Record<string, Record<string, any[]>> = {}

  configGroups.forEach(g => {
    const groupItems = items.filter((i: any) => i.group === g.id)
    const subGroups: Record<string, any[]> = {}

    groupItems.forEach((i: any) => {
      const subKey = i.subGroup || 'General'
      if (!subGroups[subKey]) subGroups[subKey] = []
      subGroups[subKey].push(i)
    })

    // Sort items within each subGroup by sort field
    // Object.keys(subGroups).forEach(subKey => {
    //   subGroups[subKey].sort((a, b) => (a.sort || 0) - (b.sort || 0))
    // })

    // Sort subGroups by the sort order of the first item in each subGroup
    groups[g.id] = Object.fromEntries(
      Object.entries(subGroups).sort(([a, aItems], [b, bItems]) => {
        const aSort = aItems[0]?.sort || 0
        const bSort = bItems[0]?.sort || 0
        return aSort - bSort
      })
    )
  })

  // Handle 'other'
  const otherItems = items.filter((i: any) => !configGroups.some(g => g.id === i.group) && i.key !== 'db_seeded_v1')
  if (otherItems.length) {
    // Sort other items by sort field
    otherItems.sort((a: any, b: any) => (a.sort || 0) - (b.sort || 0))
    groups['other'] = { 'General': otherItems }
  }

  return groups
})

const urlModeOptions = computed(() => [
  { value: 'flat', label: 'Flat (e.g. /post-slug)' },
  { value: 'prefix', label: 'Prefix (e.g. /post/post-slug)' },
  { value: 'category', label: 'Category (e.g. /category/post-slug)' }
])

const enabledModulesOptions = computed(() => [
  { value: 'posts', label: t('content.posts') },
  { value: 'pages', label: t('content.pages') },
  { value: 'products', label: t('products.title') },
  { value: 'cart', label: t('commerce.cart') }
])

const paginationTypeOptions = computed(() => [
  { value: 'cursor', label: t('system.cursor_pagination') || 'Cursor-based (Next/Prev)' },
  { value: 'skip_limit', label: t('system.skip_limit_pagination') || 'Skip/Limit (Page Number)' }
])

const tabs = computed(() => {
  const list = configGroups.map(g => {
    let count = 0
    const groupItems = groupedConfigs.value[g.id]
    if (groupItems) {
      Object.values(groupItems).forEach(list => {
        count += list.length
      })
    }
    return {
      label: g.label,
      slot: g.id,
      icon: g.icon,
      count
    }
  }).filter(t => t.count > 0)

  const otherItems = groupedConfigs.value['other']?.['General']
  if (otherItems && otherItems.length) {
    list.push({
      label: 'Other',
      slot: 'other',
      icon: 'i-lucide-more-horizontal',
      count: otherItems.length
    })
  }

  return list
})

const updatingSubGroup = ref<Record<string, boolean>>({})

const updateSubGroup = async (subGroupName: string, items: any[]) => {
  if (updatingSubGroup.value[subGroupName]) return
  updatingSubGroup.value[subGroupName] = true

  try {
    await updateSystemConfig(items)
    await refresh()
  } finally {
    updatingSubGroup.value[subGroupName] = false
  }
}

// JSON Editor State
const isJsonEditorOpen = ref(false)
const editingJsonItem = ref<any>(null)
const tempJsonValue = ref<any>(null)

const openJsonEditor = (item: any) => {
  editingJsonItem.value = { ...item }
  tempJsonValue.value = item.value
  isJsonEditorOpen.value = true
}

const handleJsonChange = (val: any) => {
  tempJsonValue.value = val
}

const saveJson = async () => {
  if (editingJsonItem.value) {
    const found = editableConfigs.value?.find((i: any) => i.key === editingJsonItem.value.key)
    if (found) found.value = tempJsonValue.value
    isJsonEditorOpen.value = false
  }
}

// Restore Defaults State
const isRestoreModalOpen = ref(false)
const subGroupToRestore = ref('')
const itemsToRestore = ref<any[]>([])
const isLoadingDefaults = ref(false)
const defaultConfigs = ref<Record<string, any>>({})

const handleRestoreClick = (subGroupName: string, items: any[]) => {
  subGroupToRestore.value = subGroupName
  itemsToRestore.value = items
  isRestoreModalOpen.value = true
}

const confirmRestore = async () => {
  isLoadingDefaults.value = true
  try {
    // Fetch defaults if not already cached
    if (Object.keys(defaultConfigs.value).length === 0) {
      const defaults = await fetchDefaultConfig()
      if (defaults) defaultConfigs.value = defaults
    }

    if (defaultConfigs.value) {
      // Update local editableConfigs with default values
      itemsToRestore.value.forEach(item => {
        const defaultValue = defaultConfigs.value[item.key]
        if (defaultValue !== undefined) {
          item.value = structuredClone(defaultValue)
        }
      })

      toast.add({
        title: t('system.load_defaults'),
        description: t('system.load_defaults_help'),
        color: 'success'
      })
    }
  } finally {
    isLoadingDefaults.value = false
    isRestoreModalOpen.value = false
  }
}

// Update Confirmation State
const isUpdateModalOpen = ref(false)
const subGroupToUpdate = ref('')
const itemsToUpdate = ref<any[]>([])

const handleUpdateClick = (subGroupName: string, items: any[]) => {
  subGroupToUpdate.value = subGroupName
  itemsToUpdate.value = items
  isUpdateModalOpen.value = true
}

const confirmUpdate = async () => {
  if (subGroupToUpdate.value && itemsToUpdate.value.length) {
    await updateSubGroup(subGroupToUpdate.value, itemsToUpdate.value)
    isUpdateModalOpen.value = false
  }
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('system.config') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('system.config_desc', 'Manage global application settings') }}
          </div>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UButton icon="i-lucide-cloud-sync" variant="soft" :label="$t('common.refresh')" @click="() => refresh()"
          :loading="isLoading" class="hidden md:flex">
        </UButton>
      </div>
    </div>

    <div v-if="isLoading && !editableConfigs.length" class="space-y-4 p-4 sm:p-6">
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-96 w-full" />
    </div>

    <UTabs v-else :items="tabs" class="flex-1 flex flex-col min-h-0"
      :ui="{ list: 'px-4 sm:px-6 flex-nowrap overflow-x-auto scrollbar-hide shrink-0', trigger: 'flex-shrink-0', content: 'flex-1 flex flex-col min-h-0 overflow-hidden px-4 sm:px-6' }">
      <template v-for="tab in tabs" :key="tab.slot" #[tab.slot]>
        <div class="flex-1 min-h-0 overflow-y-auto mt-6 pb-20 space-y-12 p-1">
          <!-- Render each subGroup as a Card -->
          <div v-for="(items, subGroupName) in groupedConfigs[tab.slot]" :key="subGroupName" class="space-y-3">
            <UCard :ui="{ body: 'p-0 sm:p-0', header: 'px-6 py-3 dark:border-gray-800 bg-gray-100 dark:bg-gray-800' }">
              <template #header>
                <div class="flex items-start sm:items-center justify-between">
                  <div class="flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-2">
                    <div class="flex items-center gap-2">
                      <UIcon v-if="subGroupName === 'Google'" name="i-simple-icons-google" class="text-primary-500" />
                      <UIcon v-else-if="subGroupName === 'Cloudinary'" name="i-simple-icons-cloudinary"
                        class="text-primary-500" />
                      <h3 class="font-bold text-lg text-gray-900 dark:text-white capitalize">{{ subGroupName }}</h3>
                    </div>
                    <UBadge variant="subtle" size="sm" class="rounded-full">
                      {{ items.length }} {{ $t('common.options') }}
                    </UBadge>
                  </div>
                </div>
              </template>

              <div class="divide-y divide-gray-100 dark:divide-gray-800">
                <div v-for="item in items" :key="item.key"
                  class="px-6 py-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-start hover:bg-gray-200/30 dark:hover:bg-gray-800/20 transition-colors">
                  <div class="md:col-span-1">
                    <div class="flex items-center gap-2 mb-1">
                      <label :for="item.key" class="block text-sm font-semibold text-gray-900 dark:text-white">
                        {{ item.label || item.key }}
                      </label>
                      <!-- <UBadge v-if="item.isPublic" size="xs" color="info" variant="subtle"
                        class="rounded-full text-[10px] py-0 px-1.5 font-normal">
                        {{ $t('common.public') }}
                      </UBadge> -->
                      <!-- <UBadge v-else size="xs" color="secondary" variant="subtle"
                        class="rounded-full text-[10px] py-0 px-1.5 font-normal">
                        {{ $t('common.private') }}
                      </UBadge> -->
                      <UTooltip v-if="item.isPublic" :text="$t('common.public')">
                        <UIcon name="i-lucide-unlock" class="text-info" />
                      </UTooltip>
                      <UTooltip v-else :text="$t('common.private')">
                        <UIcon name="i-lucide-lock" class="text-secondary" />
                      </UTooltip>
                    </div>
                    <p class="text-xs text-gray-500 line-clamp-2" v-if="item.description || item.key">
                      {{ item.description || item.key }}
                    </p>
                  </div>

                  <div class="md:col-span-3">
                    <UFormField :name="item.key">
                      <!-- Switch (Boolean) -->
                      <div v-if="item.inputType === 'switch'" class="flex items-center gap-3 py-2">
                        <USwitch v-model="item.value" />
                        <span class="text-sm" :class="item.value ? 'text-primary-600' : 'text-gray-400'">
                          {{ item.value ? $t('common.active') : $t('common.inactive') }}
                        </span>
                      </div>

                      <!-- Password -->
                      <InputsInputPassword v-else-if="item.inputType === 'password'" v-model="item.value" class="w-full"
                        autocomplete="off" />

                      <!-- site_icon & site_favicon -->
                      <InputsInputIcon v-else-if="item.key === 'site_icon' || item.key === 'site_favicon'"
                        v-model="item.value" />

                      <!-- Generic Icon -->
                      <InputsInputIcon v-else-if="item.inputType === 'icon'" v-model="item.value" />

                      <!-- Textarea -->
                      <UTextarea v-else-if="item.inputType === 'textarea'" v-model="item.value" :autoresize="false"
                        class="w-full" autocomplete="off" />

                      <!-- Number -->
                      <UInput v-else-if="item.inputType === 'number'" type="number" v-model="item.value" class="w-full"
                        autocomplete="off" />

                      <!-- Content Locales -->
                      <div v-else-if="item.key === 'content_locales'" class="space-y-3">
                        <USelectMenu v-model="item.value" :items="allLocalesList" value-key="code" label-key="name"
                          multiple class="w-full" :placeholder="$t('common.select_languages')"
                          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                          <template #empty>{{ $t('common.no_data') }}</template>
                        </USelectMenu>
                      </div>

                      <!-- Finance Settings -->
                      <div v-else-if="item.key === 'finance_settings'" class="space-y-6">
                        <div
                          class="border border-gray-200 dark:border-gray-800 rounded-lg p-6 bg-gray-50/50 dark:bg-gray-900/10">
                          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
                            <!-- Currency Selection -->
                            <UFormField :label="$t('common.default_currency')">
                              <USelectMenu v-model="item.value.default_currency" :items="currencyList" value-key="code"
                                label-key="label" class="w-full"
                                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                                <template #empty>{{ $t('common.no_data') }}</template>
                              </USelectMenu>
                            </UFormField>

                            <!-- Display Format -->
                            <UFormField :label="$t('common.display_format')">
                              <USelectMenu v-model="item.value.currency_display" :items="displayFormatOptions"
                                label-key="label" value-key="value" class="w-full"
                                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                                <template #item="{ item }">
                                  <div class="flex items-center gap-2">
                                    <span class="text-sm">{{ item.label }}</span>
                                    <span class="text-xs text-gray-500">({{ item.display }})</span>
                                  </div>
                                </template>
                                <template #empty>{{ $t('common.no_data') }}</template>
                              </USelectMenu>
                            </UFormField>
                          </div>
                          <div class="grid grid-cols-1 md:grid-cols-3 gap-6 py-4">
                            <!-- Separators -->
                            <UFormField :label="$t('common.thousand_separator')" help="e.g. 1.000.000">
                              <UInput v-model="item.value.thousand_separator" maxlength="1" class="w-full" />
                            </UFormField>

                            <UFormField :label="$t('common.decimal_separator')" help="e.g. 0,50">
                              <UInput v-model="item.value.decimal_separator" maxlength="1" class="w-full" />
                            </UFormField>

                            <!-- Decimal Digits -->
                            <UFormField :label="$t('common.decimal_digits')" :help="$t('common.decimal_digits_help')">
                              <UInput v-model.number="item.value.decimal_digits" type="number" min="0" max="4"
                                class="w-full" />
                            </UFormField>
                          </div>
                          <!-- Preview -->
                          <div class="col-span-full pt-4 border-t border-gray-200 dark:border-gray-700">
                            <div class="flex items-center justify-between">
                              <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
                                {{ $t('common.preview') }}
                              </span>
                              <span class="text-md font-semibold text-primary-600 dark:text-primary-400">
                                {{ formatCurrencyPreview(item.value) }}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <!-- Date & Time Settings -->
                      <div v-else-if="item.key === 'date_settings'" class="space-y-6">
                        <div
                          class="border border-gray-200 dark:border-gray-800 rounded-lg p-6 bg-gray-50/50 dark:bg-gray-900/10">
                          <div class="grid grid-cols-1 md:grid-cols-3 gap-6 py-4">
                            <!-- Date Format -->
                            <UFormField :label="$t('common.date_format')">
                              <USelectMenu v-model="item.value.date_format" :items="getDateFormatOptions()"
                                value-key="value" label-key="label"
                                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                                class="w-full">
                                <template #empty>{{ $t('common.no_data') }}</template>
                              </USelectMenu>
                            </UFormField>

                            <!-- Time Format -->
                            <UFormField :label="$t('common.time_format')">
                              <USelectMenu v-model="item.value.time_format" :items="getTimeFormatOptions()"
                                value-key="value" label-key="label"
                                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                                class="w-full">
                                <template #empty>{{ $t('common.no_data') }}</template>
                              </USelectMenu>
                            </UFormField>

                            <!-- First Day of Week -->
                            <UFormField :label="$t('common.first_day_of_week')">
                              <USelectMenu v-model="item.value.first_day_of_week" :items="getDayOptions()"
                                value-key="value" label-key="label"
                                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                                class="w-full">
                                <template #empty>{{ $t('common.no_data') }}</template>
                              </USelectMenu>
                            </UFormField>
                          </div>
                          <div class="grid grid-cols-1 md:grid-cols-3 gap-6 py-4">
                            <!-- Timezone -->
                            <UFormField :label="$t('common.timezone')" class="col-span-2">
                              <USelectMenu v-model="item.value.timezone" :items="getTimezones()" value-key="value"
                                label-key="label" scroll-height="250" class="w-full"
                                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
                                <template #empty>{{ $t('common.no_data') }}</template>
                              </USelectMenu>
                            </UFormField>

                            <!-- Display Timezone -->
                            <USwitch v-model="item.value.display_timezone" :label="$t('common.display_timezone')"
                              :ui="{ root: 'flex items-center md:mt-6' }" class="flex w-full" />
                          </div>
                          <!-- Preview Date -->
                          <div class="col-span-full pt-4 border-t border-gray-200 dark:border-gray-700">
                            <div class="flex items-center justify-between">
                              <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
                                {{ $t('common.preview') }}
                              </span>
                              <span class="text-md font-semibold text-primary-600 dark:text-primary-400">
                                {{ formatDatePreview(item.value) }}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <!-- URL Mode Select -->
                      <div v-else-if="item.key === 'url_mode'" class="space-y-4 max-w-2xl">
                        <USelectMenu v-model="item.value"
                          :items="item.options?.map((o: any) => ({ ...o, label: $t(o.label, o.label) })) || []"
                          value-key="value" label-key="label"
                          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                          :placeholder="$t('common.select')" class="w-full">
                          <template #empty>{{ $t('common.no_data') }}</template>
                        </USelectMenu>
                        <div
                          class="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800 text-xs">
                          <table class="w-full text-left">
                            <thead class="text-gray-500 font-semibold border-b border-gray-200 dark:border-gray-700">
                              <tr>
                                <th class="pb-2">{{ $t('system.url_mode_table.mode') }}</th>
                                <th class="pb-2">SEO</th>
                                <th class="pb-2">{{ $t('system.url_mode_table.flexibility') }}</th>
                                <th class="pb-2">{{ $t('system.url_mode_table.complexity') }}</th>
                              </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-100 dark:divide-gray-800/50">
                              <tr>
                                <td class="py-2.5 font-medium">{{ $t('system.url_mode_flat') }} (Flat)</td>
                                <td class="py-2.5 text-gray-700 dark:text-gray-300">
                                  {{ $t('system.url_mode_table.average') }}
                                </td>
                                <td class="py-2.5 text-green-600 dark:text-green-500 font-medium">
                                  {{ $t('system.url_mode_table.high') }}
                                </td>
                                <td class="py-2.5 text-blue-600 dark:text-blue-500 font-medium">
                                  {{ $t('system.url_mode_table.low') }}
                                </td>
                              </tr>
                              <tr>
                                <td class="py-2.5 font-medium">{{ $t('system.url_mode_prefix') }} (Prefix)</td>
                                <td class="py-2.5 text-blue-600 dark:text-blue-500 font-medium">
                                  {{ $t('system.url_mode_table.good') }}
                                </td>
                                <td class="py-2.5 text-green-600 dark:text-green-500 font-medium">
                                  {{ $t('system.url_mode_table.very_high') }}
                                </td>
                                <td class="py-2.5 text-gray-700 dark:text-gray-300">
                                  {{ $t('system.url_mode_table.average') }}
                                </td>
                              </tr>
                              <tr>
                                <td class="py-2.5 font-medium">{{ $t('system.url_mode_category') }} (Category)</td>
                                <td class="py-2.5 text-green-600 dark:text-green-500 font-medium">
                                  {{ $t('system.url_mode_table.very_good') }}
                                </td>
                                <td class="py-2.5 text-blue-600 dark:text-blue-500 font-medium">
                                  {{ $t('system.url_mode_table.high') }}
                                </td>
                                <td class="py-2.5 text-red-600 dark:text-red-500 font-medium">
                                  {{ $t('system.url_mode_table.high') }}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <!-- Generic Select -->
                      <div v-else-if="item.inputType === 'select' || item.inputType === 'select_multiple'">
                        <USelectMenu v-model="item.value"
                          :items="item.options?.map((o: any) => ({ ...o, label: o.label.includes('.') ? $t(o.label) : o.label })) || []"
                          :multiple="item.inputType === 'select_multiple'" value-key="value" label-key="label"
                          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                          :placeholder="$t('common.select')" class="w-full">
                          <template #empty>{{ $t('common.no_data') }}</template>
                        </USelectMenu>
                      </div>

                      <!-- JSON (Fallback) -->
                      <div v-else-if="item.inputType === 'json'">
                        <UButton color="neutral" variant="subtle" icon="i-lucide-file-json"
                          :label="$t('common.config_data')" class="gap-2" @click="openJsonEditor(item)">
                        </UButton>
                      </div>

                      <!-- Text (Default) -->
                      <InputsInputFormat v-else v-model="item.value" class="w-full" autocomplete="off" />
                    </UFormField>
                  </div>
                </div>
              </div>
              <template #footer>
                <div class="flex items-center justify-between w-full">
                  <UButton :label="$t('system.load_defaults')" icon="i-lucide-rotate-ccw" variant="ghost"
                    color="warning" size="sm" @click="handleRestoreClick(subGroupName as string, items)" />
                  <UButton :label="$t('common.update')" icon="i-lucide-save" variant="soft" color="primary" size="sm"
                    :loading="updatingSubGroup[subGroupName as string]"
                    @click="handleUpdateClick(subGroupName as string, items)" />
                </div>
              </template>
            </UCard>
          </div>
        </div>
      </template>
    </UTabs>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="md:hidden absolute -bottom-1 left-0 right-0 z-50 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <UButton icon="i-lucide-cloud-sync" variant="soft" color="primary" :label="$t('common.refresh')"
      :loading="isLoading" block class="flex-1" @click="() => refresh()" />
  </div>

  <!-- JSON Editor Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="isJsonEditorOpen" :title="editingJsonItem?.title"
    :description="$t('common.edit_json_description')">
    <template #body>
      <div class="h-full flex flex-col">
        <LazyInputsJsonEditor v-if="editingJsonItem" :model-value="tempJsonValue"
          @update:model-value="(val) => handleJsonChange(val)" />
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="isJsonEditorOpen = false" />
      <UButton color="primary" variant="soft" :label="$t('common.save')" @click="saveJson" />
    </template>
  </LazyBaseResponsiveSlideover>

  <BaseConfirmModal v-model="isRestoreModalOpen" :title="$t('system.confirm_reset_config_title')"
    :description="$t('system.confirm_reset_config_desc')" color="warning" :confirm-label="$t(`confirm.title`)"
    :cancel-label="$t('common.cancel')" :loading="isLoadingDefaults" @confirm="confirmRestore" />

  <!-- Confirm Update Modal -->
  <BaseConfirmModal v-model="isUpdateModalOpen" :title="$t('system.confirm_update_title')"
    :description="$t('system.confirm_update_desc')" color="primary" :confirm-label="$t(`confirm.title`)"
    :cancel-label="$t('common.cancel')" :loading="updatingSubGroup[subGroupToUpdate]" @confirm="confirmUpdate" />
</template>
