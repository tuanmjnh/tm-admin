<script setup lang="ts">
const props = defineProps<{
  transaction: any
}>()

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const { getPaymentMethodLabel, getRefModelLabel, getPaymentTypeLabel } = useTransaction()
const { getOptionTitle } = useSystemData()

const items = computed(() => {
  const tx = props.transaction
  if (!tx) return []
  return [
    { label: t('common.code'), value: tx.code, copyable: true, icon: 'i-lucide-hash' },
    { label: t('common.created_by'), value: tx.createdBy, icon: 'i-lucide-user', isUser: true },
    { label: t('common.date'), value: formatDate(tx.createdAt), icon: 'i-lucide-calendar' },
    { label: t('finance.amount'), value: formatCurrency(tx.amount || 0), isAmount: true, type: tx.type, icon: 'i-lucide-banknote' },
    { label: t('finance.type'), value: getPaymentTypeLabel(tx.type), isBadge: true, type: tx.type, icon: 'i-lucide-arrow-right-left' },
    { label: t('common.category'), value: getOptionTitle('transaction_category', tx.category), icon: 'i-lucide-tag' },
    { label: t('finance.source'), value: t(`finance.sources.${tx.source || 'admin'}`), icon: 'i-lucide-database' },
    { label: t('finance.method'), value: getPaymentMethodLabel(tx.method), icon: 'i-lucide-credit-card' },
    { label: t('finance.ref_model'), value: getRefModelLabel(tx.referenceModel), icon: 'i-lucide-layers' },
    { label: t('finance.ref_code'), value: tx.referenceCode, copyable: true, isRef: true, icon: 'i-lucide-link-2' }
  ].filter(i => i.value)
})

const toast = useToast()
const copyText = (text: string) => {
  navigator.clipboard.writeText(text)
  toast.add({ title: t('common.copied') || 'Copied', description: text, color: 'success' })
}
</script>

<template>
  <div class="space-y-6">
    <!-- Main Info Card -->
    <div
      class="bg-gray-50/50 dark:bg-gray-800/30 rounded-2xl border border-gray-100 dark:border-gray-800 overflow-hidden shadow-sm p-5 space-y-4">
      <div v-for="item in items" :key="item.label"
        class="flex items-center justify-between gap-4 py-2 border-b border-gray-100 dark:border-gray-800 last:border-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="flex p-1.5 rounded-lg bg-primary/10 text-primary">
            <UIcon :name="item.icon" class="w-4 h-4" />
          </div>
          <span class="text-xs text-gray-500 font-medium truncate uppercase tracking-wider">
            {{ item.label }}
          </span>
        </div>
        <div class="flex items-center gap-2 max-w-[60%] justify-end">
          <template v-if="item.isBadge">
            <UBadge :color="item.type === 'in' ? 'success' : 'error'" variant="soft" size="sm"
              class="rounded-full font-bold px-3">
              {{ item.type === 'in' ? $t('finance.income') : $t('finance.expense') }}
            </UBadge>
          </template>
          <template v-else-if="item.isAmount">
            <span
              :class="['font-black tabular-nums', item.type === 'in' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400']">
              {{ item.type === 'in' ? '+' : '-' }} {{ item.value }}
            </span>
          </template>
          <template v-else-if="item.isUser">
            <UAvatar :src="getImage(item.value?.profile?.avatar)"
              :alt="item.value?.profile?.fullName || item.value?.username || item.value?.email" size="3xs" />
            <span class="text-sm font-semibold truncate">
              {{ item.value?.profile?.fullName || item.value?.username || item.value?.email }}
            </span>
          </template>
          <template v-else>
            <span class="text-sm font-semibold truncate">{{ item.value }}</span>
            <UButton v-if="item.copyable" icon="i-lucide-copy" color="neutral" variant="link" size="xs"
              @click="copyText(item.value)" />
          </template>
        </div>
      </div>
    </div>

    <!-- Note Section -->
    <div v-if="transaction.note" class="bg-primary/5 p-4 rounded-xl border border-primary/10">
      <div class="flex items-center gap-2 mb-2">
        <UIcon name="i-lucide-sticky-note" class="w-4 h-4 text-primary" />
        <span class="text-xs font-black text-primary/70 uppercase tracking-widest">{{ $t('common.note') }}</span>
      </div>
      <p class="text-xs leading-relaxed italic text-gray-600 dark:text-gray-400 whitespace-pre-wrap">
        {{ transaction.note }}
      </p>
    </div>
  </div>
</template>
