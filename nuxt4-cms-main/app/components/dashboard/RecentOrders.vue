<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
const props = defineProps<{
  orders: any[]
  pagePath: string
}>()

const { user } = useAuth()
const { formatCurrency } = useCurrency()
const { formatDateTime } = useDateTime()
const { copy } = useClipboard()
const toast = useToast()
const localePath = useLocalePath()

const selectedOrderId = ref<string | null>(null)
const showDetails = ref(false)

const handleRowClick = (item: any) => {
  selectedOrderId.value = item._id
  showDetails.value = true
}

// Dropdown items generator
const getRowItems = (row: any) => [
  {
    label: $t('common.copy_id'),
    icon: 'i-lucide-copy',
    onClick: () => {
      copy(row.original._id)
      toast.add({ title: $t('common.copied'), color: 'success' })
    }
  },
  {
    label: $t('common.view_details'),
    icon: 'i-lucide-eye',
    onClick: () => handleRowClick(row.original)
  }
]
</script>

<template>
  <div class="h-full">
    <UCard :ui="{
      root: 'h-full flex flex-col',
      body: 'flex-1 min-h-0'
    }">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex flex-col">
            <h3 class="font-bold tracking-tight text-gray-900 dark:text-white">{{ $t('customers.recent_orders') }}</h3>
            <p class="text-xs text-gray-500 font-normal">{{ $t('customers.recent_orders_desc') }}</p>
          </div>
          <UButton :to="localePath(pagePath)" variant="link" :padded="false">
            {{ $t('common.view') }}
          </UButton>
        </div>
      </template>

      <LazyGridList :items="orders" viewMode="grid" gridCols="grid-cols-1"
        :ui-scroll-area="{ root: 'h-[440px] -mx-4 px-4', viewport: 'p-1' }" :columns="[
          { key: '_id', label: $t('common.order_id') },
          { key: 'customerId', label: $t('common.customer') },
          { key: 'createdAt', label: $t('common.date') },
          { key: 'totalAmount', label: $t('common.total'), class: 'text-right' },
          { key: 'orderStatus', label: $t('common.status'), class: 'text-center' }
        ]" :action-options="(item) => getRowItems({ original: item })" hide-header-mobile @click="handleRowClick"
        class="w-full">
        <!-- ID Column -->
        <template #_id="{ item }">
          <span class="font-medium font-mono text-xs text-primary">
            #{{ item.code || item._id.slice(-6).toUpperCase() }}
          </span>
        </template>

        <!-- Customer Column -->
        <template #customerId="{ item }">
          <div class="flex items-center gap-2 min-w-0">
            <UAvatar :src="getImage(item.customerId?.userId?.profile?.avatar) || getImage(item.userId?.profile?.avatar)"
              size="xs" class="shrink-0" />
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-bold truncate text-gray-900 dark:text-white">
                {{ item.customerId?.userId?.profile?.fullName || item.userId?.profile?.fullName ||
                  item.shippingAddress?.fullName || $t('common.guest') }}
              </span>
              <span class="text-[10px] text-gray-400 truncate tracking-tighter">
                {{ item.customerId?.userId?.email || item.userId?.email || item.shippingAddress?.phone }}
              </span>
            </div>
          </div>
        </template>

        <!-- Date Column -->
        <template #createdAt="{ item }">
          <span class="text-xs text-gray-500 whitespace-nowrap">
            {{ formatDate(item.createdAt) }}
          </span>
        </template>

        <!-- Amount Column -->
        <template #totalAmount="{ item }">
          <span class="font-bold text-xs text-sky-600">
            {{ formatCurrency(item.totalAmount) }}
          </span>
        </template>

        <!-- Status Column -->
        <template #orderStatus="{ item }">
          <LazySharedStatus type="order_status" :value="item.orderStatus" variant="soft" size="xs" />
        </template>

        <!-- Mobile View -->
        <template #mobile-content="{ item }">
          <div class="flex items-center justify-between gap-1">
            <span class="text-[9px] md:text-[10px] font-mono text-primary font-bold bg-primary/5 px-1.5 py-0.5 rounded">
              #{{ item.code || item._id.slice(-6).toUpperCase() }}
            </span>
            <span class="font-black text-xs text-sky-600 tabular-nums">
              {{ formatCurrency(item.totalAmount) }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-3 p-1">
            <div class="flex items-center gap-3 min-w-0">
              <!-- Avatar with potential status ring -->
              <div class="relative">
                <UAvatar
                  :src="getImage(item.customerId?.userId?.profile?.avatar) || getImage(item.userId?.profile?.avatar)"
                  size="md" class="shrink-0 border border-gray-100 dark:border-gray-800" />
                <div class="absolute -bottom-1 -right-1">
                  <div :class="[
                    'w-3 h-3 rounded-full border-2 border-white dark:border-gray-900',
                    item.orderStatus === 'completed' ? 'bg-green-500' :
                      item.orderStatus === 'cancelled' ? 'bg-red-500' : 'bg-amber-500'
                  ]"></div>
                </div>
              </div>

              <div class="flex flex-col min-w-0 gap-0.5">
                <span class="text-xs font-black truncate text-gray-900 dark:text-white tracking-tight">
                  {{ item.customerId?.userId?.profile?.fullName || item.userId?.profile?.fullName ||
                    item.shippingAddress?.fullName || $t('common.guest') }}
                </span>
                <span class="text-[10px] text-gray-500 truncate flex items-center gap-1">
                  <UIcon name="i-lucide-mail" class="w-2.5 h-2.5 opacity-50" />
                  {{ item.customerId?.userId?.email || item.userId?.email || item.shippingAddress?.phone }}
                </span>
                <span class="text-[9px] md:text-[10px] text-gray-500 truncate flex items-center gap-1">
                  <UIcon name="i-lucide-calendar" class="w-2.5 h-2.5 opacity-50" />
                  {{ formatDateTime(item.createdAt) }}
                </span>
              </div>
            </div>

            <div class="flex flex-col items-end justify-between self-stretch py-0.5">
            </div>
          </div>
        </template>

        <template #empty>
          <div class="text-center text-gray-400 py-8">
            <UIcon name="i-lucide-package-open" class="w-10 h-10 mb-2 opacity-20" />
            <p class="text-sm">{{ $t('common.no_data') }}</p>
          </div>
        </template>
      </LazyGridList>
    </UCard>

    <LazyBaseResponsiveSlideover v-model="showDetails" :title="$t('orders.order_details')">
      <template #content>
        <div v-if="selectedOrderId" class="h-full">
          <LazyCustomerOrdersDetails v-if="user?.type === 'customer'" :id="selectedOrderId" />
          <LazyCommerceOrdersDetails v-else :id="selectedOrderId" is-slideover />
        </div>
      </template>
    </LazyBaseResponsiveSlideover>
  </div>
</template>
