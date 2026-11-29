<script setup lang="ts">
definePageMeta({ layout: 'customer' })

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const localePath = useLocalePath()

const {
  quotations,
  loading,
  canLoadMore,
  fetchQuotations
} = useCustomerQuotation()

const getStatusBadge = (status: string) => {
  const map: Record<string, { label: string, color: 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info' }> = {
    draft: { label: t('status.draft'), color: 'neutral' },
    submitted: { label: t('status.submitted'), color: 'warning' },
    quoted: { label: t('status.quoted'), color: 'info' },
    revision_requested: { label: t('status.revision_requested'), color: 'warning' },
    confirmed: { label: t('status.confirmed'), color: 'success' },
    converted: { label: t('status.converted'), color: 'primary' },
    rejected: { label: t('status.rejected'), color: 'error' },
    expired: { label: t('status.expired'), color: 'neutral' },
    cancelled: { label: t('status.cancelled'), color: 'error' }
  }
  return map[status] || { label: status, color: 'neutral' }
}

onMounted(() => {
  fetchQuotations({}, true)
})
</script>

<template>
  <div class="space-y-6 w-full mx-auto py-6 px-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <UIcon name="i-lucide-file-text" class="size-6 text-primary" />
          {{ $t('quotations.customer_title') }}
        </h1>
        <p class="text-sm text-gray-500">{{ $t('quotations.create_desc') }}</p>
      </div>

      <UButton :to="localePath('/customer/quotations/create')" variant="soft" icon="i-lucide-plus" color="primary"
        :label="$t('quotations.request_quote')" />
    </div>

    <div v-if="loading && !quotations.length" class="text-center py-12">
      <UIcon name="i-lucide-loader-circle" class="size-8 animate-spin mx-auto text-primary mb-2" />
      <p class="text-sm text-gray-500">{{ $t('common.refreshing') }}</p>
    </div>

    <div v-else-if="!quotations.length"
      class="text-center py-12 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-xl">
      <UIcon name="i-lucide-inbox" class="size-12 mx-auto text-gray-300 dark:text-gray-600 mb-3" />
      <h3 class="text-base font-semibold text-gray-900 dark:text-white">{{ $t('quotations.empty') }}</h3>
      <p class="text-sm text-gray-500 max-w-sm mx-auto mt-1 mb-4">
        {{ $t('quotations.request_quote_desc') }}
      </p>
      <UButton :to="localePath('/customer/quotations/create')" variant="soft" icon="i-lucide-plus" color="primary"
        :label="$t('quotations.request_quote')" />
    </div>

    <div v-else class="space-y-4">
      <div v-for="q in quotations" :key="q._id"
        class="p-5 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-primary/50 transition-all shadow-sm">
        <div
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 pb-3">
          <div class="flex items-center gap-2">
            <span class="font-bold text-gray-900 dark:text-white">{{ q.code }}</span>
            <UBadge color="neutral" variant="subtle" size="xs">v{{ q.version || 1 }}</UBadge>
            <UBadge :color="getStatusBadge(q.status).color" variant="subtle" size="sm">
              {{ getStatusBadge(q.status).label }}
            </UBadge>
          </div>
          <div class="text-xs text-gray-400">
            {{ formatDate(q.createdAt) }}
          </div>
        </div>

        <div class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="text-sm text-gray-600 dark:text-gray-400">
            <span class="font-medium text-gray-900 dark:text-white">{{ q.items?.length || 0 }}</span> {{
              $t('quotations.items') }}
            <span v-if="q.items?.[0]" class="text-gray-500">
              ({{ q.items[0].itemName }}<span v-if="(q.items?.length || 0) > 1">, ...</span>)
            </span>
          </div>

          <div class="text-right">
            <div class="text-xs text-gray-400">{{ $t('quotations.total_amount') }}</div>
            <div class="text-lg font-bold text-primary">
              {{ q.totalAmount ? formatCurrency(q.totalAmount) : '-' }}
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-800">
          <div class="text-xs text-gray-400 truncate max-w-md">
            {{ q.customerNote ? `${$t('quotations.customer_note')}: ${q.customerNote}` : '' }}
          </div>
          <UButton size="sm" color="primary" variant="soft" icon="i-lucide-arrow-right"
            :to="localePath(`/customer/quotations/${q._id}`)" :label="$t('common.details')" />
        </div>
      </div>

      <div v-if="canLoadMore" class="text-center pt-4">
        <UButton variant="soft" color="neutral" :label="$t('common.more')" :loading="loading"
          @click="fetchQuotations({}, false)" />
      </div>
    </div>
  </div>
</template>
