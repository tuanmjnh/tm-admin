<script setup lang="ts">
import { VisXYContainer, VisLine, VisAxis, VisTooltip, VisCrosshair, VisArea } from '@unovis/vue'
import { Line } from '@unovis/ts'

const { t, n } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const colorMode = useColorMode()
const router = useRouter()
const route = useRoute()

const {
  revenueChart,
  categoryReport,
  inventoryValueReport,
  dashboardStats,
  pnlStatement,
  topProducts,
  debtDetails,
  nextCursors,
  loading,
  dateRange,
  fetchDashboardStats,
  fetchRevenueChartData,
  fetchCategoryReport,
  fetchInventoryValue,
  fetchPnLStatement,
  fetchDebtDetails,
  fetchTopProducts
} = useFinanceReport()

// Chart Configuration
const isDark = computed(() => colorMode.value === 'dark')
const lineColor = computed(() => isDark.value ? '#60a5fa' : '#2563eb')
const gridColor = computed(() => isDark.value ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)')
const tickColor = computed(() => isDark.value ? '#9ca3af' : '#4b5563')

const x = (d: any) => new Date(d._id).getTime()
const y = (d: any) => d.revenue || d.income || 0
const tickFormat = (date: number) => formatDate(date, 'MMM dd')
const currencyFormatShort = (val: number) => formatCurrency(val, { decimalDigits: 0, showCurrency: true })

const tooltipTemplate = (d: any) => {
  const data = d.datum || d
  return `
    <div class="p-3 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl space-y-1.5 min-w-[180px]">
      <div class="font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-700 pb-1.5 mb-1.5">
        ${formatDate(data._id, 'MMM dd, yyyy')}
      </div>
      <div class="flex justify-between items-center gap-4">
        <span class="text-gray-500 dark:text-gray-400 font-medium">${t('finance.revenue')}</span>
        <span class="font-bold text-blue-600 dark:text-blue-400">${formatCurrency(data.revenue || data.income)}</span>
      </div>
      <div class="flex justify-between items-center gap-4">
        <span class="text-gray-500 dark:text-gray-400 font-medium">${t('finance.orders')}</span>
        <span class="font-bold text-gray-700 dark:text-gray-200">${n(data.count || 0)}</span>
      </div>
    </div>
  `
}
const tooltipTriggers = { [Line.selectors.line]: tooltipTemplate }

const partnerType = ref<'Customer' | 'Supplier'>('Customer')

const fetchAllReports = () => {
  fetchDashboardStats()
  fetchRevenueChartData()
  fetchCategoryReport()
  fetchInventoryValue()
  fetchPnLStatement()
  fetchTopProducts()
  fetchDebtDetails({ partnerType: partnerType.value })
}

onMounted(() => {
  fetchAllReports()
})

// Watch dateRange for changes
watch(() => [dateRange.value.start, dateRange.value.end], () => {
  fetchAllReports()
})

watch(partnerType, (val: any) => {
  fetchDebtDetails({ partnerType: val })
})
const tabs = [
  { label: t('finance.reports') + ' (P&L)', icon: 'i-lucide-pie-chart', slot: 'profit_loss' },
  { label: t('reports.tab_products'), icon: 'i-lucide-package', slot: 'products' },
  { label: t('reports.tab_debts'), icon: 'i-lucide-circle-dollar-sign', slot: 'debts' }
]

const tab = computed({
  get: () => {
    const t = route.query.tab as string
    const index = tabs.findIndex(item => item.slot === t)
    return String(index !== -1 ? index : 0)
  },
  set: (val: number) => {
    router.replace({
      query: {
        ...route.query,
        tab: tabs[val]?.slot
      }
    })
  }
})
const categoryColumns = [
  { key: 'name', label: t('common.name') },
  { key: 'revenue', label: t('finance.revenue'), sortable: true, class: 'text-right' },
  { key: 'cogs', label: t('finance.cogs') || 'COGS', sortable: true, class: 'text-right' },
  { key: 'profit', label: t('finance.profit'), sortable: true, class: 'text-right font-bold' },
  { key: 'margin', label: t('finance.margin'), class: 'text-right' }
]

const topProductColumns = [
  { key: 'name', label: t('common.name') },
  { key: 'quantity', label: t('common.quantity'), class: 'text-right' },
  { key: 'revenue', label: t('finance.revenue'), class: 'text-right font-bold' }
]

const inventoryColumns = [
  { key: 'warehouseName', label: t('inventory.warehouse') },
  { key: 'totalItems', label: t('inventory.items'), class: 'text-right' },
  { key: 'totalValue', label: t('inventory.value'), class: 'text-right font-bold' }
]

const { createTransaction } = useTransaction()

const formRef = ref()
const isOpenPayment = ref(false)
const selectedPartnerData = ref<any>(null)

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
    fetchAllReports()
  }
}

const debtColumns = [
  { key: 'partnerName', label: t('common.name'), class: '' },
  { key: 'totalBought', label: t('finance.total_bought') || 'Total Sales/Spent', class: 'text-right' },
  { key: 'totalPaid', label: t('finance.total_paid') || 'Paid', class: 'text-right' },
  { key: 'debt', label: t('finance.debt') || 'Debt', class: 'text-right font-bold text-red-600' },
  { key: 'action', label: '', class: 'w-25' }
]

const isOpenShortcuts = ref(false)
const shortcuts = [
  { label: t('finance.title'), icon: 'i-lucide-bar-chart-3', color: 'neutral' as const, description: t('finance.dashboard_desc') || 'Financial analytics', to: '/finance/center' },
  { label: t('finance.create_income'), icon: 'i-lucide-plus-circle', color: 'primary' as const, description: t('finance.income_desc') || 'Record new money in', to: '/finance/transactions?type=in' },
  { label: t('finance.create_expense'), icon: 'i-lucide-minus-circle', color: 'error' as const, description: t('finance.expense_desc') || 'Record new money out', to: '/finance/transactions?type=out' },
  { label: t('finance.debt_overview') || 'Debts', icon: 'i-lucide-circle-dollar-sign', color: 'warning' as const, description: t('finance.debt_desc') || 'Manage partner debts', to: '/finance/debts' },
  { label: t('finance.ledger'), icon: 'i-lucide-book-text', color: 'neutral' as const, description: t('finance.ledger_desc') || 'View all transactions', to: '/finance/transactions' }
]
</script>

<template>
  <div class="flex flex-col h-full min-h-0 reports-page">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('finance.reports') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('finance.reports_desc') }}
          </div>
        </div>
      </div>
      <div class="hidden md:flex items-center justify-end gap-2 w-full md:w-auto">
        <LazySharedDateRangePicker v-model="dateRange" class="hidden md:block" />
        <UButton icon="i-lucide-refresh-cw" :loading="loading.dashboard" color="secondary" variant="soft"
          class="hidden md:flex" :label="$t('common.refresh')" @click="fetchAllReports" />
        <UButton :icon="isOpenShortcuts ? 'i-lucide-x' : 'i-lucide-layout-grid'" color="primary" variant="soft"
          :label="$t('common.shortcuts')" class="hidden md:flex" @click="isOpenShortcuts = true" />
      </div>
    </div>

    <UScrollArea class="flex-1" :ui="{ viewport: 'p-4 sm:p-6 gap-6 flex flex-col' }">
      <UTabs v-model="tab" :items="tabs"
        :ui="{ list: 'flex-nowrap overflow-x-auto scrollbar-hide', trigger: 'flex-shrink-0' }" class="w-full">
        <!-- Tab 1: Profit & Loss -->
        <template #profit_loss>
          <div class="space-y-4 mt-4">
            <!-- Waterfall / KPI Summary -->
            <UCard>
              <div class="grid grid-cols-1 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-default">
                <div class="p-4 text-center">
                  <p class="text-xs sm:text-sm text-gray-400 mb-1 uppercase tracking-tight">
                    {{ $t('finance.revenue') }}
                  </p>
                  <p v-if="!loading.pnl" class="text-lg sm:text-xl font-bold">
                    {{ formatCurrency(pnlStatement.revenue) }}
                  </p>
                  <USkeleton v-else class="h-8 w-24 mx-auto mt-1" />
                </div>
                <div class="p-4 text-center">
                  <p class="text-xs sm:text-sm mb-1 uppercase tracking-tight text-red-500">
                    (-) {{ $t('finance.cogs') }}
                  </p>
                  <p v-if="!loading.pnl" class="text-lg sm:text-xl font-bold">
                    {{ formatCurrency(pnlStatement.cogs) }}
                  </p>
                  <USkeleton v-else class="h-8 w-24 mx-auto mt-1" />
                </div>
                <div class="p-4 bg-gray-50/50 dark:bg-gray-800/50 text-center">
                  <p class="text-xs sm:text-sm mb-1 uppercase tracking-tight text-blue-500">
                    (=) {{ $t('finance.gross_profit') }}
                  </p>
                  <p v-if="!loading.pnl" class="text-lg sm:text-xl font-bold">
                    {{ formatCurrency(pnlStatement.grossProfit) }}
                  </p>
                  <USkeleton v-else class="h-8 w-24 mx-auto mt-1" />
                </div>
                <div class="p-4 text-center">
                  <p class="text-xs sm:text-sm mb-1 uppercase tracking-tight text-orange-500">
                    (-) OpEx
                  </p>
                  <p v-if="!loading.pnl" class="text-lg sm:text-xl font-bold">
                    {{ formatCurrency(pnlStatement.operatingExpenses) }}
                  </p>
                  <USkeleton v-else class="h-8 w-24 mx-auto mt-1" />
                </div>
                <div class="p-4 bg-green-50/50 dark:bg-green-900/20 text-center">
                  <p class="text-xs sm:text-sm mb-1 uppercase tracking-tight text-green-600 font-bold">
                    (=) {{ $t('finance.net_profit') || 'Net Profit' }}
                  </p>
                  <p v-if="!loading.pnl" class="text-xl sm:text-2xl font-black text-green-600">
                    {{ formatCurrency(pnlStatement.netProfit) }}
                  </p>
                  <USkeleton v-else class="h-10 w-32 mx-auto mt-1" />
                </div>
              </div>
            </UCard>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <UCard class="lg:col-span-2">
                <template #header>
                  <h3 class="font-bold">{{ $t('finance.revenue_over_time') }}</h3>
                </template>
                <div class="h-64 sm:h-80 w-full relative">
                  <div v-if="loading.chart" class="absolute inset-0 flex flex-col p-4 gap-4">
                    <USkeleton class="h-full w-full" />
                  </div>
                  <template v-else>
                    <ClientOnly v-if="revenueChart.length > 1">
                      <VisXYContainer :data="revenueChart" :height="300"
                        :margin="{ left: 60, right: 20, top: 20, bottom: 40 }">
                        <VisLine :x="x" :y="y" :color="lineColor" :stroke-width="3" />
                        <VisArea :x="x" :y="y" :color="lineColor" :opacity="isDark ? 0.2 : 0.1" />
                        <VisAxis type="x" :tickFormat="tickFormat" :tick-text-color="tickColor" :grid-line="false" />
                        <VisAxis type="y" :tickFormat="currencyFormatShort" :tick-text-color="tickColor"
                          :grid-line-color="gridColor" :grid-line="true" :domain-line="false" />
                        <VisCrosshair :color="lineColor" />
                        <VisTooltip :triggers="tooltipTriggers" />
                      </VisXYContainer>
                    </ClientOnly>
                    <div v-else
                      class="h-full flex items-center justify-center text-gray-400 bg-gray-50 dark:bg-gray-800/50 rounded-lg p-4 text-center">
                      <div class="space-y-2">
                        <UIcon name="i-lucide-line-chart" class="w-12 h-12 mx-auto opacity-30" />
                        <p class="text-sm font-medium">{{ $t('common.no_data') }}</p>
                      </div>
                    </div>
                  </template>
                </div>
              </UCard>
              <UCard>
                <template #header>
                  <h3 class="font-bold">
                    {{ $t('finance.report_details') || 'Report Summary' }}
                  </h3>
                </template>
                <div class="space-y-4">
                  <div class="flex justify-between items-center text-sm">
                    <span class="text-gray-500">
                      {{ $t('finance.operating_margin') || 'Operating Margin' }}
                    </span>
                    <span v-if="!loading.pnl" class="font-bold">
                      {{ pnlStatement.margin.toFixed(2) }}%
                    </span>
                    <USkeleton v-else class="h-5 w-12" />
                  </div>
                  <div class="flex justify-between items-center text-sm">
                    <span class="text-gray-500">
                      {{ $t('finance.average_order_value') || 'Avg Order Value' }}
                    </span>
                    <span v-if="!loading.dashboard" class="font-bold">
                      {{ formatCurrency(dashboardStats.revenue / (dashboardStats.orderCount || 1)) }}
                    </span>
                    <USkeleton v-else class="h-5 w-24" />
                  </div>
                  <div class="pt-4 border-t border-default">
                    <p class="text-xs text-gray-400 mb-2 uppercase">
                      {{ $t('finance.receivables') }}
                    </p>
                    <div class="flex justify-between items-center">
                      <template v-if="!loading.dashboard">
                        <span class="text-sm">
                          {{ dashboardStats.receivablesCount || 0 }} {{ $t('finance.pending_orders') || 'pending orders'
                          }}
                        </span>
                        <span class="font-bold text-orange-600">
                          {{ formatCurrency(dashboardStats.receivables) }}
                        </span>
                      </template>
                      <template v-else>
                        <USkeleton class="h-5 w-32" />
                        <USkeleton class="h-5 w-24" />
                      </template>
                    </div>
                  </div>
                </div>
              </UCard>
            </div>
          </div>
        </template>

        <!-- Tab 2: Products Performance -->
        <template #products>
          <div class="space-y-4 mt-4">
            <UCard>
              <template #header>
                <div class="flex justify-between items-center">
                  <h3 class="font-bold">{{ $t('finance.category_performance') }}</h3>
                  <UButton icon="i-lucide-refresh-cw" variant="ghost" size="xs" :loading="loading.category"
                    @click="fetchCategoryReport" />
                </div>
              </template>
              <LazyGridList :items="categoryReport" :columns="categoryColumns" :loading="loading.category"
                class="h-[400px]">
                <template #last-item>
                  <div class="pb-2" />
                </template>
                <!-- Desktop -->
                <template #revenue="{ item }">
                  {{ formatCurrency(item.revenue) }}
                </template>
                <template #cogs="{ item }">
                  {{ formatCurrency(item.cogs) }}
                </template>
                <template #profit="{ item }">
                  <span :class="item.profit > 0 ? 'text-green-600' : 'text-red-500'">
                    {{ formatCurrency(item.profit) }}
                  </span>
                </template>
                <template #margin="{ item }">
                  <UBadge variant="subtle" :color="item.profit > 0 ? 'success' : 'error'">
                    {{ item.revenue ? ((item.profit / item.revenue) * 100).toFixed(1) + '%' : '0%' }}
                  </UBadge>
                </template>

                <!-- Mobile -->
                <template #mobile-content="{ item }">
                  <div class="flex flex-col gap-2">
                    <div class="flex justify-between items-center">
                      <span class="font-bold text-sm">{{ item.name }}</span>
                      <UBadge size="xs" variant="subtle" :color="item.profit > 0 ? 'success' : 'error'">
                        {{ item.revenue ? ((item.profit / item.revenue) * 100).toFixed(1) + '%' : '0%' }}
                      </UBadge>
                    </div>
                    <div class="grid grid-cols-3 gap-2 text-[11px]">
                      <div class="flex flex-col">
                        <span class="text-gray-400 uppercase tracking-tighter">{{ $t('finance.revenue') }}</span>
                        <span class="font-medium">{{ formatCurrency(item.revenue) }}</span>
                      </div>
                      <div class="flex flex-col">
                        <span class="text-gray-400 uppercase tracking-tighter">{{ $t('finance.cogs') || 'COGS' }}</span>
                        <span class="font-medium">{{ formatCurrency(item.cogs) }}</span>
                      </div>
                      <div class="flex flex-col items-end">
                        <span class="text-gray-400 uppercase tracking-tighter text-right">
                          {{ $t('finance.profit') }}
                        </span>
                        <span :class="item.profit > 0 ? 'text-green-600' : 'text-red-500'" class="font-bold">
                          {{ formatCurrency(item.profit) }}
                        </span>
                      </div>
                    </div>
                  </div>
                </template>
              </LazyGridList>
            </UCard>

            <UCard>
              <template #header>
                <div class="flex justify-between items-center">
                  <h3 class="font-bold">{{ $t('products.top_selling') || 'Top Selling Products' }}</h3>
                  <UButton icon="i-lucide-refresh-cw" variant="ghost" size="xs" :loading="loading.topProducts"
                    @click="fetchTopProducts(true)" />
                </div>
              </template>
              <LazyGridList :items="topProducts" :columns="topProductColumns" :loading="loading.topProducts"
                :can-load-more="!!nextCursors.topProducts" @load-more="fetchTopProducts(true)" class="h-[500px]">
                <template #name="{ item }">
                  <div class="flex items-center gap-3">
                    <UAvatar :src="item.thumbnail?.url" :alt="item.name" size="sm" />
                    <div class="flex flex-col">
                      <span class="font-bold text-sm">{{ item.name }}</span>
                      <span class="text-xs text-gray-500">{{ item.sku }}</span>
                    </div>
                  </div>
                </template>
                <template #quantity="{ item }">
                  {{ n(item.quantity) }}
                </template>
                <template #revenue="{ item }">
                  {{ formatCurrency(item.revenue) }}
                </template>

                <!-- Mobile -->
                <template #mobile-content="{ item }">
                  <div class="flex justify-between items-center">
                    <div class="flex items-center gap-3 min-w-0">
                      <UAvatar :src="item.thumbnail?.url" :alt="item.name" size="sm" />
                      <div class="flex flex-col min-w-0">
                        <span class="font-bold text-sm truncate">{{ item.name }}</span>
                        <span class="text-xs text-gray-400">{{ item.sku }}</span>
                      </div>
                    </div>
                    <div class="flex flex-col items-end">
                      <span class="font-bold text-sm text-primary">{{ formatCurrency(item.revenue) }}</span>
                      <span class="text-[10px] text-gray-500">{{ n(item.quantity) }} {{ $t('common.items') }}</span>
                    </div>
                  </div>
                </template>
              </LazyGridList>
            </UCard>
          </div>
        </template>

        <!-- Tab 3: Debts & Assets -->
        <template #debts>
          <div class="space-y-4 mt-4">
            <UCard>
              <template #header>
                <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <h3 class="font-bold">{{ $t('finance.debt_details') || 'Partner Debt Ledger' }}</h3>
                  <div class="flex w-full md:w-auto bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                    <UButton block :color="partnerType === 'Customer' ? 'primary' : 'neutral'"
                      :variant="partnerType === 'Customer' ? 'solid' : 'ghost'" size="xs" class="w-full md:w-auto"
                      @click="partnerType = 'Customer'">
                      {{ $t('finance.receivables') }}
                    </UButton>
                    <UButton block :color="partnerType === 'Supplier' ? 'primary' : 'neutral'"
                      :variant="partnerType === 'Supplier' ? 'solid' : 'ghost'" size="xs" class="w-full md:w-auto"
                      @click="partnerType = 'Supplier'">
                      {{ $t('finance.payables') }}
                    </UButton>
                  </div>
                </div>
              </template>

              <LazyGridList :items="debtDetails" :columns="debtColumns" :loading="loading.debtDetails"
                :can-load-more="!!nextCursors.debtDetails"
                @load-more="fetchDebtDetails({ partnerType: partnerType, loadMore: true })" class="h-[600px]">
                <template #last-item>
                  <div class="pb-2" />
                </template>
                <template #partnerName="{ item }">
                  <div class="flex items-center gap-2">
                    <UAvatar :src="item.partnerAvatar" :alt="item.partnerName" size="xs" />
                    <div class="flex flex-col">
                      <span class="font-bold text-sm">{{ item.partnerName }}</span>
                      <span class="text-xs text-gray-500">{{ item.partnerPhone }}</span>
                    </div>
                  </div>
                </template>
                <template #totalBought="{ item }">
                  {{ formatCurrency(item.totalBought) }}
                </template>
                <template #totalPaid="{ item }">
                  {{ formatCurrency(item.totalPaid) }}
                </template>
                <template #debt="{ item }">
                  {{ formatCurrency(item.debt) }}
                </template>
                <template #action="{ item }">
                  <UButton icon="i-lucide-receipt-text" size="xs" color="primary" variant="ghost"
                    :label="$t('finance.settlement')" @click="openPaymentModal(item)" />
                </template>

                <!-- Mobile -->
                <template #mobile-content="{ item }">
                  <div class="flex justify-between items-center" @click="openPaymentModal(item)">
                    <div class="flex items-center gap-3 min-w-0">
                      <UAvatar :src="item.partnerAvatar" :alt="item.partnerName" size="sm" />
                      <div class="flex flex-col min-w-0">
                        <span class="font-bold text-sm truncate">{{ item.partnerName }}</span>
                        <span class="text-[10px] text-gray-500">{{ formatDate(item.lastActivity) }}</span>
                      </div>
                    </div>
                    <div class="flex flex-col items-end">
                      <span class="text-sm font-bold text-red-600">{{ formatCurrency(item.debt) }}</span>
                      <span class="text-[10px] text-gray-400">{{ $t('status.unpaid') }}</span>
                    </div>
                  </div>
                </template>
              </LazyGridList>
            </UCard>

            <UCard>
              <template #header>
                <h3 class="font-bold">{{ $t('finance.inventory_value') }}</h3>
              </template>
              <div class="flex flex-col sm:flex-row gap-6 mb-6">
                <div
                  class="flex-1 px-4 py-3 bg-blue-50/50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-900/30">
                  <p class="text-xs text-blue-600 dark:text-blue-400 uppercase font-bold tracking-wider mb-1">
                    {{ $t('finance.total_valuation') }}
                  </p>
                  <template v-if="!loading.inventory">
                    <div class="text-2xl sm:text-3xl font-black text-blue-700 dark:text-blue-300">
                      {{ formatCurrency(inventoryValueReport?.summary?.totalValue || 0) }}
                    </div>
                    <div class="text-xs text-blue-500 mt-1">
                      {{ n(inventoryValueReport?.summary?.totalItems || 0) }} {{ $t('reports.items') }}
                    </div>
                  </template>
                  <template v-else>
                    <USkeleton class="h-8 w-3/4 mb-2" />
                    <USkeleton class="h-4 w-1/4" />
                  </template>
                </div>
                <div class="flex-1 grid grid-cols-2 gap-4">
                  <div class="p-3 border border-default rounded-lg">
                    <p class="text-[10px] text-gray-400 uppercase mb-1">{{ $t('finance.receivables') }}</p>
                    <p class="text-lg font-bold text-orange-600">{{ formatCurrency(dashboardStats.receivables) }}</p>
                  </div>
                  <div class="p-3 border border-default rounded-lg">
                    <p class="text-[10px] text-gray-400 uppercase mb-1">{{ $t('finance.payables') }}</p>
                    <p class="text-lg font-bold text-rose-600">{{ formatCurrency(dashboardStats.payables) }}</p>
                  </div>
                </div>
              </div>

              <LazyGridList :items="inventoryValueReport?.breakdown || []" :columns="inventoryColumns"
                :loading="loading.inventory">
                <template #last-item>
                  <div class="pb-12" />
                </template>
                <template #totalValue="{ item }">
                  {{ formatCurrency(item.totalValue) }}
                </template>
                <template #totalItems="{ item }">
                  {{ n(item.totalItems) }}
                </template>

                <!-- Mobile -->
                <template #mobile-content="{ item }">
                  <div class="flex justify-between items-center">
                    <div class="flex flex-col">
                      <span class="font-bold text-sm">{{ item.warehouseName }}</span>
                      <span class="text-xs text-gray-400">{{ n(item.totalItems) }} {{ $t('reports.items') }}</span>
                    </div>
                    <span class="font-bold text-base text-primary">
                      {{ formatCurrency(item.totalValue) }}
                    </span>
                  </div>
                </template>
              </LazyGridList>
            </UCard>
          </div>
        </template>
      </UTabs>
      <div class="pb-12 md:pb-8" />
    </UScrollArea>

    <!-- Absolute Footer (Mobile) -->
    <div
      class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-2 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-2 px-3 md:hidden">
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <LazySharedDateRangePicker v-model="dateRange" size="sm" class="flex-1" />
        <UButton :loading="loading.dashboard" color="secondary" variant="soft" size="sm" icon="i-lucide-refresh-cw"
          :label="$t('common.refresh')" :ui="{
            base: 'flex-col items-center gap-0.5 py-1 px-2',
            label: 'text-[8px] font-bold truncate',
            leadingIcon: 'size-3'
          }" @click="fetchAllReports" />
      </div>

      <div class="flex items-center justify-end">
        <UButton color="primary" variant="soft" size="sm" :disabled="loading.dashboard"
          :icon="isOpenShortcuts ? 'i-lucide-x' : 'i-lucide-layout-grid'" :label="$t('common.shortcuts')" :ui="{
            base: 'flex-col items-center gap-0.5 py-1 px-2',
            label: 'text-[8px] font-bold truncate',
            leadingIcon: 'size-3'
          }" @click="isOpenShortcuts = true" />
      </div>
    </div>

    <!-- Shortcut Slideover -->
    <LazyBaseResponsiveSlideover v-model="isOpenShortcuts" :title="$t('common.shortcuts')"
      :description="$t('common.shortcuts_desc')" side="right">
      <template #body>
        <div class="grid grid-cols-1 gap-4">
          <UButton v-for="btn in shortcuts" :key="btn.to" :to="btn.to" :icon="btn.icon" :color="btn.color"
            variant="soft" size="xl" class="flex flex-row items-center justify-start gap-4 p-4 h-auto"
            @click="isOpenShortcuts = false">
            <div class="flex flex-col items-start transition-transform group-hover:translate-x-1">
              <span class="text-base font-bold">{{ btn.label }}</span>
              <span class="text-xs opacity-70 font-normal">{{ btn.description }}</span>
            </div>
            <UIcon name="i-lucide-chevron-right" class="ms-auto w-5 h-5 opacity-40" />
          </UButton>
        </div>
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Payment Modal -->
    <LazyBaseResponsiveModal v-model="isOpenPayment" :title="$t('finance.record_payment') || 'Record Payment'">
      <template #body>
        <LazyFinanceTransactionForm ref="formRef" mode="quick" :initial-data="selectedPartnerData"
          @submit="handlePaymentSubmit" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="isOpenPayment = false" />
        <UButton color="primary" variant="soft" :label="$t('common.confirm')" @click="formRef?.submit()" />
      </template>
    </LazyBaseResponsiveModal>
  </div>
</template>

<style scoped>
.reports-page {
  animation: fadeIn 0.4s ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(5px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

:deep(.unovis-xy-container) {
  width: 100% !important;
}
</style>
