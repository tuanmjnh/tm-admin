<script setup lang="ts">
const { t } = useI18n()
const { overview, performance, chartData, recent, loading, refresh, dateRange } = useAdminDashboard()
const { periodOptions } = useDashboard()
const { formatCurrency } = useCurrency()
const { showFinance, showCommerce, showContent, showProducts } = useSystemConfig()

const statsCards = computed(() => [
  {
    id: 'finance',
    show: showFinance.value,
    label: t('common.revenue'),
    value: formatCurrency(overview.value.revenue),
    icon: 'i-lucide-badge-dollar-sign',
    color: 'primary',
    bg: 'bg-primary-50 dark:bg-primary-900/20',
    text: 'text-primary-600 dark:text-primary-400',
    border: 'hover:border-primary-500/50'
  },
  {
    id: 'orders',
    show: showCommerce.value,
    label: t('route.orders'),
    value: overview.value.orders,
    icon: 'i-lucide-shopping-cart',
    color: 'green',
    bg: 'bg-green-50 dark:bg-green-900/20',
    text: 'text-green-600 dark:text-green-400',
    border: 'hover:border-green-500/50'
  },
  {
    id: 'customers',
    show: showCommerce.value,
    label: t('customers.title'),
    value: overview.value.customers,
    icon: 'i-lucide-users',
    color: 'orange',
    bg: 'bg-orange-50 dark:bg-orange-900/20',
    text: 'text-orange-600 dark:text-orange-400',
    border: 'hover:border-orange-500/50'
  },
  {
    id: 'content',
    show: showContent.value,
    label: t('system.content'),
    value: overview.value.posts,
    icon: 'i-lucide-file-text',
    color: 'purple',
    bg: 'bg-purple-50 dark:bg-purple-900/20',
    text: 'text-purple-600 dark:text-purple-400',
    border: 'hover:border-purple-500/50'
  },
  {
    id: 'products',
    show: showProducts.value,
    label: t('products.title'),
    value: overview.value.items,
    icon: 'i-lucide-package',
    color: 'blue',
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    text: 'text-blue-600 dark:text-blue-400',
    border: 'hover:border-blue-500/50'
  },
  {
    id: 'connections',
    show: true,
    label: t('system.connections'),
    value: overview.value.connections,
    icon: 'i-lucide-link',
    color: 'red',
    bg: 'bg-red-50 dark:bg-red-900/20',
    text: 'text-red-600 dark:text-red-400',
    border: 'hover:border-red-500/50'
  }
].filter(c => c.show))

const gridClasses = computed(() => {
  const count = statsCards.value.length
  if (count === 1) return 'grid-cols-1'
  if (count === 2) return 'grid-cols-1 sm:grid-cols-2'
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
})
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('route.dashboard') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('dashboard.description') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex items-center gap-2">
      <SharedDateRangePicker v-model="dateRange" size="xs" />
      <UButton icon="i-lucide-refresh-cw" variant="ghost" color="primary" :loading="loading" @click="() => refresh()" />
    </div>
  </div>

  <div class="flex-1 min-h-0 relative">
    <UScrollArea class="h-full" :ui="{ viewport: 'p-4 sm:p-6 pb-24' }">
      <div class="space-y-8">
        <!-- 1. Stats Grid -->
        <div class="grid gap-4" :class="gridClasses">
          <UCard v-for="card in statsCards" :key="card.id"
            class="transition-all duration-300 hover:shadow-lg group shadow-sm"
            :ui="{ root: ['ring-1 ring-gray-200 dark:ring-gray-800', card.border], body: 'p-3 sm:p-4' }">
            <div class="flex items-center justify-between gap-3">
              <div class="flex p-2 rounded-xl transition-transform group-hover:scale-110 shrink-0" :class="card.bg">
                <UIcon :name="card.icon" class="size-5 sm:size-6" :class="card.text" />
              </div>
              <div class="min-w-0 flex-1">
                <p
                  class="text-[10px] sm:text-[11px] text-gray-400 font-semibold uppercase tracking-wider mb-1 truncate">
                  {{ card.label }}
                </p>
                <p class="text-base sm:text-lg font-bold tracking-tight truncate">
                  {{ card.value }}
                </p>
              </div>
            </div>
          </UCard>
        </div>

        <div v-if="showFinance || showCommerce" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div class="flex flex-col space-y-6 flex-1 min-h-0">
            <LazyDashboardRevenueChart v-if="showFinance" :data="chartData" class="flex-1 min-h-0" />
            <LazyDashboardCustomerGrowthChart v-if="showCommerce" :data="chartData" class="flex-1 min-h-0" />
          </div>
          <LazyDashboardRecentOrders v-if="showCommerce" :orders="recent.orders" page-path="/commerce/orders"
            class="flex-1 min-h-0" />
          <LazyDashboardRecentCustomers v-if="showCommerce" :customers="recent.customers" class="flex-1 min-h-0" />
        </div>

        <!-- 3. Content Module Block -->
        <div v-if="showContent" class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div class="lg:col-span-4 space-y-6 flex flex-col">
            <LazyDashboardContentChart :data="chartData" />
            <LazyDashboardPerformance :performance="performance" />
          </div>
          <div v-if="showContent" class="lg:col-span-8 flex flex-col">
            <LazyDashboardRecentPosts :posts="recent.posts" />
          </div>
        </div>
      </div>
    </UScrollArea>

    <SharedAbsoluteFooter class="md:hidden">
      <SharedDateRangePicker v-model="dateRange" class="flex-1" />

      <template #right>
        <UButton :loading="loading" color="secondary" variant="soft" size="xs" icon="i-lucide-refresh-cw"
          :label="$t('common.refresh')" :ui="{
            base: 'flex-col items-center gap-0.5 py-1 px-2',
            label: 'text-[8px] font-bold truncate',
            leadingIcon: 'size-3'
          }" @click="refresh" />
      </template>
    </SharedAbsoluteFooter>
  </div>
</template>
