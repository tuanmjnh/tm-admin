<script setup lang="ts">
import { useDebounceFn, useInfiniteScroll } from '@vueuse/core'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void
  (e: 'select', order: any): void
}>()

const isOpen = computed({
  get: () => props.open,
  set: (val: boolean) => emit('update:open', val)
})

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()

const orders = ref<any[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const searchQuery = ref('')
const nextCursor = ref<string | null>(null)
const canLoadMore = ref(false)
const scrollContainerRef = ref<HTMLElement | null>(null)

const fetchOrdersList = async (reset = false) => {
  if (reset) {
    if (loading.value) return
    loading.value = true
    nextCursor.value = null
  } else {
    if (loadingMore.value || !canLoadMore.value) return
    loadingMore.value = true
  }

  try {
    const res: any = await $api('/api/v1/admin/commerce/orders/list', {
      method: 'POST',
      body: {
        q: searchQuery.value || undefined,
        cursor: reset ? undefined : (nextCursor.value || undefined),
        limit: 15
      }
    })

    const newItems = res?.data || []
    if (reset) {
      orders.value = newItems
    } else {
      const existingIds = new Set(orders.value.map(o => String(o._id)))
      orders.value = [...orders.value, ...newItems.filter((o: any) => !existingIds.has(String(o._id)))]
    }

    nextCursor.value = res?.nextCursor || null
    canLoadMore.value = !!res?.nextCursor
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

const onSearchDebounced = useDebounceFn(() => {
  fetchOrdersList(true)
}, 350)

watch(searchQuery, () => {
  onSearchDebounced()
})

watch(() => props.open, (openVal) => {
  if (openVal) {
    fetchOrdersList(true)
  }
})

useInfiniteScroll(scrollContainerRef, () => {
  if (canLoadMore.value && !loading.value && !loadingMore.value) {
    fetchOrdersList(false)
  }
}, { distance: 50 })

const handleSelect = (order: any) => {
  emit('select', order)
  isOpen.value = false
}

const getCustomerName = (order: any) => {
  if (order.shippingAddress?.fullName) return order.shippingAddress.fullName
  const cust = order.customerId
  if (typeof cust === 'object') {
    return cust?.userId?.profile?.fullName || cust?.code || t('common.unknown')
  }
  return t('common.unknown')
}
</script>

<template>
  <UModal v-model:open="isOpen" :ui="{ content: 'max-w-2xl max-h-[85vh] flex flex-col bg-white dark:bg-gray-900' }">
    <template #header>
      <div class="flex items-center justify-between w-full">
        <div class="flex items-center gap-2">
          <div class="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <UIcon name="i-lucide-copy" class="size-4" />
          </div>
          <div>
            <h3 class="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
              {{ $t('orders.clone_from_existing') }}
            </h3>
            <p class="text-xs text-gray-500">
              {{ $t('orders.select_order_to_clone') }}
            </p>
          </div>
        </div>
        <UButton color="neutral" variant="ghost" icon="i-lucide-x" @click="isOpen = false" />
      </div>
    </template>

    <template #body>
      <div class="flex flex-col min-h-0 -m-4">
        <div class="p-3 border-b border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/20">
          <UInput v-model="searchQuery" icon="i-lucide-search" :placeholder="$t('common.search')" class="w-full">
            <template #trailing>
              <UButton v-if="searchQuery" color="neutral" variant="link" size="xs" icon="i-lucide-circle-x" @click="searchQuery = ''" />
            </template>
          </UInput>
        </div>

        <div ref="scrollContainerRef" class="overflow-y-auto p-3 max-h-[55vh] min-h-[260px] divide-y divide-gray-100 dark:divide-gray-800">
          <div v-if="loading && !orders.length" class="space-y-3 py-2">
            <div v-for="n in 5" :key="n" class="h-16 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-100/40 dark:bg-gray-800/30 animate-pulse" />
          </div>

          <div v-else-if="!orders.length" class="h-48 flex flex-col items-center justify-center text-center text-gray-500">
            <UIcon name="i-lucide-package-x" class="size-8 text-gray-400 mb-2" />
            <p class="text-sm font-medium">{{ $t('common.no_data') }}</p>
          </div>

          <div v-for="order in orders" :key="order._id"
            class="py-3 px-2 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors flex items-center justify-between gap-3">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center gap-2">
                <span class="font-bold text-sm text-primary font-mono tracking-tight">
                  #{{ order.code || order._id.slice(-6).toUpperCase() }}
                </span>
                <span class="text-xs text-gray-400">
                  {{ formatDate(order.createdAt) }}
                </span>
              </div>

              <div class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 truncate">
                <UIcon name="i-lucide-user" class="size-3.5 text-gray-400 shrink-0" />
                <span class="truncate font-medium">{{ getCustomerName(order) }}</span>
              </div>

              <div class="flex items-center gap-3 text-xs text-gray-500">
                <span>{{ order.items?.length || 0 }} {{ $t('quotations.items') }}</span>
                <span>•</span>
                <span class="font-semibold text-gray-900 dark:text-white">
                  {{ formatCurrency(order.totalAmount || 0) }}
                </span>
              </div>
            </div>

            <UButton size="xs" color="primary" variant="soft" icon="i-lucide-copy"
              :label="$t('common.duplicate')" @click="handleSelect(order)" />
          </div>

          <div v-if="loadingMore" class="py-3 flex items-center justify-center">
            <UIcon name="i-lucide-loader-2" class="size-5 animate-spin text-primary" />
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
