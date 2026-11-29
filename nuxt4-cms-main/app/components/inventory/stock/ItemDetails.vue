<script setup lang="ts">
const props = defineProps<{
  itemId: string
  variantId?: string
  uom?: string
}>()
const { t } = useI18n()
const { getLocalizedValue } = useContentLocale()
const {
  fetchStockDetails,
  fetchTransactions,
  transactions: globalTransactions,
  canLoadMoreTransactions,
  loading: inventoryLoading
} = useAdminInventory()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const localePath = useLocalePath()

// Use stock-details API for inventory levels (don't need pagination here, just snapshot)
const { data: stockData, pending, refresh } = await useAsyncData(
  `stock-details-${props.itemId}-${props.variantId || 'all'}`,
  () => fetchStockDetails(props.itemId, props.variantId)
)

// Fetch transactions manually to support load-more
const loadTransactions = (reset = false) => {
  fetchTransactions({
    itemId: props.itemId,
    variantId: props.variantId || undefined,
    limit: 10
  }, reset)
}

onMounted(() => {
  loadTransactions(true)
})

watch(() => props.itemId, () => {
  loadTransactions(true)
})

watch(() => props.variantId, () => {
  loadTransactions(true)
})

const inventories = computed(() => stockData.value?.data || [])
const variantsStock = computed(() => stockData.value?.variantsStock || [])
const lastSupplier = computed(() => stockData.value?.lastSupplier)
const potentialSuppliers = computed(() => stockData.value?.potentialSuppliers || [])
const transactions = computed(() => globalTransactions.value || [])

const columns = computed(() => [
  { key: 'warehouse', label: t('inventory.warehouse'), class: 'flex-1 min-w-[150px]' },
  { key: 'quantityOnHand', label: t('inventory.on_hand') || 'On Hand', class: 'w-24 text-center' },
  { key: 'quantityReserved', label: t('inventory.reserved') || 'Reserved', class: 'w-24 text-center' },
  { key: 'available', label: t('inventory.available') || 'Available', class: 'w-24 text-center' },
  { key: 'quantityIncoming', label: t('inventory.incoming') || 'Incoming', class: 'w-24 text-center' }
])

const variantColumns = computed(() => [
  { key: 'variant', label: t('common.name'), class: 'flex-1 min-w-[150px]' },
  { key: 'onHand', label: t('inventory.on_hand'), class: 'w-24 text-center' },
  { key: 'reserved', label: t('inventory.reserved'), class: 'w-24 text-center' },
  { key: 'available', label: t('inventory.available'), class: 'w-24 text-center overflow-visible' },
  { key: 'incoming', label: t('inventory.incoming') || 'Incoming', class: 'w-24 text-center' }
])

const transactionColumns = computed(() => [
  { key: 'warehouse', label: t('inventory.warehouse'), class: 'min-w-[50px] flex-1' },
  { key: 'createdAt', label: t('common.created_at'), class: 'w-36 shrink-0' },
  { key: 'type', label: t('common.type'), class: 'w-28 shrink-0' },
  { key: 'quantity', label: t('common.quantity'), class: 'w-39 shrink-0 text-center justify-center' },
  { key: 'unitCost', label: t('products.last_import_price'), class: 'w-50 shrink-0 text-right justify-end' }
])

const variantRowClass = (item: any) => {
  if (item.isTotal) return 'bg-gray-100/50 dark:bg-gray-800/50 font-bold'
  if (props.variantId && item._id === props.variantId) return 'bg-primary-50/50 dark:bg-primary-900/10 ring-1 ring-inset ring-primary-500/20'
  return ''
}
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const openPreviewModal = (file: any) => {
  previewFile.value = file
  isPreviewOpen.value = true
}
</script>

<template>
  <div class="h-full flex flex-col gap-6">
    <!-- Suppliers Info -->
    <div class="space-y-3">
      <!-- Last Supplier -->
      <div v-if="lastSupplier"
        class="p-4 bg-sky-50 dark:bg-sky-900/10 rounded-xl flex items-center justify-between border border-sky-100 dark:border-sky-800/50 shadow-sm transition-all hover:shadow-md">
        <div class="flex items-center gap-4">
          <div
            class="w-12 h-12 rounded-full bg-white dark:bg-gray-800 border border-sky-100 dark:border-sky-800 flex items-center justify-center shadow-inner">
            <UIcon name="i-lucide-truck" class="w-6 h-6 text-sky-600 dark:text-sky-400" />
          </div>
          <div>
            <div class="text-[10px] uppercase tracking-widest text-sky-500 font-bold mb-0.5">
              {{ $t('inventory.last_supplier') || 'Last Supplier' }}
            </div>
            <div class="font-bold text-gray-900 dark:text-gray-100 text-base leading-tight">
              <!-- <NuxtLink :to="localePath(`/inventory/suppliers/${lastSupplier._id}`)">{{ lastSupplier.title }}</NuxtLink> -->
              {{ lastSupplier.title }}
            </div>
            <div v-if="lastSupplier.phone" class="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
              <UIcon name="i-lucide-phone" class="w-3 h-3" />
              {{ lastSupplier.phone }}
            </div>
          </div>
        </div>
        <div v-if="lastSupplier.code"
          class="text-[10px] font-mono px-2 py-1 bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700 text-gray-500 shadow-sm">
          {{ lastSupplier.code }}
        </div>
      </div>

      <!-- Other Potential Suppliers -->
      <div v-if="potentialSuppliers.length > 0" class="px-1">
        <div class="text-[11px] font-semibold text-gray-400 mb-2 uppercase tracking-wider flex items-center gap-2">
          <UIcon name="i-lucide-users" class="w-3.5 h-3.5" />
          {{ $t('inventory.potential_suppliers') || 'Potential Suppliers' }}
        </div>
        <div class="flex flex-wrap gap-2">
          <template v-for="s in potentialSuppliers" :key="s._id">
            <UBadge variant="soft" color="neutral"
              class="cursor-default py-1.5 px-3 rounded-lg border border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/80 transition-colors">
              <div class="flex flex-col items-start gap-0.5">
                <span class="font-medium text-gray-700 dark:text-gray-300">{{ s.title }}</span>
                <span v-if="s.phone" class="text-[10px] flex items-center gap-1 opacity-70">
                  <UIcon name="i-lucide-phone" class="w-2.5 h-2.5" />
                  {{ s.phone }}
                </span>
              </div>
            </UBadge>
          </template>
        </div>
      </div>
    </div>

    <!-- Variant-wise Summary -->
    <div v-if="variantsStock.length > 1 || (variantsStock.length === 1 && variantsStock[0]._id !== 'default')"
      class="space-y-3">
      <div class="font-semibold text-gray-400 px-1 uppercase tracking-wider flex items-center gap-2">
        <UIcon name="i-lucide-layers" class="w-3.5 h-3.5" />
        {{ $t('products.variants') }}
      </div>
      <LazyGridList :items="(variantsStock as any[])" :columns="variantColumns" :loading="pending" hide-pagination
        :row-class="variantRowClass">
        <template #variant="{ item }">
          <div class="flex flex-col gap-1 py-1">
            <span v-if="item.isTotal" class="text-xs font-bold text-primary-600 uppercase tracking-tight">
              {{ $t('common.total') || 'TOTAL' }}
            </span>
            <span v-else class="text-xs font-mono text-gray-500 uppercase leading-none">{{ item.sku }}</span>

            <div v-if="item.attributes?.length" class="flex gap-1 flex-wrap">
              <UBadge v-for="(attr, idx) in item.attributes" :key="idx" size="xs" variant="soft"
                :color="item.isTotal ? 'primary' : 'neutral'" class="px-1.5 py-0">
                {{ attr.v }}
              </UBadge>
            </div>
            <span v-else-if="item.isBase" class="text-sm font-medium text-gray-400 italic">
              {{ $t('inventory.unassigned') || 'Unassigned / Base' }}
            </span>
            <span v-else-if="item._id === 'default'" class="text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ $t('common.default') }}
            </span>
          </div>
        </template>

        <template #onHand="{ item }">
          <span class="text-sm font-bold">{{ $n(item.onHand) }}</span>
          <span class="text-xs font-mono text-gray-500 pl-1">{{ props.uom }}</span>
        </template>

        <template #reserved="{ item }">
          <span :class="['text-sm', item.reserved > 0 ? 'text-orange-500 font-medium' : 'text-gray-400']">
            {{ $n(item.reserved) }}
          </span>
          <span class="text-xs font-mono text-gray-500 pl-1">{{ props.uom }}</span>
        </template>

        <template #available="{ item }">
          <!-- <UBadge :color="item.available <= 0 ? 'error' : 'success'" variant="subtle" size="sm"
            class="font-bold min-w-10 justify-center">
            {{ $n(item.available) }}
          </UBadge> -->
          <span class="text-sm font-bold text-sky-500">{{ $n(item.available) }}</span>
          <span class="text-xs font-mono text-gray-500 pl-1">{{ props.uom }}</span>
        </template>

        <template #incoming="{ item }">
          <span :class="['text-sm font-medium', item.incoming > 0 ? 'text-info-600' : 'text-gray-300']">
            {{ item.incoming > 0 ? `+${$n(item.incoming)}` : '-' }}
          </span>
        </template>

        <template #mobile-content="{ item }">
          <div class="flex items-center justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
              <span class="text-[10px] font-mono text-gray-400 uppercase truncate">{{ item.sku }}</span>
              <div v-if="item.attributes?.length" class="flex gap-1 flex-wrap">
                <UBadge v-for="(attr, idx) in item.attributes" :key="idx" size="xs" variant="soft" color="neutral"
                  class="px-1 py-0 h-4">
                  {{ attr.v }}
                </UBadge>
              </div>
              <span v-else-if="item._id === 'default'" class="text-sm font-medium">
                {{ $t('common.default') }}
              </span>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              <div class="flex flex-col items-end">
                <span class="text-[9px] text-gray-400 uppercase tracking-tighter">
                  {{ $t('inventory.on_hand') }}
                </span>
                <div class="flex items-center gap-1">
                  <span class="text-sm font-bold">{{ $n(item.onHand) }}</span>
                  <span class="text-xs font-mono text-gray-500">{{ props.uom }}</span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </LazyGridList>
    </div>

    <!-- Warehouse Breakdown -->
    <div class="space-y-3">
      <div class="font-semibold text-gray-400 px-1 uppercase tracking-wider flex items-center gap-2">
        <UIcon name="i-lucide-map-pin" class="w-3.5 h-3.5" />
        {{ $t('inventory.stock_by_warehouse') }}
      </div>
      <LazyGridList :items="(inventories as any[])" :columns="columns" :loading="pending" @refresh="refresh"
        hide-pagination>
        <template #warehouse="{ item }">
          <div class="flex items-center gap-3 py-1">
            <UAvatar :src="getImage(item?.warehouseAvatar)" size="md" :alt="getLocalizedValue(item?.warehouseName)"
              @click.stop="openPreviewModal(item.warehouseAvatar)" />
            <div class="flex flex-col gap-0.5 py-1">
              <span class="text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase">
                {{ item.warehouseName }}
              </span>
              <span v-if="item.warehouseCode" class="text-[10px] font-mono text-gray-500 uppercase tracking-tighter">
                {{ item.warehouseCode }}
              </span>
            </div>
          </div>
        </template>

        <template #quantityOnHand="{ item }">
          <div class="text-center text-sm font-medium">{{ $n(item.quantityOnHand) }}</div>
          <span class="text-xs font-mono text-gray-500 pl-1">{{ props.uom }}</span>
        </template>

        <template #quantityReserved="{ item }">
          <div class="text-center text-sm font-medium text-orange-500">{{ $n(item.quantityReserved) }}</div>
          <span class="text-xs font-mono text-gray-500 pl-1">{{ props.uom }}</span>
        </template>

        <template #available="{ item }">
          <div class="flex justify-center items-center">
            <span class="text-sm font-medium text-sky-500">
              {{ $n((item.quantityOnHand || 0) - (item.quantityReserved || 0)) }}
            </span>
            <span class="text-sm font-mono text-gray-500 pl-1">{{ props.uom }}</span>
          </div>
        </template>

        <template #quantityIncoming="{ item }">
          <div
            :class="['text-center text-sm font-bold', (item.quantityIncoming > 0) ? 'text-blue-500' : 'text-gray-300']">
            {{ item.quantityIncoming > 0 ? `+${$n(item.quantityIncoming)}` : '-' }}
          </div>
        </template>

        <!-- Mobile Content -->
        <template #mobile-content="{ item }">
          <div class="flex justify-between items-start mb-2">
            <div class="flex flex-col">
              <span class="text-sm font-semibold uppercase">
                {{ item.warehouseName }}
              </span>
              <span v-if="item.warehouseCode" class="text-[10px] font-mono text-gray-500 uppercase">
                {{ item.warehouseCode }}
              </span>
            </div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
            <div class="flex flex-col items-center">
              <span class="text-gray-500 text-[10px] mb-1 uppercase tracking-tight">
                {{ t('inventory.on_hand') }}
              </span>
              <div class="flex items-center gap-1">
                <span class="font-bold">{{ $n(item.quantityOnHand) }}</span>
                <span class="text-sm font-mono text-gray-500">
                  {{ props.uom }}
                </span>
              </div>
            </div>
            <div class="flex flex-col items-center border-x border-gray-200 dark:border-gray-700">
              <span class="text-gray-500 text-[10px] mb-1 uppercase tracking-tight">
                {{ t('inventory.reserved') }}</span>
              <div class="flex items-center gap-1">
                <span class="text-orange-500 font-medium">
                  {{ $n(item.quantityReserved) }}
                </span>
                <span class="text-sm font-mono text-gray-500">
                  {{ props.uom }}
                </span>
              </div>
            </div>
            <div class="flex flex-col items-center">
              <span class="text-[10px] mb-1 text-green-600 uppercase tracking-tight">
                {{ t('inventory.available') }}
              </span>
              <div class="flex items-center gap-1">
                <span class="text-green-600 font-medium">
                  {{ $n((item.quantityOnHand || 0) - (item.quantityReserved || 0)) }}
                </span>
                <span class="text-sm font-mono text-gray-500">
                  {{ props.uom }}
                </span>
              </div>
            </div>
            <div class="flex flex-col items-center">
              <span class="text-[10px] mb-1 text-blue-500 uppercase tracking-tight">
                {{ t('inventory.incoming') }}
              </span>
              <div class="flex items-center gap-1">
                <span class="text-blue-500 font-bold">
                  {{ item.quantityIncoming > 0 ? `+${$n(item.quantityIncoming)}` : '-' }}
                </span>
                <span class="text-sm font-mono text-gray-500">
                  {{ props.uom }}
                </span>
              </div>
            </div>
          </div>
        </template>
      </LazyGridList>
    </div>

    <!-- Transaction History (Last 10) -->
    <div class="space-y-3 pb-8">
      <div
        class="text-[11px] font-semibold text-gray-400 px-1 uppercase tracking-wider flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-history" class="w-3.5 h-3.5" />
          {{ t('common.history') }}
        </div>
      </div>
      <LazyGridList :items="(transactions as any[])" :columns="transactionColumns" :loading="inventoryLoading.list"
        :has-more="canLoadMoreTransactions" @load-more="() => loadTransactions(false)"
        @refresh="() => loadTransactions(true)">
        <template #createdAt="{ item }">
          <div class="text-[11px] text-gray-500 whitespace-nowrap">
            {{ formatDate(item.createdAt) }}
          </div>
        </template>

        <template #type="{ item }">
          <UBadge :color="item.quantityChange > 0 ? 'success' : 'error'" variant="soft" size="sm" class="capitalize">
            {{ item.type?.replace('_', ' ') }}
          </UBadge>
        </template>

        <template #quantity="{ item }">
          <div class="text-center">
            <span :class="['text-sm font-bold', item.quantityChange > 0 ? 'text-green-600' : 'text-red-600']">
              {{ item.quantityChange > 0 ? '+' : '' }}{{ item.quantityChange }}
            </span>
          </div>
        </template>

        <template #unitCost="{ item }">
          <div class="flex flex-col items-end">
            <span class="text-xs font-medium">{{ formatCurrency(item.unitCost) }}</span>
            <span v-if="item.totalValue" class="text-[10px] text-gray-400">
              Σ {{ formatCurrency(Math.abs(item.totalValue)) }}
            </span>
          </div>
        </template>

        <template #warehouse="{ item }">
          <span class="text-xs text-gray-600">{{ item.warehouseId?.title || item.warehouseId?.name }}</span>
        </template>

        <template #mobile-content="{ item }">
          <div class="flex flex-col gap-2">
            <div class="flex justify-between items-start">
              <div class="flex flex-col">
                <span class="text-[10px] text-gray-400 uppercase tracking-tighter">
                  {{ formatDate(item.createdAt) }}
                </span>
                <span class="text-xs font-bold uppercase">{{ item.type?.replace('_', ' ') }}</span>
              </div>
              <div class="flex flex-col items-end">
                <span :class="['text-sm font-black', item.quantityChange > 0 ? 'text-green-600' : 'text-red-600']">
                  {{ item.quantityChange > 0 ? '+' : '' }}{{ item.quantityChange }}
                </span>
                <span class="text-[10px] text-gray-400">{{ formatCurrency(item.unitCost) }}</span>
              </div>
            </div>
            <div v-if="item.imeiCodes?.length" class="flex flex-wrap gap-1">
              <UBadge v-for="imei in item.imeiCodes" :key="imei" size="xs" variant="outline" color="neutral"
                class="font-mono text-[9px] px-1 py-0">
                {{ imei }}
              </UBadge>
            </div>
          </div>
        </template>
      </LazyGridList>
    </div>
    <!-- Preview Modal -->
    <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
  </div>
</template>
