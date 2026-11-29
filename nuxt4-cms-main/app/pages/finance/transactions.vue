<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const { transactions, loading, pagination, summary, filters, fetchTransactions, createTransaction } = useTransaction()
const { getOptionTitle, fetchOptions } = useSystemData()

const formRef = ref()
const categories = ref<any[]>([])

// debounced search
const debouncedFetch = useDebounceFn(() => {
  fetchTransactions()
}, 500)

watch(() => filters.keyword, () => {
  debouncedFetch()
})

watch([() => filters.type, () => filters.category, () => filters.source, () => filters.startDate, () => filters.endDate], () => {
  fetchTransactions()
}, { deep: true })

const loadMore = () => {
  if (transactions.value.length < pagination.total) {
    fetchTransactions(true)
  }
}

// Init
onMounted(async () => {
  fetchTransactions()
  categories.value = await fetchOptions('transaction_category')
})

// Columns
const columns = [
  { key: 'code', label: t('common.code'), class: 'w-39' },
  { key: 'createdBy', label: $t('common.created_by'), sortable: false, class: 'w-39' },
  { key: 'createdAt', label: t('common.date'), class: 'w-39' },
  { key: 'reference', label: t('finance.reference'), class: 'w-80' },
  { key: 'category', label: t('common.category'), class: 'w-80' },
  { key: 'type', label: t('finance.type'), class: 'w-25' },
  { key: 'amount', label: t('finance.amount'), class: 'w-50 text-right' }
]

const toast = useToast()
const copyRefCode = (code: string) => {
  if (!code) return
  navigator.clipboard.writeText(code)
  toast.add({ title: t('common.copied') || 'Copied', description: code, color: 'success' })
}

const handleOpenCreate = () => {
  isOpenCreate.value = true
}

const isOpenCreate = ref(false)
const isOpenDetails = ref(false)
const selectedItem = ref<any>(null)

const openDetails = (item: any) => {
  selectedItem.value = item
  isOpenDetails.value = true
}

const transactionOptions = computed(() => [
  { value: null, label: t('common.all') },
  { label: t('finance.income'), value: 'in' },
  { label: t('finance.expense'), value: 'out' }
])

const categoryOptions = computed(() => {
  const all = { value: null, label: t('common.all') }
  if (!categories.value) return [all]
  return [all,
    ...categories.value.map(c => ({
      label: getOptionTitle('transaction_category', c.code),
      value: c.code
    }))
  ]
})

const sourceOptions = computed(() => [
  { value: null, label: t('common.all') },
  { value: 'pos', label: t('finance.pos') },
  { value: 'portal', label: t('finance.portal') },
  { value: 'admin', label: t('finance.admin') },
  { value: 'import', label: t('finance.import') }
])

const handleCreate = async (data: any) => {
  const res = await createTransaction({ ...data })
  if (res) {
    isOpenCreate.value = false
    fetchTransactions()
  }
}

const submitForm = () => {
  formRef.value?.submit()
}

const getDropdownItems = (item: any) => {
  return [
    [
      {
        label: t('common.details'),
        icon: 'i-lucide-eye',
        ui: { itemLeadingIcon: 'text-info' },
        onSelect: () => { openDetails(item) }
      },
      {
        label: t('common.copy_code'),
        icon: 'i-lucide-copy',
        ui: { itemLeadingIcon: 'text-success' },
        onSelect: () => { copyRefCode(item.code) }
      },
      {
        label: t('finance.copy_ref_code') || 'Copy Ref Code',
        icon: 'i-lucide-copy-plus',
        ui: { itemLeadingIcon: 'text-primary' },
        onSelect: () => { copyRefCode(item.referenceCode) }
      }
    ]
  ]
}

const clearFilters = () => {
  filters.type = null
  filters.category = null
  filters.source = null
  filters.keyword = null
  filters.startDate = null
  filters.endDate = null
}
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('finance.ledger') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('finance.ledger_desc') }}
        </div>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <UButton icon="i-lucide-plus" color="primary" variant="soft" :label="$t('finance.create_transaction')"
        class="hidden md:flex" @click="handleOpenCreate" />
    </div>
  </div>

  <!-- Summary Section -->
  <div class="hidden sm:grid grid-cols-3 gap-3 px-0.5">
    <UCard :ui="{ body: 'p-3 sm:p-4' }">
      <div class="flex items-center gap-3">
        <div class="p-2 bg-emerald-50 dark:bg-emerald-900/30 rounded-lg text-emerald-600">
          <UIcon name="i-lucide-trending-up" class="flex size-5" />
        </div>
        <div>
          <p class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{{ $t('finance.income') }}</p>
          <p class="text-base font-black text-emerald-600 tabular-nums">{{ formatCurrency(summary.income) }}</p>
        </div>
      </div>
    </UCard>
    <UCard :ui="{ body: 'p-3 sm:p-4' }">
      <div class="flex items-center gap-3">
        <div class="p-2 bg-rose-50 dark:bg-rose-900/30 rounded-lg text-rose-600">
          <UIcon name="i-lucide-trending-down" class="flex size-5" />
        </div>
        <div>
          <p class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{{ $t('finance.expense') }}</p>
          <p class="text-base font-black text-rose-600 tabular-nums">{{ formatCurrency(summary.expense) }}</p>
        </div>
      </div>
    </UCard>
    <UCard :ui="{ body: 'p-3 sm:p-4' }">
      <div class="flex items-center gap-3">
        <div
          :class="['p-2 rounded-lg', summary.balance >= 0 ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600' : 'bg-amber-50 dark:bg-amber-900/30 text-amber-600']">
          <UIcon :name="summary.balance >= 0 ? 'i-lucide-wallet' : 'i-lucide-alert-circle'" class="flex size-5" />
        </div>
        <div>
          <p class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
            {{ $t('finance.balance') || 'Balance' }}
          </p>
          <p
            :class="['text-base font-black tabular-nums', summary.balance >= 0 ? 'text-primary-600' : 'text-amber-600']">
            {{ formatCurrency(summary.balance) }}
          </p>
        </div>
      </div>
    </UCard>
  </div>

  <!-- Mobile Summary (Single Row with Popover for large amounts) -->
  <div class="sm:hidden px-0.5">
    <UPopover mode="hover" :ui="{ content: 'p-3 w-[260px]' }">
      <UCard :ui="{ body: 'p-2.5' }">
        <div class="flex items-center justify-between divide-x divide-gray-100 dark:divide-gray-800">
          <div class="flex-1 flex flex-col items-center justify-center px-1 text-emerald-600 overflow-hidden">
            <div class="flex items-center gap-1 w-full justify-center">
              <UIcon name="i-lucide-trending-up" class="flex size-3" />
              <span class="text-[10px] font-black truncate">{{ formatCurrency(summary.income) }}</span>
            </div>
            <span class="text-[8px] text-gray-400 font-bold uppercase tracking-tight">{{ $t('finance.income') }}</span>
          </div>
          <div class="flex-1 flex flex-col items-center justify-center px-1 text-rose-600 overflow-hidden">
            <div class="flex items-center gap-1 w-full justify-center">
              <UIcon name="i-lucide-trending-down" class="flex size-3" />
              <span class="text-[10px] font-black truncate">{{ formatCurrency(summary.expense) }}</span>
            </div>
            <span class="text-[8px] text-gray-400 font-bold uppercase tracking-tight">{{ $t('finance.expense') }}</span>
          </div>
          <div
            :class="['flex-1 flex flex-col items-center justify-center px-1 overflow-hidden', summary.balance >= 0 ? 'text-primary-600' : 'text-amber-600']">
            <div class="flex items-center gap-1 w-full justify-center">
              <UIcon :name="summary.balance >= 0 ? 'i-lucide-wallet' : 'i-lucide-alert-circle'" class="flex size-3" />
              <span class="text-[10px] font-black truncate">{{ formatCurrency(summary.balance) }}</span>
            </div>
            <span class="text-[8px] text-gray-400 font-bold uppercase tracking-tight">{{ $t('finance.balance') }}</span>
          </div>
        </div>
      </UCard>
      <template #content>
        <div class="flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <span class="text-xs text-gray-500">{{ $t('finance.income') }}</span>
            <span class="text-sm font-bold text-emerald-600">{{ formatCurrency(summary.income) }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-xs text-gray-500">{{ $t('finance.expense') }}</span>
            <span class="text-sm font-bold text-rose-600">{{ formatCurrency(summary.expense) }}</span>
          </div>
          <div class="border-t border-gray-100 dark:border-gray-800 pt-2 flex items-center justify-between">
            <span class="text-xs font-bold">{{ $t('finance.balance') }}</span>
            <span :class="['text-sm font-black', summary.balance >= 0 ? 'text-primary-600' : 'text-amber-600']">
              {{ formatCurrency(summary.balance) }}
            </span>
          </div>
        </div>
      </template>
    </UPopover>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filters.keyword" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }">
      <template v-if="filters.keyword?.length" #trailing>
        <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
          @click="() => { filters.keyword = '' }" />
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('finance.type')" class="w-full">
            <USelect v-model="filters.type" :items="transactionOptions" class="w-full" />
          </UFormField>

          <UFormField :label="$t('common.category')" class="w-full">
            <USelect v-model="filters.category" :items="categoryOptions" class="w-full" />
          </UFormField>

          <UFormField :label="$t('finance.source')" class="w-full">
            <USelect v-model="filters.source" :items="sourceOptions" class="w-full" />
          </UFormField>

          <!-- <div class="grid grid-cols-2 gap-3"> -->
          <UFormField :label="$t('common.start_date')" class="w-full">
            <LazyInputsInputDate v-model="filters.startDate" class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.end_date')" class="w-full">
            <LazyInputsInputDate v-model="filters.endDate" class="w-full" />
          </UFormField>
          <!-- </div> -->

          <UButton color="neutral" variant="soft" block icon="i-lucide-rotate-ccw" @click="clearFilters">
            {{ $t('common.clear_filters') || 'Clear Filters' }}
          </UButton>
        </div>
      </template>
    </UPopover>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="transactions" :columns="columns" :loading="loading.list" :action-options="getDropdownItems"
      :can-load-more="transactions.length < pagination.total" @click="openDetails" @load-more="loadMore">
      <!-- Desktop Slots -->
      <template #code="{ item }">
        <div class="flex items-center gap-2 group">
          <span class="text-xs font-mono">{{ item.code }}</span>
          <UButton v-if="item.referenceCode" icon="i-lucide-copy" size="xs" color="neutral" variant="ghost"
            class="opacity-0 group-hover:opacity-100 transition-opacity" @click.stop="copyRefCode(item.code)" />
        </div>
      </template>

      <template #createdBy="{ item }">
        <div class="flex items-center gap-2">
          <UAvatar :src="item.createdBy?.profile?.avatar?.url"
            :alt="item.createdBy?.profile?.fullName || item.createdBy?.username || item.createdBy?.email" size="3xs" />
          <span class="text-sm font-semibold truncate">
            {{ item.createdBy?.profile?.fullName || item.createdBy?.username || item.createdBy?.email }}
          </span>
        </div>
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
      </template>

      <template #reference="{ item }">
        <div class="flex items-center gap-2 group">
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-medium truncate">
              {{ item.referenceCode || item.referenceId }}
            </span>
            <!-- <span class="text-xs text-gray-500">
              {{ item.referenceModel }}
              </span> -->
            <span class="text-xs text-gray-500">
              {{ getOptionTitle('transaction_category', item.category) }}
            </span>
          </div>
          <UButton v-if="item.referenceCode" icon="i-lucide-copy" size="xs" color="neutral" variant="ghost"
            class="opacity-0 group-hover:opacity-100 transition-opacity"
            @click.stop="copyRefCode(item.referenceCode)" />
        </div>
      </template>

      <template #category="{ item }">
        <div class="flex items-center gap-2">
          <span class="text-xs">{{ getOptionTitle('transaction_category', item.category) }}</span>
          <span class="text-[9px] text-gray-400 uppercase tracking-tighter">({{ item.source }})</span>
        </div>
      </template>

      <template #type="{ item }">
        <UBadge size="sm" :color="item.type === 'in' ? 'info' : 'error'" variant="soft">
          {{ item.type === 'in' ? $t('finance.income') : $t('finance.expense') }}
        </UBadge>
      </template>

      <template #amount="{ item }">
        <span :class="item.type === 'in' ? 'text-green-600' : 'text-red-600'" class="font-bold text-sm">
          {{ item.type === 'in' ? '+' : '-' }}{{ formatCurrency(item.amount) }}
        </span>
      </template>

      <template #actions="{ item }">
        <div class="flex items-center justify-end">
          <UDropdownMenu :items="getDropdownItems(item)">
            <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
          </UDropdownMenu>
        </div>
      </template>

      <!-- Mobile Slot -->
      <template #mobile-content="{ item }">
        <div class="flex justify-between items-start gap-3">
          <div class="flex flex-col gap-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-mono text-[10px] text-gray-400">{{ item.code }}</span>
              <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
            </div>
            <span class="font-bold text-sm truncate">{{ item.referenceCode || item.referenceId }}</span>
            <div class="flex items-center gap-2 flex-wrap">
              <UBadge size="xs" variant="outline" :color="item.type === 'in' ? 'success' : 'error'">
                {{ item.type === 'in' ? $t('finance.income') : $t('finance.expense') }}
              </UBadge>
              <UBadge size="xs" variant="soft" color="neutral">
                {{ getOptionTitle('transaction_category', item.category) }}
              </UBadge>
              <span class="text-[10px] text-gray-400 uppercase tracking-tighter">{{ item.source }}</span>
            </div>
          </div>
          <div class="flex flex-col items-end gap-1 shrink-0">
            <span :class="item.type === 'in' ? 'text-green-600' : 'text-red-600'" class="font-bold text-base">
              {{ item.type === 'in' ? '+' : '-' }}{{ formatCurrency(item.amount) }}
            </span>
            <UButton variant="ghost" icon="i-lucide-eye" size="xs" color="neutral" />
          </div>
        </div>
      </template>

      <template #swipe-actions="{ item, close }">
        <UButton color="primary" variant="soft" square icon="i-lucide-eye" class="h-full rounded-none"
          @click="() => { openDetails(item); close() }" />
        <UButton color="neutral" variant="soft" square icon="i-lucide-copy" class="h-full rounded-none"
          @click="() => { copyRefCode(item.code); close() }" />
      </template>
      <template #last-item>
        <div class="pb-16 md:pb-12" />
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-3">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-2 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="!loading.list">{{ transactions.length || 0 }} {{ $t('common.records') }}</span>
      <USkeleton v-else class="h-4 w-12" />
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.scroll_load') }}</span>
      </div>
      <div v-else-if="transactions.length >= pagination.total"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-2">
      <div v-if="pagination.total > pagination.limit" class="hidden sm:block">
        <UPagination v-model="pagination.page" :page-count="pagination.limit" :total="pagination.total"
          @change="fetchTransactions" size="xs" />
      </div>
      <UButton icon="i-lucide-plus" variant="soft" color="primary" :label="$t('finance.create_transaction')"
        @click="handleOpenCreate" :disabled="loading.list" class="w-full sm:w-auto justify-center px-6 md:hidden" />
    </div>
  </div>

  <!-- Create Modal (Simplified) -->
  <LazyBaseResponsiveModal v-model="isOpenCreate" :loading="loading.create" :title="$t('finance.create_transaction')">
    <template #body>
      <FinanceTransactionForm ref="formRef" @submit="handleCreate" />
    </template>
    <template #footer>
      <UButton color="primary" variant="soft" :label="$t('common.create')" :loading="loading.create"
        @click="submitForm" />
    </template>
  </LazyBaseResponsiveModal>

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="isOpenDetails" :title="$t('common.details')">
    <template #body>
      <LazyFinanceTransactionDetails v-if="selectedItem" :transaction="selectedItem" />
    </template>
    <template #footer>
      <UButton color="neutral" variant="ghost" :label="$t('common.close')" @click="() => { isOpenDetails = false }" />
    </template>
  </LazyBaseResponsiveSlideover>
</template>
