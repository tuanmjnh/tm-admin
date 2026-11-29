<script setup lang="ts">
const props = defineProps<{
  itemId: string
  variantId?: string
}>()

const { t } = useI18n()
const { formatDate } = useDateTime()
const { getLocalizedValue } = useContentLocale()
const toast = useToast()
const { warehouses, fetchList: fetchWarehouses } = useAdminWarehouse()

const selectedWarehouse = ref<string | undefined>()
const selectedStatus = ref<string | undefined>()

const columns = [
  { key: 'code', label: 'SN / IMEI', class: 'flex-1' },
  // { key: 'status', label: t('common.status'), class: 'w-25 lg:w-25' },
  { key: 'warehouseId', label: t('inventory.warehouse'), class: 'w-33 lg:w-33' },
  { key: 'importedAt', label: t('inventory.imported_at'), class: 'w-25 lg:w-25' }
]

const statusOptions = [
  { label: t('common.all'), value: undefined },
  { label: t('status.available'), value: 'available' },
  { label: t('status.sold'), value: 'sold' },
  { label: t('status.transferring'), value: 'transferring' },
  { label: t('status.defective'), value: 'defective' },
  { label: t('status.returned'), value: 'returned' }
]

const warehouseOptions = computed(() => {
  return [
    { label: t('common.all_warehouses'), value: undefined },
    ...warehouses.value.map(w => ({
      label: w.title,
      value: w._id
    }))
  ]
})

const copyToClipboard = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.add({ title: t('common.copied'), icon: 'i-lucide-check-circle', color: 'success' })
  } catch (err) {
    console.error('Failed to copy: ', err)
  }
}

const serials = ref<Models.ItemSerial[]>([])
const loading = ref(false)
const nextCursor = ref<string | null>(null)
const hasMore = ref(true)

const fetchSerials = async (reset = false) => {
  if (loading.value) return
  if (!reset && !hasMore.value) return

  loading.value = true
  try {
    const res = await $api<IApiResponse<Models.ItemSerial[]>>(`/api/v1/admin/products/items/${props.itemId}/serials`, {
      params: {
        variantId: props.variantId,
        warehouseId: selectedWarehouse.value,
        status: selectedStatus.value,
        cursor: reset ? undefined : nextCursor.value,
        limit: 20
      }
    })

    if (res.data) {
      if (reset) {
        serials.value = res.data
      } else {
        serials.value.push(...res.data)
      }
      nextCursor.value = (res as any).nextCursor
      hasMore.value = !!(res as any).nextCursor
    }
  } catch (error: any) {
    useToast().add({
      title: t('common.error'),
      description: error.message,
      color: 'error'
    })
  } finally {
    loading.value = false
  }
}

const getStatusColor = (status: Models.ItemSerialStatus) => {
  switch (status) {
    case 'available': return 'success'
    case 'sold': return 'neutral'
    case 'transferring': return 'warning'
    case 'defective': return 'error'
    case 'returned': return 'info'
    default: return 'neutral'
  }
}

onMounted(async () => {
  fetchWarehouses({ limit: 100 }, true)
  fetchSerials(true)
})

watch([selectedWarehouse, selectedStatus], () => {
  fetchSerials(true)
})

watch(() => props.itemId, () => fetchSerials(true))
watch(() => props.variantId, () => fetchSerials(true))
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Filters Header -->
    <div class="flex flex-col gap-3">
      <div class="grid grid-cols-2 gap-3">
        <UFormField :label="t('inventory.warehouse')">
          <USelectMenu v-model="selectedWarehouse" :items="warehouseOptions" value-key="value" label-key="label"
            searchable :search-input="{ placeholder: t('common.search'), icon: 'i-lucide-search' }"
            :placeholder="t('warehouses.select')" class="w-full">
            <template #empty>{{ t('common.no_data') }}</template>
          </USelectMenu>
        </UFormField>
        <UFormField :label="t('common.status')">
          <USelectMenu v-model="selectedStatus" :items="statusOptions" value-key="value" label-key="label" searchable
            :search-input="{ placeholder: t('common.search'), icon: 'i-lucide-search' }"
            :placeholder="t('common.select_status')" class="w-full">
            <template #empty>{{ t('common.no_data') }}</template>
          </USelectMenu>
        </UFormField>
      </div>
    </div>

    <div class="flex-1 overflow-hidden mt-3">
      <LazyGridList :items="serials" :columns="columns" :loading="loading" @load-more="fetchSerials" view-mode="grid"
        grid-cols="1" @refresh="fetchSerials(true)">
        <!-- MOBILE CONTENT -->
        <template #mobile-content="{ item }">
          <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <span class="font-mono font-bold">{{ item.code }}</span>
              <UBadge size="xs" variant="subtle" :color="getStatusColor(item.status)">
                {{ t(`status.${item.status}`) }}
              </UBadge>
            </div>
            <div class="flex items-center justify-between text-[11px] text-gray-500">
              <span v-if="item.warehouseId?.title" class="flex items-center gap-1">
                <UIcon name="i-lucide-warehouse" class="w-3 h-3" />
                {{ getLocalizedValue(item.warehouseId.title) }}
              </span>
              <span class="flex items-center gap-1">
                <UIcon name="i-lucide-calendar" class="w-3 h-3" />
                {{ formatDate(item.importedAt) }}
              </span>
            </div>
          </div>
        </template>

        <!-- DESKTOP COLUMNS -->
        <template #code="{ item }">
          <div class="flex items-center gap-2 group/code">
            <span class="font-mono font-bold text-gray-700 dark:text-gray-300">{{ item.code }}</span>
            <UButton icon="i-lucide-copy" variant="ghost" color="neutral" size="xs"
              class="opacity-0 group-hover/code:opacity-100 transition-opacity"
              @click.stop="copyToClipboard(item.code)" />
          </div>
        </template>

        <template #status="{ item }">
          <UBadge size="xs" variant="subtle" :color="getStatusColor(item.status)">
            {{ t(`status.${item.status}`) }}
          </UBadge>
        </template>

        <template #warehouseId="{ item }">
          <div v-if="item.warehouseId" class="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400">
            <UIcon name="i-lucide-warehouse" class="w-3.5 h-3.5 opacity-50" />
            {{ getLocalizedValue(item.warehouseId.title) }}
          </div>
          <span v-else class="text-gray-400">---</span>
        </template>

        <template #importedAt="{ item }">
          <div class="flex flex-col gap-1">
            <div class="text-xs text-gray-500">
              {{ formatDate(item.importedAt) }}
            </div>
            <UBadge size="xs" variant="subtle" :color="getStatusColor(item.status)" class="w-fit">
              {{ t(`status.${item.status}`) }}
            </UBadge>
          </div>
        </template>
      </LazyGridList>
    </div>

    <!-- Footer Stats -->
    <div class="flex items-center justify-between pt-4 text-xs">
      <div class="flex items-center gap-2">
        <span class="text-primary-500">{{ serials.length }}</span>
        <span>{{ t('common.records') }}</span>
      </div>
      <div v-if="!hasMore && serials.length > 0" class="text-gray-300">
        {{ t('common.no_more_data') }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}

.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #e2e8f0;
  border-radius: 10px;
}

.dark .custom-scrollbar::-webkit-scrollbar-thumb {
  background: #1e293b;
}
</style>
