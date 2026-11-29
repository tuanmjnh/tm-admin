<script setup lang="ts">
import { useDebounceFn, useClipboard } from '@vueuse/core'

const { currentRights } = usePermission('/commerce/quotations')
const { formatDate } = useDateTime()
const { formatCurrency } = useCurrency()
const localePath = useLocalePath()
const { getStatusOptions } = useAppStatus()
const { copy } = useClipboard()
const toast = useToast()
const { t } = useI18n()

const { setDuplicateData } = useDuplicateData()

const onCopy = (text: string) => {
  if (!text) return
  copy(text)
  toast.add({ title: t('common.copied'), icon: 'i-lucide-check-circle', color: 'success' })
}

const {
  quotations,
  loading,
  canLoadMore,
  fetchQuotations,
  confirmQuotation,
  cancelQuotation,
  convertToOrder
} = useAdminQuotation()

const filter = reactive({
  q: '',
  status: null as string | null
})

const sorting = ref([{ id: 'createdAt', desc: true }])
const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<any[]>([])
const showConfirmModal = ref(false)
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const actionType = ref<'cancel' | 'confirm'>('cancel')
const showQuotationDetail = ref(false)
const selectedQuotation = ref<any>(null)
const printTargetQuotation = ref<any>(null)

const { exportSingleQuotation, printDocument } = useQuotationExport()

const waitForMenuClose = () => new Promise<void>((resolve) => {
  const startedAt = Date.now()
  const check = () => {
    if (document.body.style.pointerEvents !== 'none' || Date.now() - startedAt > 600) resolve()
    else requestAnimationFrame(check)
  }
  requestAnimationFrame(check)
})

const handleRowPrint = async (item: any) => {
  printTargetQuotation.value = item
  await nextTick()
  await waitForMenuClose()
  printDocument(`index-row-print-${item._id}`, item.code)
}

const quotationStatusOptions = computed(() => [
  { label: t('common.all_status'), value: null },
  ...getStatusOptions('quotation_status')
])

const getSenderName = (sender: any) => sender?.name || sender?.username || '-'
const getSenderMeta = (sender: any) => {
  if (!sender) return ''
  if (sender.email) return sender.email
  if (sender.username && sender.name) return `@${sender.username}`
  return ''
}
const getChannelLabel = (channel?: string) => channel === 'portal'
  ? t('quotations.channel_portal')
  : t('quotations.channel_admin')

const confirmConfig = computed(() => {
  const type = actionType.value
  const count = itemsSelected.value?.length || 0
  const firstItem = itemsSelected.value?.[0]

  const configMap: Record<string, { color: string, icon: string }> = {
    confirm: { color: 'primary', icon: 'i-lucide-check-circle' },
    cancel: { color: 'error', icon: 'i-lucide-x-circle' }
  }

  const { color, icon } = configMap[type] || { color: 'neutral', icon: 'i-lucide-info' }

  return {
    title: t(`confirm.${type}_title`),
    description: count > 1
      ? t(`confirm.${type}_desc_count`, [count])
      : t(`confirm.${type}_desc_name`, [firstItem?.code || '']),
    confirmLabel: t(`confirm.${type}_action`),
    color: color as any,
    icon
  }
})

const handleSearch = useDebounceFn((search: string) => {
  filter.q = search
}, 500)

const fetchParams = computed(() => ({
  q: filter.q || undefined,
  status: filter.status || undefined,
  sort: sorting.value?.[0] ? { [sorting.value[0].id]: sorting.value[0].desc ? -1 : 1 } : undefined
}))

const initData = () => {
  fetchQuotations(fetchParams.value, true)
  itemsSelected.value = []
}

const onLoadMore = () => {
  if (canLoadMore.value && !loading.value.list) {
    fetchQuotations(fetchParams.value, false)
  }
}

const handleSort = (col: any) => {
  if (!col.sortable) return
  const currentSort = sorting.value.find(s => s.id === col.key)
  if (currentSort) {
    sorting.value = [{ id: col.key, desc: !currentSort.desc }]
  } else {
    sorting.value = [{ id: col.key, desc: true }]
  }
}

watch([filter, sorting], () => {
  initData()
}, { deep: true })

onMounted(() => {
  initData()
})

const confirmAction = (type: typeof actionType.value, items: any | any[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const handleBulkAction = (type: typeof actionType.value) => {
  if (!itemsSelected.value?.length) return
  confirmAction(type, itemsSelected.value)
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length || loading.value.action) return

  const type = actionType.value
  try {
    for (const item of itemsSelected.value) {
      if (type === 'confirm') {
        await confirmQuotation(item._id)
      } else if (type === 'cancel') {
        await cancelQuotation(item._id)
      }
    }
    showConfirmModal.value = false
    itemsSelected.value = []
    initData()
  } catch (error) {
  }
}

const openDetails = (item: any) => {
  selectedQuotation.value = item
  showQuotationDetail.value = true
}

const openHistory = (item: any) => {
  historyId.value = item._id
  showHistory.value = true
}

const onConvertToOrder = async (item: any) => {
  if (loading.value.action) return
  try {
    const res = await convertToOrder(item._id)
    if (res?.order) {
      initData()
      navigateTo(localePath('/commerce/orders'))
    }
  } catch (error) {
  }
}

const getDropdownItems = (item: any) => {
  const groups: any[][] = []

  const mainActions = [
    {
      label: t('common.details'),
      icon: 'i-lucide-eye',
      ui: { itemLeadingIcon: 'text-info' },
      onSelect: () => openDetails(item)
    },
    {
      label: t('common.edit'),
      icon: 'i-lucide-edit-3',
      ui: { itemLeadingIcon: 'text-primary' },
      onSelect: () => navigateTo(localePath(`/commerce/quotations/${item._id}`))
    },
    {
      label: t('common.copy_code'),
      icon: 'i-lucide-copy',
      ui: { itemLeadingIcon: 'text-success' },
      onSelect: () => onCopy(item.code || item._id)
    }
  ]

  if (currentRights.value.history) {
    mainActions.push({
      label: t('common.history'),
      icon: 'i-lucide-history',
      ui: { itemLeadingIcon: 'text-secondary' },
      onSelect: () => openHistory(item)
    })
  }

  if (currentRights.value.create) {
    mainActions.push({
      label: t('common.duplicate'),
      icon: 'i-lucide-copy-plus',
      ui: { itemLeadingIcon: 'text-primary' },
      onSelect: () => {
        setDuplicateData(item)
        navigateTo(localePath('/commerce/quotations/create'))
      }
    })
  }

  groups.push(mainActions)

  const statusActions: any[] = []

  if (currentRights.value.edit) {
    if (['quoted', 'revision_requested', 'submitted'].includes(item.status)) {
      statusActions.push({
        label: t('quotations.confirm_quote'),
        icon: 'i-lucide-check-circle',
        color: 'primary' as const,
        ui: { itemLeadingIcon: 'text-primary' },
        onSelect: () => confirmAction('confirm', item)
      })
    }

    if (item.status === 'confirmed' && !item.convertedOrderId) {
      statusActions.push({
        label: t('quotations.convert_to_order'),
        icon: 'i-lucide-shopping-cart',
        color: 'primary' as const,
        ui: { itemLeadingIcon: 'text-primary' },
        onSelect: () => onConvertToOrder(item)
      })
    }
  }

  if (currentRights.value.delete) {
    if (!['cancelled', 'converted'].includes(item.status)) {
      statusActions.push({
        label: t('quotations.cancel'),
        icon: 'i-lucide-x-circle',
        color: 'error' as const,
        ui: { itemLeadingIcon: 'text-error' },
        onSelect: () => confirmAction('cancel', item)
      })
    }
  }

  if (statusActions.length > 0) {
    groups.push(statusActions)
  }

  groups.push([
    {
      label: t('quotations.print_quote'),
      icon: 'i-lucide-printer',
      ui: { itemLeadingIcon: 'text-neutral' },
      onSelect: () => handleRowPrint(item)
    },
    {
      label: t('quotations.export_excel'),
      icon: 'i-lucide-file-spreadsheet',
      ui: { itemLeadingIcon: 'text-success' },
      onSelect: () => exportSingleQuotation(item, 'excel')
    },
    {
      label: t('quotations.export_csv'),
      icon: 'i-lucide-file-code',
      ui: { itemLeadingIcon: 'text-info' },
      onSelect: () => exportSingleQuotation(item, 'csv')
    },
    {
      label: t('quotations.export_json'),
      icon: 'i-lucide-braces',
      ui: { itemLeadingIcon: 'text-warning' },
      onSelect: () => exportSingleQuotation(item, 'json')
    }
  ])

  return groups
}

const columns = computed(() => [
  {
    key: 'code',
    label: t('quotations.code'),
    sortable: true,
    class: 'min-w-[150px]'
  },
  {
    key: 'customerId',
    label: t('quotations.customer'),
    sortable: false,
    class: 'min-w-[180px]'
  },
  {
    key: 'userId',
    label: t('quotations.sender_account'),
    sortable: false,
    class: 'min-w-[180px] hidden md:table-cell'
  },
  {
    key: 'totalAmount',
    label: t('quotations.total_amount'),
    sortable: true,
    class: 'w-36 text-right'
  },
  {
    key: 'status',
    label: t('quotations.status'),
    sortable: true,
    class: 'w-32'
  },
  {
    key: 'validUntil',
    label: t('quotations.valid_until'),
    sortable: true,
    class: 'w-28 hidden md:table-cell'
  },
  {
    key: 'createdAt',
    label: t('quotations.created_at'),
    sortable: true,
    class: 'w-28 hidden lg:table-cell'
  }
])
</script>

<template>
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('quotations.title') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('quotations.description') }}
          </div>
        </div>
      </div>
      <UPopover mode="hover">
        <UButton icon="i-lucide-info" color="info" variant="ghost" size="xs" />
        <template #content>
          <div class="p-4 w-80 space-y-3">
            <h4 class="font-medium text-sm border-b pb-2 mb-2">{{ $t('quotations.status_definitions') }}</h4>
            <div v-for="status in getStatusOptions('quotation_status')" :key="status.value" class="flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <UBadge :color="(status.color as any)" size="sm" variant="subtle">{{ status.label }}</UBadge>
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ status.value }}</span>
              </div>
              <p class="text-xs text-gray-500 dark:text-gray-400">{{ status.description }}</p>
            </div>
          </div>
        </template>
      </UPopover>
    </div>

    <div class="hidden md:flex gap-3">
      <template v-if="itemsSelected.length">
        <UChip v-if="currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x-circle" :label="$t('quotations.cancel')"
            @click="handleBulkAction('cancel')" />
        </UChip>
        <UChip v-if="currentRights.edit" :text="itemsSelected.length" color="primary" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="primary" variant="soft" icon="i-lucide-check-circle" :label="$t('common.confirm')"
            @click="handleBulkAction('confirm')" />
        </UChip>
      </template>
      <UButton v-if="currentRights.create" :to="localePath('/commerce/quotations/create')" icon="i-lucide-plus"
        variant="soft" :disabled="loading.list" :label="`${$t('common.create')}`" />
      <CommerceQuotationsExportActions :selected-quotations="itemsSelected.length ? itemsSelected : quotations"
        mode="batch" />
    </div>
  </div>

  <div class="flex items-center gap-2">
    <UInput :model-value="filter.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:model-value="handleSearch">
      <template v-if="filter.q?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="handleSearch('')" />
        </UTooltip>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-4 min-w-[280px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.status" :items="quotationStatusOptions" class="w-full" />
          </UFormField>
        </div>
      </template>
    </UPopover>

    <UFieldGroup class="hidden lg:flex shrink-0">
      <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="quotations" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-quotations-list-view-mode" selectable
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      @load-more="onLoadMore" @sort="handleSort" @click="openDetails">
      <template #code="{ item }">
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-sm font-bold text-primary hover:underline cursor-pointer font-mono truncate"
              @click="openDetails(item)">
              {{ item.code || item._id.slice(-8).toUpperCase() }}
            </span>
            <UBadge color="neutral" variant="subtle" size="xs">
              v{{ item.version || 1 }}
            </UBadge>
          </div>
          <span class="flex items-center gap-1 text-xs text-gray-400 shrink-0">
            [
            <UIcon name="i-lucide-package" class="size-3 text-secondary" />
            <span>{{ item.items?.length || 0 }}]</span>
          </span>
        </div>
      </template>

      <template #customerId="{ item }">
        <div class="flex items-center gap-2.5 min-w-0">
          <UAvatar :alt="item.customerId?.fullName || item.shippingAddress?.fullName || 'Customer'" size="sm"
            class="ring-1 ring-gray-100 dark:ring-gray-800 shrink-0" />
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-semibold truncate text-gray-900 dark:text-white">
              {{ item.customerId?.fullName || item.shippingAddress?.fullName || $t('common.unknown') }}
            </span>
            <span class="text-[9px] text-gray-400 font-mono truncate">
              {{ item.customerId?.phone || item.shippingAddress?.phone || item.customerId?.code || '' }}
            </span>
          </div>
        </div>
      </template>

      <template #userId="{ item }">
        <div v-if="item.userId" class="flex items-center gap-2.5 min-w-0">
          <UAvatar :alt="getSenderName(item.userId)" size="sm"
            class="ring-1 ring-gray-100 dark:ring-gray-800 shrink-0" />
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-semibold truncate text-gray-900 dark:text-white">
              {{ getSenderName(item.userId) }}
            </span>
            <span class="text-[9px] text-gray-400 font-mono truncate">
              {{ getSenderMeta(item.userId) || getChannelLabel(item.channel) }}
            </span>
          </div>
        </div>
        <span v-else class="text-xs text-gray-400">{{ getChannelLabel(item.channel) }}</span>
      </template>

      <template #totalAmount="{ item }">
        <div class="flex flex-col items-end">
          <span class="text-xs font-bold text-sky-600">
            {{ formatCurrency(item.totalAmount) }}
          </span>
          <span v-if="item.estimatedProfit !== undefined" class="text-[9px]"
            :class="(item.estimatedProfit || 0) >= 0 ? 'text-success' : 'text-error'">
            {{ (item.estimatedProfit || 0) >= 0 ? '+' : '' }}{{ formatCurrency(item.estimatedProfit || 0) }}
          </span>
        </div>
      </template>

      <template #status="{ item }">
        <LazySharedStatus type="quotation_status" :value="item.status" variant="subtle" size="sm" />
      </template>

      <template #validUntil="{ item }">
        <span class="text-xs text-gray-500">
          {{ item.validUntil ? formatDate(item.validUntil) : '-' }}
        </span>
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
      </template>

      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <template #item="{ item }">
        <div
          class="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:shadow-lg transition-all duration-300 group relative flex flex-col h-full cursor-pointer"
          @click="openDetails(item)">
          <div class="flex items-start justify-between mb-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <UAvatar :alt="item.customerId?.fullName || item.shippingAddress?.fullName || 'Customer'" size="md"
                class="ring-2 ring-gray-50 dark:ring-gray-800 group-hover:ring-primary-100 dark:group-hover:ring-primary-900 transition-all shrink-0" />
              <div class="flex flex-col min-w-0">
                <h3 class="text-sm font-bold text-gray-900 dark:text-white truncate">
                  {{ item.customerId?.fullName || item.shippingAddress?.fullName || $t('common.unknown') }}
                </h3>
                <div class="flex items-center gap-1.5 mt-0.5">
                  <span class="text-[10px] font-mono text-primary font-semibold truncate">
                    {{ item.code || item._id.slice(-8).toUpperCase() }}
                  </span>
                  <UBadge color="neutral" variant="subtle" size="xs">v{{ item.version || 1 }}</UBadge>
                </div>
              </div>
            </div>
            <LazySharedStatus type="quotation_status" :value="item.status" variant="subtle" size="xs" />
          </div>

          <div class="flex-1 space-y-2 py-2 border-y border-gray-50 dark:border-gray-800">
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tight text-[10px]">{{ $t('quotations.total_amount')
                }}</span>
              <span class="font-bold text-sky-600 text-sm">{{ formatCurrency(item.totalAmount) }}</span>
            </div>
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tight text-[10px]">{{ $t('quotations.estimated_profit')
                }}</span>
              <span class="font-semibold text-xs"
                :class="(item.estimatedProfit || 0) >= 0 ? 'text-success' : 'text-error'">
                {{ formatCurrency(item.estimatedProfit || 0) }}
              </span>
            </div>
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tight text-[10px]">{{ $t('quotations.sender_account')
                }}</span>
              <span class="flex items-center gap-1 min-w-0 text-[11px] font-medium text-gray-700 dark:text-gray-300">
                <UIcon name="i-lucide-user-round" class="size-3 text-primary shrink-0" />
                <span class="truncate">{{ getSenderName(item.userId) }}</span>
              </span>
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 text-[11px] text-gray-400">
            <span class="flex items-center gap-1">
              <UIcon name="i-lucide-package" class="size-3 text-secondary" />
              {{ item.items?.length || 0 }} {{ $t('quotations.items') }}
            </span>
            <span class="flex items-center gap-1">
              <UIcon name="i-lucide-calendar" class="size-3" />
              {{ formatDate(item.createdAt) }}
            </span>
          </div>
        </div>
      </template>

      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3 p-1">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="flex flex-col min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-sm font-bold text-primary hover:underline cursor-pointer font-mono truncate"
                    @click="openDetails(item)">
                    {{ item.code || item._id.slice(-8).toUpperCase() }}
                  </span>
                  <UBadge color="neutral" variant="subtle" size="xs">
                    v{{ item.version || 1 }}
                  </UBadge>
                </div>
                <div class="flex items-center gap-1 text-[10px] text-gray-500 truncate mt-0.5">
                  <span>{{ $t('quotations.customer') }}:</span>
                  <span class="font-medium text-gray-800 dark:text-gray-200 truncate">
                    {{ item.customerId?.fullName || item.shippingAddress?.fullName || $t('common.unknown') }}
                  </span>
                </div>
                <span v-if="item.customerId?.phone || item.shippingAddress?.phone"
                  class="text-[9px] text-gray-400 font-mono">
                  {{ item.customerId?.phone || item.shippingAddress?.phone }}
                </span>
                <div class="flex items-center gap-1 text-[10px] text-gray-500 truncate mt-0.5">
                  <UIcon name="i-lucide-user-round" class="size-3 text-primary shrink-0" />
                  <span>{{ $t('quotations.sender_account') }}:</span>
                  <span class="font-medium text-gray-800 dark:text-gray-200 truncate">
                    {{ getSenderName(item.userId) }}
                  </span>
                  <span v-if="item.userId?.email" class="text-gray-400 truncate">{{ item.userId.email }}</span>
                </div>
              </div>
            </div>
            <LazySharedStatus type="quotation_status" :value="item.status" variant="subtle" size="xs" />
          </div>

          <div class="flex justify-between items-center border-t border-gray-100 dark:border-gray-800 pt-2">
            <div class="flex flex-col">
              <span class="text-[10px] text-gray-400 uppercase tracking-tight">{{ $t('quotations.total_amount')
                }}</span>
              <span class="text-sm font-bold text-sky-600">{{ formatCurrency(item.totalAmount) }}</span>
            </div>
            <div class="flex flex-col items-end">
              <span class="text-[10px] text-gray-400 uppercase tracking-tight">{{ $t('quotations.estimated_profit')
                }}</span>
              <span class="text-xs font-semibold"
                :class="(item.estimatedProfit || 0) >= 0 ? 'text-success' : 'text-error'">
                {{ formatCurrency(item.estimatedProfit || 0) }}
              </span>
            </div>
          </div>

          <div
            class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 pt-1 border-t border-gray-50 dark:border-gray-800/50">
            <span class="flex items-center gap-1 text-[11px]">
              <UIcon name="i-lucide-package" class="size-3 text-secondary" />
              {{ item.items?.length || 0 }} {{ $t('quotations.items') }}
            </span>
            <span class="flex items-center gap-1 text-[11px] text-gray-400">
              <UIcon name="i-lucide-calendar" class="size-3" />
              {{ formatDate(item.createdAt) }}
            </span>
          </div>

          <div class="flex items-center justify-end gap-1.5 pt-1">
            <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-eye" :label="$t('common.details')"
              @click="openDetails(item)" />
            <UButton v-if="item.status === 'confirmed' && !item.convertedOrderId" size="xs" color="primary"
              variant="soft" icon="i-lucide-shopping-cart" :label="$t('quotations.convert_to_order')"
              @click="onConvertToOrder(item)" />
          </div>
        </div>
      </template>
    </LazyGridList>

    <div class="flex items-center justify-end gap-3 md:hidden pt-3">
      <template v-if="itemsSelected.length">
        <UChip v-if="currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x-circle" size="sm" :label="$t('quotations.cancel')"
            @click="handleBulkAction('cancel')" />
        </UChip>
        <UChip v-if="currentRights.edit" :text="itemsSelected.length" color="primary" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="primary" variant="soft" icon="i-lucide-check-circle" size="sm" :label="$t('common.confirm')"
            @click="handleBulkAction('confirm')" />
        </UChip>
      </template>
      <CommerceQuotationsExportActions :selected-quotations="itemsSelected.length ? itemsSelected : quotations"
        mode="batch" size="sm" />
      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft" :label="$t('common.create')"
        :to="localePath('/commerce/quotations/create')" :disabled="loading.list"
        class="w-full sm:w-auto justify-center" />
    </div>
  </div>

  <LazyBaseConfirmModal v-model="showConfirmModal" :title="confirmConfig.title" :description="confirmConfig.description"
    :cancel-label="$t('common.cancel')" :confirm-label="confirmConfig.confirmLabel" :color="confirmConfig.color"
    :icon="confirmConfig.icon" :loading="loading.action" @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/commerce/quotations/${historyId}/history`" />

  <LazyBaseResponsiveSlideover v-model="showQuotationDetail"
    :ui="{ content: 'sm:max-w-2xl', body: 'p-0 overflow-y-auto' }"
    :title="selectedQuotation ? `#${selectedQuotation.code || selectedQuotation._id.slice(-8).toUpperCase()}` : $t('quotations.title')"
    :description="$t('quotations.description')">
    <template #content>
      <LazyCommerceQuotationsDetails v-if="selectedQuotation" :quotation="selectedQuotation" is-slideover
        @close="showQuotationDetail = false" @updated="initData" />
    </template>
  </LazyBaseResponsiveSlideover>

  <div v-if="printTargetQuotation" class="hidden">
    <CommerceQuotationsPrintView :id="`index-row-print-${printTargetQuotation._id}`"
      :quotation="printTargetQuotation" />
  </div>
</template>
