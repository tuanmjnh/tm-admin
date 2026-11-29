<script setup lang="ts">
const { overview, chartData, recent, loading, refresh, period } = useSupplierDashboard()
const { periodOptions } = useDashboard()
const { formatCurrency } = useCurrency()
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('suppliers.dashboard') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('supplier.description') || 'Overview of your supply performance' }}
        </div>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <UButton icon="i-lucide-refresh-cw" variant="ghost" color="primary" :loading="loading" @click="() => refresh()" />

      <UPopover :ui="{ content: 'p-4 min-w-[250px]' }">
        <UButton icon="i-lucide-filter" color="primary" variant="soft" />
        <template #content>
          <div class="space-y-3">
            <UFormField :label="$t('common.period')">
              <USelectMenu v-model="period" :items="periodOptions" value-key="value" label-key="label"
                :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full">
                <template #empty>{{ $t('common.no_data') }}</template>
              </USelectMenu>
            </UFormField>
          </div>
        </template>
      </UPopover>
    </div>
  </div>

  <div class="flex-1 min-h-0 relative">
    <UScrollArea class="h-full" :ui="{ viewport: 'p-4 sm:p-6 pb-24' }">
      <div class="space-y-6">
        <!-- Stats Grid -->
        <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <UCard>
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm text-gray-500">{{ $t('common.revenue') }}</p>
                <p class="text-2xl font-bold">
                  {{ formatCurrency(overview.revenue) }}
                </p>
              </div>
              <div class="flex p-2 bg-primary-100 dark:bg-primary-900/30 rounded-full">
                <UIcon name="i-lucide-dollar-sign" class="text-2xl text-primary-600 dark:text-primary-400" />
              </div>
            </div>
          </UCard>

          <UCard>
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm text-gray-500">{{ $t('route.orders') }}</p>
                <p class="text-2xl font-bold">{{ overview.orders }}</p>
              </div>
              <div class="flex p-2 bg-green-100 dark:bg-green-900/30 rounded-full">
                <UIcon name="i-lucide-shopping-cart" class="text-2xl text-green-600 dark:text-green-400" />
              </div>
            </div>
          </UCard>

          <UCard>
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm text-gray-500">{{ $t('route.my-items') }}</p>
                <p class="text-2xl font-bold">{{ overview.items }}</p>
              </div>
              <div class="flex p-2 bg-blue-100 dark:bg-blue-900/30 rounded-full">
                <UIcon name="i-lucide-package" class="text-2xl text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </UCard>
        </div>

        <!-- Main Chart -->
        <div class="grid grid-cols-1 gap-6">
          <LazyDashboardRevenueChart v-model:period="period" :data="chartData" />
        </div>

        <!-- Recent Orders -->
        <LazyDashboardRecentOrders :orders="recent.orders" page-path="/supplier/orders" />
      </div>
    </UScrollArea>
  </div>
  <!-- Absolute Footer (Glassmorphism) -->
  <LazySharedAbsoluteFooter>
    <template #left>
      <div class="flex items-center gap-1.5 text-gray-400">
        <UIcon name="i-lucide-check-circle" class="size-3.5 text-success" />
        <span class="italic">{{ $t('common.ready') }}</span>
      </div>
    </template>
    <template #right>
      <div v-if="loading" class="flex items-center gap-1.5 text-primary-500">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading_text') }}</span>
      </div>
    </template>
  </LazySharedAbsoluteFooter>
</template>
