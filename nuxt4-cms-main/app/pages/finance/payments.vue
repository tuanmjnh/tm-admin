<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const { payments, loading, pagination, filters, fetchPayments } = usePayment()

const debouncedFetch = useDebounceFn(() => {
  pagination.page = 1
  fetchPayments()
}, 500)

watch(() => filters.q, () => {
  debouncedFetch()
})

watch([() => filters.status, () => filters.method], () => {
  pagination.page = 1
  fetchPayments()
}, { deep: true })

onMounted(() => {
  fetchPayments()
})

const columns = [
  { key: 'code', label: t('common.code') },
  { key: 'createdAt', label: t('common.date_time') },
  { key: 'gatewayTransactionId', label: t('finance.trans_id') },
  { key: 'method', label: t('finance.method') },
  { key: 'amount', label: t('finance.amount') },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '' }
]
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0">
        <h1 class="text-lg md:text-xl font-bold truncate">{{ $t('finance.payment_gateway') }}</h1>
        <div class="text-sm text-gray-500 font-normal truncate">
          {{ $t('finance.payment_desc') }}
        </div>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <UButton icon="i-lucide-refresh-cw" :loading="loading.list" variant="ghost" @click="fetchPayments" />
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filters.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }">
      <template v-if="filters.q?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="filters.q = ''" />
        </UTooltip>
      </template>
    </UInput>
    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('finance.method')">
            <USelect v-model="filters.method" :items="[
              { label: $t('common.all'), value: null },
              { label: $t('checkout.cod'), value: 'cod' },
              { label: 'Online', value: 'online' }
            ]" class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filters.status" :items="[
              { label: $t('common.all'), value: null },
              { label: $t('status.pending'), value: 'pending' },
              { label: $t('status.success'), value: 'success' },
              { label: $t('status.failed'), value: 'failed' }
            ]" class="w-full" />
          </UFormField>
        </div>
      </template>
    </UPopover>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="payments" :columns="columns" :loading="loading.list">
      <!-- Desktop Slots -->
      <template #code="{ item }">
        <span class="font-mono text-xs">{{ item.code }}</span>
      </template>

      <template #createdAt="{ item }">
        {{ formatDate(item.createdAt) }}
      </template>

      <template #method="{ item }">
        <UBadge variant="outline">{{ item.method }}</UBadge>
      </template>

      <template #amount="{ item }">
        <span class="font-bold">{{ formatCurrency(item.amount) }}</span>
      </template>

      <template #status="{ item }">
        <UBadge :color="item.status === 'success' ? 'success' : (item.status === 'pending' ? 'warning' : 'error')">
          {{ $t('status.' + item.status) || item.status }}
        </UBadge>
      </template>

      <template #actions="{ item }">
        <!-- Trace / Debug -->
        <UTooltip :text="$t('finance.view_gateway_response')">
          <UButton variant="ghost" icon="i-lucide-code" size="xs" />
        </UTooltip>
      </template>

      <!-- Mobile Slot -->
      <template #mobile-content="{ item }">
        <div class="flex justify-between items-start gap-3">
          <div class="flex flex-col gap-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-mono text-[10px] text-gray-400">{{ item.code }}</span>
              <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="font-bold text-sm truncate">{{ item.gatewayTransactionId || '-' }}</span>
              <UBadge size="xs" variant="outline">{{ item.method }}</UBadge>
            </div>
            <div class="mt-1">
              <UBadge size="xs"
                :color="item.status === 'success' ? 'success' : (item.status === 'pending' ? 'warning' : 'error')">
                {{ $t('status.' + item.status) || item.status }}
              </UBadge>
            </div>
          </div>
          <div class="flex flex-col items-end gap-1 shrink-0">
            <span class="font-bold text-base">{{ formatCurrency(item.amount) }}</span>
            <UButton variant="ghost" icon="i-lucide-code" size="xs" color="neutral" />
          </div>
        </div>
      </template>
      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-0.5 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-2 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="!loading.list">{{ payments.length || 0 }} {{ $t('common.records') }}</span>
      <USkeleton v-else class="h-4 w-12" />
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.scroll_load') }}</span>
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end">
      <div class="p-0 sm:p-4 flex justify-end" v-if="pagination.total > 0">
        <UPagination v-model:page="pagination.page" :items-per-page="pagination.limit" :total="pagination.total"
          @change="fetchPayments" />
      </div>
    </div>
  </div>
</template>
