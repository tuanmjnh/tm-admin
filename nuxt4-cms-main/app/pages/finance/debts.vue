<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

const { t } = useI18n()

const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()

const {
  dashboardStats,
  debtDetails,
  partnerTransactions,
  nextCursors,
  loading,
  fetchDebtDetails,
  fetchDashboardStats
} = useFinanceReport()

const toast = useToast()
const isOpenShortcuts = ref(false)
const shortcuts = [
  { label: t('finance.create_income'), icon: 'i-lucide-plus-circle', color: 'primary' as const, description: t('finance.income_desc') || 'Record new money in', to: '/finance/transactions?type=in' },
  { label: t('finance.create_expense'), icon: 'i-lucide-minus-circle', color: 'error' as const, description: t('finance.expense_desc') || 'Record new money out', to: '/finance/transactions?type=out' },
  { label: t('finance.ledger'), icon: 'i-lucide-book-text', color: 'neutral' as const, description: t('finance.ledger_desc') || 'View all transactions', to: '/finance/transactions' },
  { label: t('finance.reports'), icon: 'i-lucide-bar-chart-3', color: 'neutral' as const, description: t('finance.reports_desc') || 'Financial analytics', to: '/finance/reports' }
]

const partnerType = ref<'Customer' | 'Supplier'>('Customer')
const keyword = ref('')
const isCustomer = computed(() => partnerType.value === 'Customer')

const fetchDebts = (loadMore = false) => {
  fetchDebtDetails({
    partnerType: partnerType.value,
    keyword: keyword.value,
    loadMore,
    ignoreDate: true
  })
}

onMounted(() => {
  fetchDebts()
  fetchDashboardStats({ ignoreDate: true })
})

// Watchers for filters
watch(partnerType, () => {
  fetchDebts()
  fetchDashboardStats({ ignoreDate: true })
})

const debouncedSearch = useDebounceFn(() => {
  fetchDebts()
}, 500)

watch(keyword, () => {
  debouncedSearch()
})

// Settlement & Ledger Logic
const { createTransaction } = useTransaction()
const formRef = ref()
const isOpenPayment = ref(false)
const isOpenLedger = ref(false)
const selectedPartnerData = ref<any>(null)
const selectedPartner = ref<{ id: string, name: string } | null>(null)
const currentPartnerDebt = computed(() => {
  if (!selectedPartner.value) return 0
  const partner = debtDetails.value.find(d => d.partnerId.toString() === selectedPartner.value?.id)
  return partner ? partner.debt : 0
})

const openPaymentModal = (item: any) => {
  selectedPartnerData.value = {
    partnerId: (item.partnerId || '').toString(),
    partnerType: partnerType.value,
    amount: Math.abs(item.debt || 0),
    type: partnerType.value === 'Customer' ? 'in' : 'out',
    category: partnerType.value === 'Customer' ? 'debt_collection' : 'debt_payment',
    method: 'cash',
    referenceModel: partnerType.value === 'Customer' ? 'Order' : 'PurchaseOrder',
    referenceCode: item.lastOrderCode || '',
    referenceId: (item.lastOrderId || '').toString(),
    partnerName: item.partnerName || '',
    partnerAvatar: item.partnerAvatar || '',
    note: t('finance.debt_settlement_for', { name: item.partnerName, code: item.lastOrderCode || '' }) ||
      `Debt settlement for ${item.partnerName} (${item.lastOrderCode})`
  }
  isOpenPayment.value = true
}

const handlePaymentSubmit = async (data: any) => {
  const res = await createTransaction(data)
  if (res) {
    isOpenPayment.value = false
    fetchDebts()
  }
}

const handleItemClick = (item: any) => {
  selectedPartner.value = { id: item.partnerId.toString(), name: item.partnerName }
  isOpenLedger.value = true
}

const kpiCards = computed(() => {
  const stats = dashboardStats.value

  return [
    {
      label: isCustomer.value ? t('finance.total_receivables') : t('finance.total_payables'),
      value: isCustomer.value ? (stats.receivables || 0) : (stats.payables || 0),
      color: isCustomer.value ? 'text-primary' : 'text-red-500',
      icon: isCustomer.value ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'
    },
    // {
    //   label: isCustomer.value ? t('finance.active_debtors') : t('finance.active_creditors'),
    //   value: isCustomer.value ? (stats.receivablesCount || 0) : (stats.payablesCount || 0),

    //   color: 'text-orange-500',
    //   icon: 'i-lucide-users-2'
    // },
    {
      label: t('finance.net_debt_balance'),
      value: (stats.receivables || 0) - (stats.payables || 0),
      color: 'text-indigo-500',
      icon: 'i-lucide-scale'
    }
  ]
})

const debtColumns = [
  { key: 'partnerName', label: t('common.name'), class: 'min-w-[200px]' },
  { key: 'totalBought', label: t('finance.total_bought'), class: 'text-right' },
  { key: 'totalPaid', label: t('finance.total_paid'), class: 'text-right' },
  { key: 'debt', label: t('finance.debt'), class: 'text-right font-black' },
  { key: 'lastActivity', label: t('common.last_active'), class: 'text-right text-xs italic opacity-60' }
]

const getDropdownItems = (item: any) => {
  return [
    [
      {
        label: t('finance.ledger'),
        icon: 'i-lucide-book-text',
        onSelect: () => handleItemClick(item)
      },
      {
        label: t('finance.settlement'),
        icon: 'i-lucide-receipt-text',
        disabled: !(item.debt > 0),
        onSelect: () => openPaymentModal(item)
      }
    ],
    [
      {
        label: t('common.copy_name'),
        icon: 'i-lucide-copy',
        onSelect: () => {
          navigator.clipboard.writeText(item.partnerName)
          toast.add({ title: t('common.copied'), description: item.partnerName, color: 'success' })
        }
      },
      {
        label: t('common.copy_phone'),
        icon: 'i-lucide-phone',
        disabled: !item.partnerPhone,
        onSelect: () => {
          navigator.clipboard.writeText(item.partnerPhone)
          toast.add({ title: t('common.copied'), description: item.partnerPhone, color: 'success' })
        }
      }
    ]
  ]
}

const footerActions = computed(() => [
  [
    {
      label: t('finance.receivables'),
      icon: 'i-lucide-user-circle',
      class: isCustomer.value ? 'text-primary' : '',
      onSelect: () => { partnerType.value = 'Customer' }
    },

    {
      label: t('finance.payables'),
      icon: 'i-lucide-truck',
      class: partnerType.value === 'Supplier' ? 'text-primary' : '',
      onSelect: () => { partnerType.value = 'Supplier' }
    }
  ],
  [
    {
      label: t('common.shortcuts'),
      icon: 'i-lucide-layout-grid',
      onSelect: () => { isOpenShortcuts.value = true }
    },
    {
      label: t('common.refresh'),
      icon: 'i-lucide-refresh-cw',
      onSelect: () => { fetchDebts() }
    }
  ]
])
</script>

<template>
  <!-- Sticky Header (Glassmorphism) -->
  <div
    class="sticky top-0 z-30 py-3 sm:py-5 flex flex-col gap-3 sm:gap-4 shrink-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 shadow-sm">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('finance.debt_overview') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('finance.debt_desc') }}
          </div>
        </div>
      </div>

      <!-- Desktop Only Toggle -->
      <div class="hidden sm:flex items-center gap-2">
        <div
          class="bg-gray-100/50 dark:bg-gray-800/50 p-1 rounded-xl flex border border-gray-200/50 dark:border-gray-700/50">
          <UButton :color="isCustomer ? 'primary' : 'neutral'" :variant="isCustomer ? 'solid' : 'ghost'" size="sm"
            class="rounded-lg px-4" @click="partnerType = 'Customer'">
            {{ $t('finance.receivables') }}
          </UButton>

          <UButton :color="partnerType === 'Supplier' ? 'primary' : 'neutral'"
            :variant="partnerType === 'Supplier' ? 'solid' : 'ghost'" size="sm" class="rounded-lg px-4"
            @click="partnerType = 'Supplier'">
            {{ $t('finance.payables') }}
          </UButton>
        </div>
      </div>
    </div>

    <!-- Mobile: Search + Refresh on one line -->
    <div class="flex items-center gap-2 w-full">
      <UInput v-model="keyword" icon="i-lucide-search" :placeholder="$t('common.search')" class="w-full" size="md">
        <template v-if="keyword" #trailing>
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-x" @click="keyword = ''" />
        </template>
      </UInput>
      <UButton v-if="!loading.debtDetails" icon="i-lucide-refresh-cw" variant="soft" color="neutral"
        @click="fetchDebts()" />
      <UButton v-else icon="i-lucide-loader-2" variant="soft" color="primary" />
    </div>

    <!-- KPI Summary Stats (Optimized for one line) -->
    <div class="flex items-center gap-2 sm:gap-4 overflow-x-auto no-scrollbar py-0.5 w-full">
      <template v-if="!loading.dashboard">
        <UPopover v-for="card in kpiCards" :key="card.label"
          class="min-w-[140px] flex-1 transform transition-all duration-300"
          :ui="{ content: 'p-4 text-xs min-w-[220px] shadow-2xl rounded-2xl border-primary/20 backdrop-blur-xl' }">
          <div
            class="group flex items-center gap-3 px-3 py-2 bg-white/10 dark:bg-gray-800/20 rounded-2xl border border-gray-200 dark:border-gray-800 hover:border-primary dark:hover:border-primary/50 hover:bg-white dark:hover:bg-gray-800/40 w-full transition-colors cursor-help">
            <div class="p-2 rounded-xl bg-gray-50 dark:bg-gray-900 group-hover:bg-primary/10 transition-colors">
              <UIcon :name="card.icon" class="flex size-3" :class="card.color" />
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-[10px] font-medium text-gray-500 uppercase tracking-tighter truncate">
                {{ card.label }}
              </span>
              <div class="flex items-baseline gap-1">
                <span class="text-sm font-black tabular-nums truncate" :class="card.color">
                  {{ typeof card.value === 'number' ? formatCurrency(card.value) : card.value }}
                </span>
              </div>
            </div>
          </div>

          <template #content>
            <div class="space-y-2">
              <div class="text-[10px] text-gray-500 uppercase tracking-widest font-bold">
                {{ card.label }}
              </div>
              <div class="text-lg font-black tabular-nums" :class="card.color">
                {{ typeof card.value === 'number' ? formatCurrency(card.value) : card.value }}
              </div>
              <div class="pt-1 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400">
                {{ $t('finance.metrics') }}
              </div>
            </div>
          </template>
        </UPopover>
      </template>
      <template v-else>
        <USkeleton v-for="i in 2" :key="i" class="h-[52px] min-w-[140px] flex-1 rounded-2xl" />
      </template>
    </div>
  </div>

  <div class="flex-1 min-h-0 relative">
    <LazyGridList :items="debtDetails" :columns="debtColumns" :loading="loading.debtDetails" item-key="partnerId"
      :can-load-more="!!nextCursors.debtDetails" :action-options="getDropdownItems" @load-more="fetchDebts(true)"
      @click="handleItemClick">
      <!-- Desktop Column Customization -->
      <template #partnerName="{ item }">
        <div class="flex items-center gap-3 py-1">
          <UAvatar :src="item.partnerAvatar" :alt="item.partnerName" size="lg"
            class="ring-2 ring-white dark:ring-gray-800 shadow-sm" />
          <div class="flex flex-col min-w-0">
            <span class="font-bold text-sm truncate text-gray-900 dark:text-white">
              {{ item.partnerName }}
            </span>
            <div class="flex items-center gap-1.5 text-[10px] text-gray-400 font-mono">
              <UIcon name="i-lucide-phone" class="size-3" />
              <span>{{ item.partnerPhone || '---' }}</span>
            </div>
          </div>
        </div>
      </template>

      <template #totalBought="{ item }">
        <div class="flex flex-col items-end">
          <span class="tabular-nums font-medium text-sky-600 text-xs">
            {{ formatCurrency(item.totalBought) }}
          </span>
          <span class="text-[9px] uppercase font-bold opacity-30 tracking-widest">
            {{ isCustomer ? t('common.sold') : t('common.purchased') }}
          </span>
        </div>
      </template>

      <template #totalPaid="{ item }">
        <div class="flex flex-col items-end">
          <span class="text-sm tabular-nums font-medium text-green-600 dark:text-green-500">
            {{ formatCurrency(item.totalPaid) }}
          </span>
          <span class="text-[9px] uppercase font-bold text-green-600/50 tracking-widest">
            {{ t('finance.paid') }}
          </span>
        </div>
      </template>

      <template #debt="{ item }">
        <div class="flex flex-col items-end text-right">
          <span class="text-sm tabular-nums font-black text-red-600 dark:text-red-500 leading-tight">
            {{ formatCurrency(item.debt) }}
          </span>
          <div class="flex items-center gap-1 mt-0.5">
            <UBadge v-if="item.debt > 0" size="xs" color="error" variant="soft"
              class="rounded-full text-[9px] uppercase font-black px-2">
              {{ $t('status.unpaid') }}
            </UBadge>
            <UBadge v-else size="xs" color="success" variant="soft"
              class="rounded-full text-[9px] uppercase font-black px-2">
              {{ $t('status.settled') || t('common.done') || 'Clear' }}
            </UBadge>
          </div>
        </div>
      </template>

      <template #lastActivity="{ item }">
        <div class="flex flex-col items-end text-right gap-0.5">
          <span class="text-xs text-gray-800 dark:text-gray-300 italic">
            {{ formatDate(item.lastActivity) }}
          </span>
          <span v-if="item.lastOrderCode"
            class="text-xs font-mono text-gray-800 dark:text-gray-300 uppercase tracking-tighter">
            #{{ item.lastOrderCode }}
          </span>
        </div>
      </template>

      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)" :popper="{ placement: 'bottom-end' }">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Mobile Layout (Rich Cards) -->
      <template #mobile-content="{ item }">
        <div class="flex items-center gap-4 mb-2">
          <UAvatar :src="item.partnerAvatar" :alt="item.partnerName" size="xl"
            class="ring-2 ring-white dark:ring-gray-700" />
          <div class="flex flex-col gap-1">
            <span class="font-bold text-base truncate text-gray-900 dark:text-white leading-tight">
              {{ item.partnerName }}
            </span>
            <div class="flex items-center gap-3">
              <span class="text-[9px] text-gray-400 flex items-center gap-1">
                <UIcon name="i-lucide-calendar" class="size-3" />
                {{ formatDate(item.lastActivity) }}
              </span>
              <span v-if="item.partnerPhone" class="text-[9px] text-gray-400 flex items-center gap-1">
                <UIcon name="i-lucide-phone" class="size-3" />
                {{ formatPhoneNumber(item.partnerPhone) }}
              </span>
            </div>
          </div>
        </div>
        <!-- Financial values breakdown for Mobile -->
        <div
          class="space-y-1.5 mt-2 p-2.5 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800">
          <div class="flex justify-between items-center">
            <span class="text-[10px] text-gray-400 uppercase font-black tracking-wider">
              {{ isCustomer ? $t('common.total') : $t('inventory.total_amount') }}
            </span>
            <span class="text-xs font-bold text-sky-600">
              {{ formatCurrency(item.totalBought) }}
            </span>
          </div>
          <div class="flex justify-between items-center">
            <span class="text-[10px] text-gray-400 uppercase font-black tracking-wider">
              {{ $t('finance.total_paid') }}
            </span>
            <span class="text-xs font-bold text-green-600 dark:text-green-400">
              {{ formatCurrency(item.totalPaid) }}
            </span>
          </div>
          <div class="flex justify-between items-center pt-1.5 mt-1 border-t border-gray-200 dark:border-gray-700">
            <span class="text-[10px] text-primary uppercase font-black tracking-wider">
              {{ $t('finance.debt') }}
            </span>
            <span class="text-sm font-black text-red-600 dark:text-red-400">
              {{ formatCurrency(item.debt) }}
            </span>
          </div>
        </div>
      </template>
      <template #swipe-actions="{ item, close }">
        <UButton color="primary" variant="soft" square icon="i-lucide-book-text" class="h-full rounded-none"
          @click="() => { handleItemClick(item); close() }" />
        <UButton v-if="item.debt > 0" color="success" variant="soft" square icon="i-lucide-receipt-text"
          class="h-full rounded-none" @click="() => { openPaymentModal(item); close() }" />
      </template>

      <!-- Ensure bottom padding for footer -->
      <template #last-item>
        <div class="h-24 md:h-12 w-full" />
      </template>
    </LazyGridList>
  </div>

  <!-- Fixed Glassmorphism Footer (Reference: center.vue) -->
  <div
    class="fixed bottom-0 left-0 w-full bg-white/10 dark:bg-black/10 backdrop-blur-md border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] py-3 px-6 md:hidden z-40 animate-in slide-in-from-bottom duration-500">
    <!-- Left: Simple Status -->
    <div
      class="flex items-center justify-start gap-2 text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
      <UIcon name="i-lucide-layers" class="size-3.5 text-primary" />
      <span v-if="!loading.debtDetails">{{ debtDetails.length }} {{ $t('common.items') }}</span>
      <USkeleton v-else class="h-3 w-10" />
      <div v-if="loading.debtDetails || loading.dashboard" class="flex items-center gap-1.5 text-primary-500">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
      </div>
    </div>

    <!-- Right: Optimized Actions with UDropdownMenu -->
    <div class="flex items-center justify-end gap-2">
      <UDropdownMenu :items="footerActions" :popper="{ placement: 'top-end' }">
        <UButton icon="i-lucide-layout-grid" color="primary" variant="soft" :label="$t('common.shortcuts')"
          :disabled="loading.debtDetails"
          class="px-6 font-bold uppercase text-[10px] shadow-sm ring-1 ring-primary/20" />
      </UDropdownMenu>
    </div>
  </div>

  <!-- Settlement Quick Form -->
  <LazyBaseResponsiveModal v-model="isOpenPayment" :title="$t('finance.record_payment')">
    <template #body>
      <div class="p-1">
        <LazyFinanceTransactionForm ref="formRef" mode="quick" :initial-data="selectedPartnerData"
          @submit="handlePaymentSubmit" />
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="isOpenPayment = false" />
      <UButton color="primary" variant="soft" :label="$t('common.confirm')" @click="formRef?.submit()" />
    </template>
  </LazyBaseResponsiveModal>

  <!-- Ledger Slideover -->
  <LazyBaseResponsiveSlideover v-model="isOpenLedger" :title="t('finance.partner_ledger_title')"
    :description="`${$t(`common.${partnerType.toLowerCase()}`)}: ${selectedPartner?.name}` || ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyFinancePartnerLedger v-if="selectedPartner" :partner-id="selectedPartner.id" :partner-type="partnerType" />
    </template>
    <template #footer>
      <div class="flex items-center justify-between w-full">
        <div v-if="selectedPartner" class="flex flex-col">
          <span class="text-[9px] uppercase font-bold text-gray-400 tracking-wider">
            {{ t('finance.balance') }}
          </span>
          <span class="text-md font-black text-primary tabular-nums">
            {{ formatCurrency(currentPartnerDebt) }}
          </span>
        </div>
        <UButton color="neutral" variant="ghost" :label="$t('common.close')" @click="isOpenLedger = false" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Shortcuts Management Slideover -->
  <LazyBaseResponsiveSlideover v-model="isOpenShortcuts" :title="$t('common.shortcuts')"
    :description="$t('common.shortcuts_desc')" side="right">
    <template #body>
      <div class="grid grid-cols-1 gap-4 p-2">
        <UButton v-for="btn in shortcuts" :key="btn.to" :to="btn.to" :icon="btn.icon" :color="btn.color" variant="soft"
          size="xl"
          class="flex flex-row items-center justify-start gap-4 p-5 h-auto rounded-3xl border border-transparent hover:border-primary/20 transition-all hover:translate-x-1"
          @click="isOpenShortcuts = false">
          <div class="flex flex-col items-start">
            <span class="text-base font-black tracking-tight leading-tight">{{ btn.label }}</span>
            <span class="text-xs opacity-60 font-medium">{{ btn.description }}</span>
          </div>
          <UIcon name="i-lucide-chevron-right" class="ms-auto w-5 h-5 opacity-30" />
        </UButton>
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
  display: none;
}

.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
