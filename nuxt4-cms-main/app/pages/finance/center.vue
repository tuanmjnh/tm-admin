<script setup lang="ts">
import { VisXYContainer, VisStackedBar, VisAxis, VisTooltip, VisCrosshair } from '@unovis/vue'
import { StackedBar } from '@unovis/ts'

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const colorMode = useColorMode()

const {
  dashboardStats,
  revenueChart,
  topDebtors,
  nextCursors,
  loading,
  dateRange,
  fetchDashboardStats,
  fetchRevenueChartData,
  fetchTopDebtors
} = useFinanceReport()

const scrollEl = ref<any>(null)
const scrollTarget = computed(() => scrollEl.value?.$el?.querySelector('[data-radix-scroll-area-viewport]') || scrollEl.value?.$el)

useInfiniteScroll(scrollTarget, () => {
  if (!loading.debtors && nextCursors.debtors) {
    fetchTopDebtors(true)
  }
}, { distance: 10 })

// Chart Configuration
const isDark = computed(() => colorMode.value === 'dark')
const gridColor = computed(() => isDark.value ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)')
const tickColor = computed(() => isDark.value ? '#d1d5db' : '#374151')
const axisLabelColor = computed(() => isDark.value ? '#9ca3af' : '#6b7280')

const x = (d: any) => new Date(d._id).getTime()
const y = [
  (d: any) => d.income || 0,
  (d: any) => d.outcome || 0
]
// Enhanced colors with better contrast
const colors = computed(() => isDark.value
  ? ['#34d399', '#f87171'] // Lighter green and red for dark mode
  : ['#10b981', '#ef4444'] // Standard green and red for light mode
)

const tickFormat = (date: number) => formatDate(date, 'MMM dd')
const currencyFormatShort = (val: number) => {
  if (val >= 1000000) return formatCurrency(val / 1000000, { decimalDigits: 1, showCurrency: false }) + 'M'
  if (val >= 1000) return formatCurrency(val / 1000, { decimalDigits: 1, showCurrency: false }) + 'K'
  return formatCurrency(val, { decimalDigits: 0, showCurrency: false })
}

const tooltipTemplate = (d: any) => {
  const data = d.datum || d
  const netFlow = (data.income || 0) - (data.outcome || 0)
  const netFlowColor = netFlow >= 0 ? '#10b981' : '#ef4444'
  return `
    <div class="p-3 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl space-y-2 min-w-[200px]">
      <div class="font-bold text-base border-b border-gray-200 dark:border-gray-700 pb-2 mb-2 text-gray-900 dark:text-white">
        ${formatDate(data._id, 'MMM dd, yyyy')}
      </div>
      <div class="space-y-1.5">
        <div class="flex justify-between items-center gap-6">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-green-500"></span>
            <span class="text-gray-600 dark:text-gray-300">${t('finance.income')}</span>
          </div>
          <span class="font-bold text-green-600 dark:text-green-400">${formatCurrency(data.income || 0)}</span>
        </div>
        <div class="flex justify-between items-center gap-6">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-red-500"></span>
            <span class="text-gray-600 dark:text-gray-300">${t('finance.expense')}</span>
          </div>
          <span class="font-bold text-red-600 dark:text-red-400">${formatCurrency(data.outcome || 0)}</span>
        </div>
      </div>
      <div class="pt-2 border-t border-gray-200 dark:border-gray-700">
        <div class="flex justify-between items-center">
          <span class="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">${t('finance.net_cash_flow')}</span>
          <span class="font-bold text-base" style="color: ${netFlowColor}">${formatCurrency(netFlow)}</span>
        </div>
      </div>
    </div>
  `
}
const tooltipTriggers = { [StackedBar.selectors.bar]: tooltipTemplate }

const fetchAll = () => {
  fetchDashboardStats()
  fetchRevenueChartData()
  fetchTopDebtors()
}

// Initial Load
onMounted(() => {
  fetchAll()
})

// Watch dateRange for changes
watch(() => [dateRange.value.start, dateRange.value.end], () => {
  fetchAll()
})

const kpiCards = computed(() => [
  {
    label: t('finance.revenue'),
    value: dashboardStats.value.revenue,
    change: dashboardStats.value.changes?.revenue || 0,
    icon: 'i-lucide-trending-up',
    color: 'text-green-600',
    bg: 'bg-green-50 dark:bg-green-900/20'
  },
  {
    label: t('finance.expense'),
    value: dashboardStats.value.expense,
    change: dashboardStats.value.changes?.expense || 0,
    icon: 'i-lucide-trending-down',
    color: 'text-red-600',
    bg: 'bg-red-50 dark:bg-red-900/20'
  },
  {
    label: t('finance.gross_profit'),
    value: dashboardStats.value.profit,
    change: dashboardStats.value.changes?.profit || 0,
    icon: 'i-lucide-pie-chart',
    color: 'text-blue-600',
    bg: 'bg-blue-50 dark:bg-blue-900/20'
  },
  {
    label: t('finance.net_cash_flow'),
    value: dashboardStats.value.netCashFlow,
    change: dashboardStats.value.changes?.netCashFlow || 0,
    icon: 'i-lucide-wallet',
    color: dashboardStats.value.netCashFlow >= 0 ? 'text-emerald-600' : 'text-rose-600',
    bg: dashboardStats.value.netCashFlow >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/20' : 'bg-rose-50 dark:bg-rose-900/20'
  }
])

const shortcuts = [
  { label: t('finance.reports'), icon: 'i-lucide-bar-chart-3', color: 'neutral' as const, description: t('finance.reports_desc') || 'Financial analytics', to: '/finance/reports' },
  { label: t('finance.create_income'), icon: 'i-lucide-plus-circle', color: 'primary' as const, description: t('finance.income_desc') || 'Record new money in', to: '/finance/transactions?type=in' },
  { label: t('finance.create_expense'), icon: 'i-lucide-minus-circle', color: 'error' as const, description: t('finance.expense_desc') || 'Record new money out', to: '/finance/transactions?type=out' },
  { label: t('finance.debt_overview'), icon: 'i-lucide-circle-dollar-sign', color: 'warning' as const, description: t('finance.debt_desc') || 'Manage partner debts', to: '/finance/debts' },
  { label: t('finance.ledger'), icon: 'i-lucide-book-text', color: 'neutral' as const, description: t('finance.ledger_desc') || 'View all transactions', to: '/finance/transactions' }
]

const isOpenShortcuts = ref(false)
</script>

<template>
  <div class="flex flex-col h-full min-h-0 finance-page">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('finance.title') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('finance.dashboard_desc') }}
          </div>
        </div>
      </div>
      <div class="hidden md:flex items-center justify-end gap-2 w-full md:w-auto">
        <LazySharedDateRangePicker v-model="dateRange" class="hidden md:block" />
        <UButton icon="i-lucide-refresh-cw" :loading="loading.dashboard" color="secondary" variant="soft"
          class="hidden md:flex" :label="$t('common.refresh')" @click="fetchAll" />
        <UButton :icon="isOpenShortcuts ? 'i-lucide-x' : 'i-lucide-layout-grid'" color="primary" variant="soft"
          :label="$t('common.shortcuts')" class="hidden md:flex" @click="isOpenShortcuts = true" />
      </div>
    </div>

    <UScrollArea class="flex-1" :ui="{ viewport: 'p-4 sm:p-6 gap-6 flex flex-col' }">
      <!-- KPI Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <UCard v-for="(card, index) in kpiCards" :key="index" class="overflow-hidden" :ui="{ body: 'p-3 sm:p-4' }">
          <div class="flex flex-col gap-1 sm:gap-2">
            <div class="flex justify-between items-start">
              <div :class="[card.bg, 'p-1.5 sm:p-2 rounded-lg']">
                <UIcon :name="card.icon" class="w-4 h-4 sm:w-5 sm:h-5" :class="card.color" />
              </div>
              <UBadge v-if="card.change !== 0" :color="card.change > 0 ? 'success' : 'error'" variant="subtle" size="xs"
                class="text-[10px] px-1">
                {{ card.change > 0 ? '+' : '' }}{{ card.change }}%
              </UBadge>
            </div>
            <div>
              <p class="text-[11px] sm:text-sm font-medium text-gray-500">{{ card.label }}</p>
              <h3 class="text-base sm:text-2xl font-bold truncate">{{ formatCurrency(card.value) }}</h3>
            </div>
          </div>
        </UCard>
      </div>

      <!-- Main Chart Section -->
      <UCard>
        <template #header>
          <div class="flex justify-between items-center">
            <h3 class="font-semibold">{{ $t('finance.income_vs_expense') }}</h3>
            <div class="flex gap-4 text-xs">
              <div class="flex items-center gap-1.5">
                <span class="w-3 h-3 rounded-full bg-green-500"></span>
                {{ $t('finance.income') }}
              </div>
              <div class="flex items-center gap-1.5">
                <span class="w-3 h-3 rounded-full bg-red-500"></span>
                {{ $t('finance.expense') }}
              </div>
            </div>
          </div>
        </template>

        <div class="h-80 sm:h-96 w-full relative">
          <ClientOnly v-if="revenueChart.length > 0">
            <VisXYContainer :data="revenueChart" :height="384" :margin="{ left: 70, right: 30, top: 30, bottom: 50 }">
              <VisStackedBar :x="x" :y="y" :color="colors" :rounded-corners="6" type="grouped" :bar-padding="0.3"
                :bar-min-height="2" />
              <VisAxis type="x" :tickFormat="tickFormat" :tick-text-color="tickColor" :tick-text-font-size="12"
                :tick-text-font-weight="500" :grid-line="false" :domain-line="true" :label="$t('finance.date')"
                :label-color="axisLabelColor" :label-font-size="11" :label-font-weight="600" />
              <VisAxis type="y" :tickFormat="currencyFormatShort" :tick-text-color="tickColor" :tick-text-font-size="12"
                :tick-text-font-weight="500" :grid-line-color="gridColor" :grid-line="true" :domain-line="false"
                :label="$t('finance.amount')" :label-color="axisLabelColor" :label-font-size="11"
                :label-font-weight="600" />
              <VisCrosshair
                :template="(d: any) => `<div class='text-xs font-medium px-2 py-1 bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 rounded'>${formatDate(d.x, 'MMM dd')}</div>`" />
              <VisTooltip :triggers="tooltipTriggers" />
            </VisXYContainer>
          </ClientOnly>
          <div v-else
            class="h-full flex items-center justify-center text-gray-400 bg-gray-50 dark:bg-gray-800/50 rounded-lg p-4 text-center">
            <div class="space-y-2">
              <UIcon name="i-lucide-bar-chart-3" class="w-12 h-12 mx-auto opacity-30" />
              <p class="text-sm font-medium">{{ $t('common.no_data') }}</p>
            </div>
          </div>
        </div>
      </UCard>

      <!-- Bottom Widgets -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Debtors Widget (Expanded) -->
        <UCard class="lg:col-span-2">
          <template #header>
            <div class="flex justify-between items-center">
              <div class="flex items-center gap-1">
                <UBadge v-if="topDebtors.length" variant="soft" size="xs">{{ topDebtors.length }}</UBadge>
                <h3 class="font-semibold">{{ $t('finance.collect_debts') }}</h3>
              </div>
              <div class="flex items-center gap-2">
                <UButton variant="link" size="xs" to="/finance/debts">{{ $t('common.view_all') }}</UButton>
              </div>
            </div>
          </template>
          <UScrollArea ref="scrollEl" class="h-[400px]">
            <div class="space-y-0 min-h-[200px] pr-3">
              <div v-if="topDebtors.length > 0" class="divide-y divide-default">
                <div v-for="debtor in topDebtors" :key="debtor._id" class="py-3 flex justify-between items-center">
                  <div class="flex items-center gap-3">
                    <UAvatar :src="debtor.avatar" :alt="debtor.name" size="sm" />
                    <div>
                      <p class="font-medium text-sm">{{ debtor.name }}</p>
                      <p class="text-xs text-gray-500">
                        {{ debtor.lastOrderAt ? formatDate(debtor.lastOrderAt) : '' }}
                      </p>
                    </div>
                  </div>
                  <div class="text-right">
                    <p class="font-bold text-sm text-red-600">{{ formatCurrency(debtor.unpaidAmount) }}</p>
                    <p class="text-[10px] text-gray-400 uppercase tracking-wider">
                      {{ debtor.debtAge || 0 }} {{ $t('finance.days') }}
                    </p>
                  </div>
                </div>
              </div>
              <div v-else-if="loading.debtors" class="space-y-4">
                <USkeleton v-for="i in 3" :key="i" class="h-12 w-full" />
              </div>
              <div v-else class="flex flex-col items-center justify-center py-8 text-gray-400 text-sm">
                <UIcon name="i-lucide-check-circle" class="w-8 h-8 mb-2 text-green-500" />
                <p>
                  {{ $t('finance.no_pending_debts') }}
                </p>
              </div>

              <!-- Loading more indicator -->
              <div v-if="loading.debtors && topDebtors.length > 0" class="py-4 flex justify-center">
                <UIcon name="i-lucide-loader-2" class="animate-spin text-primary size-5" />
              </div>
            </div>
          </UScrollArea>
        </UCard>

        <!-- Placeholder or Additional Info Widget -->
        <UCard>
          <template #header>
            <h3 class="font-semibold">{{ $t('finance.cash_summary') || 'Cash Summary' }}</h3>
          </template>
          <div class="space-y-6">
            <div class="flex justify-between items-end border-b border-default pb-4">
              <div>
                <p class="text-xs text-gray-400 uppercase">{{ $t('finance.receivables') }}</p>
                <p class="text-xl font-bold text-orange-600">{{ formatCurrency(dashboardStats.receivables) }}</p>
              </div>
              <UIcon name="i-lucide-arrow-up-right" class="w-8 h-8 text-orange-100" />
            </div>
            <div class="flex justify-between items-end">
              <div>
                <p class="text-xs text-gray-400 uppercase">{{ $t('finance.payables') }}</p>
                <p class="text-xl font-bold text-rose-600">{{ formatCurrency(dashboardStats.payables) }}</p>
              </div>
              <UIcon name="i-lucide-arrow-down-left" class="w-8 h-8 text-rose-100" />
            </div>
          </div>
        </UCard>
      </div>
      <div class="pb-12 md:pb-8" />
    </UScrollArea>

    <!-- Absolute Footer (Glassmorphism) -->
    <div
      class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-2 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-2 px-3 md:hidden">
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <LazySharedDateRangePicker v-model="dateRange" size="sm" class="flex-1" />
        <UButton :loading="loading.dashboard" color="secondary" variant="soft" size="sm" icon="i-lucide-refresh-cw"
          :label="$t('common.refresh')" :ui="{
            base: 'flex-col items-center gap-0.5 py-1 px-2',
            label: 'text-[8px] font-bold truncate',
            leadingIcon: 'size-3'
          }" @click="fetchAll" />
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
  </div>
</template>

<style scoped>
.finance-page {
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

/* Enhanced chart styling */
:deep(.unovis-stacked-bar) {
  transition: all 0.2s ease;
}

:deep(.unovis-stacked-bar rect) {
  transition: all 0.2s ease;
  cursor: pointer;
}

:deep(.unovis-stacked-bar rect:hover) {
  opacity: 0.85;
  filter: brightness(1.1);
}

:deep(.unovis-axis text) {
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

:deep(.unovis-axis-label) {
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

:deep(.unovis-crosshair-line) {
  stroke-width: 1.5px;
  stroke-dasharray: 4, 4;
  opacity: 0.5;
}

:deep(.unovis-tooltip) {
  pointer-events: none;
  z-index: 100;
}

/* Responsive adjustments */
@media (max-width: 640px) {
  :deep(.unovis-axis text) {
    font-size: 10px !important;
  }

  :deep(.unovis-axis-label) {
    font-size: 9px !important;
  }
}
</style>
