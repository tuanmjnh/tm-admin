<script setup lang="ts">
const props = defineProps<{
  partnerId: string
  partnerType: 'Customer' | 'Supplier'
}>()

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const {
  partnerTransactions,
  loading,
  nextCursors,
  fetchPartnerTransactions
} = useFinanceReport()

const fetchTransactions = (loadMore = false) => {
  fetchPartnerTransactions({
    partnerId: props.partnerId,
    partnerType: props.partnerType,
    loadMore
  })
}

onMounted(() => {
  fetchTransactions()
})

watch(() => props.partnerId, () => {
  fetchTransactions()
})

const columns = [
  { key: 'createdAt', label: t('common.date'), class: 'w-32' },
  { key: 'code', label: t('common.code'), class: 'w-40' },
  { key: 'type', label: t('finance.type'), class: 'w-32' },
  { key: 'change', label: t('finance.amount'), class: 'text-right w-40' },
  { key: 'balance', label: t('finance.balance') || 'Balance', class: 'text-right font-black w-44' }
]

const getRecordLabel = (item: any) => {
  if (!item) return ''
  if (item.recordType === 'order')
    return props.partnerType === 'Customer' ? t('finance.order_placed') : t('finance.import')
  return t('finance.payment') // t(`finance.category_${item.category}`) || item.category
}

const getRecordIcon = (item: any) => {
  if (item.recordType === 'order') return 'i-lucide-shopping-cart'
  return item.change > 0 ? 'i-lucide-arrow-up-right' : 'i-lucide-arrow-down-left'
}

const showDetail = ref(false)
const selectedItem = ref<any>(null)

const openDetail = (item: any) => {
  selectedItem.value = item
  showDetail.value = true
}
</script>

<template>
  <div class="flex-1 min-h-0 relative overflow-hidden flex flex-col">
    <LazyGridList :items="partnerTransactions" :columns="columns" :loading="loading.partnerTransactions"
      item-key="createdAt" :can-load-more="!!nextCursors.partnerTransactions" @load-more="fetchTransactions(true)"
      @click="openDetail">
      <!-- Desktop Slots -->
      <template #createdAt="{ item }">
        <div class="flex flex-col py-1">
          <span class="text-xs font-bold text-gray-900 dark:text-white">
            {{ formatDate(item.createdAt, 'dd/MM/yyyy') }}
          </span>
          <span class="text-[10px] text-gray-400 font-mono">
            {{ formatDate(item.createdAt, 'HH:mm') }}
          </span>
        </div>
      </template>

      <template #code="{ item }">
        <div class="flex items-center gap-2">
          <span class="text-xs font-mono truncate max-w-[120px]" :title="item.code || item.referenceCode">
            {{ item.code || item.referenceCode }}
          </span>
        </div>
      </template>

      <template #type="{ item }">
        <div class="flex items-center gap-2">
          <div :class="[
            'p-1.5 rounded-lg shrink-0',
            item.change > 0 ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
          ]">
            <UIcon :name="getRecordIcon(item)" class="flex size-3.5" />
          </div>
          <span class="text-xs font-medium text-primary truncate">
            {{ getRecordLabel(item) }}
          </span>
        </div>
      </template>

      <template #change="{ item }">
        <span :class="[
          'font-bold text-sm tabular-nums',
          item.change > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
        ]">
          {{ item.change > 0 ? '+' : '' }}{{ formatCurrency(item.change) }}
        </span>
      </template>

      <template #balance="{ item }">
        <span class="font-black text-sm tabular-nums text-sky-600">
          {{ formatCurrency(item.balance) }}
        </span>
      </template>

      <!-- Mobile Slot -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3">
          <div class="flex justify-between items-start">
            <div class="flex items-center gap-3">
              <div :class="[
                'p-2 rounded-xl shrink-0',
                item.change > 0 ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
              ]">
                <UIcon :name="getRecordIcon(item)" class="flex size-5" />
              </div>
              <div class="flex flex-col min-w-0">
                <span class="font-bold text-sm text-gray-900 dark:text-white truncate">
                  {{ item.code || item.referenceCode }}
                </span>
                <span class="text-[10px] text-gray-400 font-medium">
                  <span>{{ formatDate(item.createdAt) }}</span> •
                  <span class="text-primary">{{ getRecordLabel(item) }}</span>
                </span>
              </div>
            </div>
            <!-- <div class="flex flex-col items-end">
                <span :class="[
                  'text-sm font-black tabular-nums leading-tight',
                  item.change > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'
                ]">
                  {{ item.change > 0 ? '+' : '' }}{{ formatCurrency(item.change) }}
                </span>
                <span class="text-[10px] uppercase font-bold text-gray-400 tracking-widest mt-0.5">
                  {{ t('finance.amount') }}
                </span>
              </div> -->
          </div>
          <div
            class="flex items-center justify-between px-3 py-2 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-800">
            <span class="text-[10px] font-black tabular-nums text-gray-400 uppercase tracking-wider">
              {{ t('finance.amount') || 'Amount' }}
            </span>
            <span :class="[
              'font-black text-sm tabular-nums',
              item.change > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
            ]">
              {{ item.change > 0 ? '+' : '' }}{{ formatCurrency(item.change) }}
            </span>
          </div>

          <div
            class="flex items-center justify-between px-3 py-2 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-100 dark:border-gray-800">
            <span class="text-[10px] uppercase font-black text-gray-400 tracking-wider">
              {{ t('finance.balance', 'Balance after tx') }}
            </span>
            <span class="font-black text-sm tabular-nums text-sky-600">
              {{ formatCurrency(item.balance) }}
            </span>
          </div>
        </div>
      </template>

      <template #last-item>
        <div class="h-4 w-full" />
      </template>
    </LazyGridList>

    <LazyBaseResponsiveSlideover v-model="showDetail" :title="getRecordLabel(selectedItem)"
      :ui="{ body: 'p-0 overflow-y-auto', content: 'w-screen sm:max-w-4xl' }">
      <template #content v-if="selectedItem?.recordType === 'order'">
        <LazyCommerceOrdersDetails v-if="partnerType === 'Customer'" :id="selectedItem._id" is-slideover
          class="border-0 shadow-none" @close="showDetail = false" />
        <LazyInventoryPurchaseOrdersOrderDetails v-else :id="selectedItem._id" @close="showDetail = false" />
      </template>
      <template #body v-else>
        <div class="h-full">
          <LazyFinanceTransactionDetails :transaction="selectedItem" class="p-6" />
        </div>
      </template>
    </LazyBaseResponsiveSlideover>
  </div>
</template>
