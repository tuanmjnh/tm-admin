<script setup lang="ts">
const props = defineProps<{
  modelValue: boolean
  customerId: string
}>()
const emit = defineEmits(['update:modelValue', 'close'])
const localePath = useLocalePath()

const { getStatus } = useAppStatus()
const { formatCurrency } = useCurrency()
const orders = ref<any[]>([])
const loading = ref(false)

const { fetchOrders } = useAdminOrder()

const onFetchOrders = async () => {
  loading.value = true
  try {
    const res: any = await fetchOrders({
      page: 1,
      limit: 100,
      customerId: props.customerId,
      sort: { createdAt: -1 }
    }, true)

    if (res?.data) orders.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

// Initial load when modal opens or customerId changes
watch(() => props.modelValue, (val) => {
  if (val && props.customerId) {
    onFetchOrders()
  }
}, { immediate: true })

// Also watch customerId if it changes while modal is open
watch(() => props.customerId, (newId) => {
  if (props.modelValue && newId) {
    onFetchOrders()
  }
})
</script>

<template>
  <LazyBaseResponsiveModal :open="modelValue" :title="$t('customers.recent_orders')" class="sm:max-w-4xl"
    :ui="{ body: 'overflow-x-hidden' }" @update:open="(val: boolean) => emit('update:modelValue', val)"
    @close="emit('close')">
    <template #body>
      <LazyGridList :items="orders" :ui-scroll-area="{ root: 'max-h-[calc(100vh-250px)]' }" :columns="[
        { key: 'code', label: $t('common.code'), slot: 'code', class: 'w-48 font-mono shrink-0' },
        { key: 'itemsCount', label: $t('products.items'), slot: 'itemsCount', class: 'w-24 text-center shrink-0' },
        { key: 'totalAmount', label: $t('common.total'), slot: 'totalAmount', sortable: true, class: 'w-32 text-right shrink-0' },
        { key: 'paymentStatus', label: $t('common.payment'), slot: 'paymentStatus', class: 'w-40 shrink-0' },
        { key: 'orderStatus', label: $t('common.status'), slot: 'orderStatus', class: 'w-40 shrink-0' },
        { key: 'createdAt', label: $t('common.created_at'), slot: 'createdAt', sortable: true, class: 'flex-1 min-w-40' }
      ]" item-key="_id" :loading="loading" @refresh="onFetchOrders">
        <template #code="{ item }">
          <NuxtLink :to="localePath(`/commerce/orders/${item._id}`)"
            class="text-sm font-bold text-primary hover:underline">
            {{ item.code || `#${item._id.slice(-6)}` }}
          </NuxtLink>
        </template>

        <template #itemsCount="{ item }">
          <span class="text-sm">{{ item.items?.length || 0 }}</span>
        </template>

        <template #totalAmount="{ item }">
          <span class="text-sm font-bold text-sky-600">
            {{ formatCurrency(item.totalAmount) }}
          </span>
        </template>

        <template #paymentStatus="{ item }">
          <UBadge :color="getStatus('payment_status', item.paymentStatus).color" variant="subtle" size="sm">
            {{ getStatus('payment_status', item.paymentStatus).label }}
          </UBadge>
        </template>

        <template #orderStatus="{ item }">
          <UBadge :color="getStatus('order_status', item.orderStatus).color" variant="soft" size="sm">
            {{ getStatus('order_status', item.orderStatus).label }}
          </UBadge>
        </template>

        <template #createdAt="{ item }">
          <div class="flex items-center gap-2 text-xs text-gray-500">
            <UIcon name="i-lucide-calendar" />
            <span>{{ $d(new Date(item.createdAt)) }}</span>
          </div>
        </template>

        <!-- Mobile View -->
        <template #mobile-content="{ item }">
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <NuxtLink :to="localePath(`/commerce/orders/${item._id}`)" class="text-primary font-bold">
                {{ item.code || `#${item._id.slice(-6)}` }}
              </NuxtLink>
              <div class="flex flex-col gap-1">
                <UBadge :color="getStatus('payment_status', item.paymentStatus).color" variant="subtle" size="xs">
                  {{ getStatus('payment_status', item.paymentStatus).label }}
                </UBadge>
                <UBadge :color="getStatus('order_status', item.orderStatus).color" variant="soft" size="xs">
                  {{ getStatus('order_status', item.orderStatus).label }}
                </UBadge>
              </div>
            </div>
            <div class="flex items-center justify-between text-sm">
              <div class="flex flex-col">
                <div class="flex items-center gap-2 text-xs text-gray-500">
                  <UIcon name="i-lucide-calendar" />
                  <span>{{ $d(new Date(item.createdAt)) }}</span>
                </div>
                <div class="flex items-center gap-2 text-xs text-gray-500">
                  <UIcon name="i-lucide-shopping-bag" />
                  <span>{{ item.items?.length || 0 }} {{ $t('products.items') }}</span>
                </div>
              </div>
              <span class="text-md font-bold text-primary">{{ $n(item.totalAmount) }}</span>
            </div>
          </div>
        </template>

        <template #empty>
          <UEmpty icon="i-lucide-shopping-bag" :title="$t('common.no_data')" />
        </template>
      </LazyGridList>
    </template>
  </LazyBaseResponsiveModal>
</template>
