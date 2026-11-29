<script setup lang="ts">
const props = withDefaults(defineProps<{
  product: any
  items: any[]
  size?: 'xs' | 'sm'
  block?: boolean
}>(), {
  size: 'xs',
  block: false
})

const emit = defineEmits<{
  (e: 'add', variant: any): void
  (e: 'decrement', variant: any): void
}>()

const { getLocalizedValue } = useContentLocale()
const { formatCurrency } = useCurrency()

const open = ref(false)
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)

const getStockOf = (source: any) => Number(source?.available_stock ?? source?.availableStock ?? source?.stock ?? 0)

const getStockColorClass = (stock: number) => {
  if (stock > 10) return 'bg-emerald-500/15 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
  if (stock > 0) return 'bg-amber-500/15 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-500/30'
  return 'bg-rose-500/15 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-500/30'
}

const getStockIcon = (stock: number) => {
  if (stock > 10) return 'i-lucide-warehouse'
  if (stock > 0) return 'i-lucide-boxes'
  return 'i-lucide-package-x'
}

const getQuantity = (variant: any) => {
  const item = props.items.find((i: any) =>
    String(i.itemId) === String(props.product?._id) && String(i.variantId) === String(variant?._id)
  )
  return item ? Number(item.quantity || 0) : 0
}

const selectedCount = computed(() => {
  const variantIds = new Set((props.product?.variants || []).map((v: any) => String(v._id)))
  return props.items.reduce((sum: number, item: any) => {
    if (String(item.itemId) !== String(props.product?._id)) return sum
    if (!item.variantId || !variantIds.has(String(item.variantId))) return sum
    return sum + (Number(item.quantity) || 0)
  }, 0)
})

const openPreview = (file: any) => {
  if (!file) return
  if (typeof file === 'string') {
    previewFile.value = { url: getImage(file) || file }
  } else if (file && !file.url && getImage(file)) {
    previewFile.value = { ...file, url: getImage(file) }
  } else {
    previewFile.value = file
  }
  isPreviewOpen.value = true
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ align: 'end', sideOffset: 6, collisionPadding: 12 }">
    <UButton :block="block" :size="size" color="neutral" variant="soft" class="justify-center">
      <span class="truncate">{{ $t('quotations.variants') }} ({{ product.variants?.length || 0 }})</span>
      <UBadge v-if="selectedCount > 0" color="primary" variant="solid" size="xs" class="ms-1.5">
        {{ selectedCount }}
      </UBadge>
      <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 ms-1.5" />
    </UButton>

    <template #content>
      <div class="w-72 sm:w-80 max-w-[calc(100vw-2rem)] max-h-72 overflow-y-auto p-2 space-y-1.5">
        <div class="flex items-center justify-between gap-2 px-1 pb-1">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-gray-400 truncate">
            {{ getLocalizedValue(product.title) }}
          </span>
          <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-x" @click="open = false" />
        </div>

        <div v-for="v in product.variants" :key="v._id"
          class="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/40 border border-gray-200/50 dark:border-gray-800/50 flex items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <NuxtImg v-if="getImage(v.thumbnail || product.thumbnail)" :src="getImage(v.thumbnail || product.thumbnail)"
              loading="lazy"
              class="size-8 rounded object-cover shrink-0 cursor-zoom-in border border-gray-200 dark:border-gray-700"
              @click.stop="openPreview(v.thumbnail || product.thumbnail)" />
            <div class="min-w-0 flex-1">
              <div class="font-medium truncate font-mono text-[11px] flex items-center gap-1.5">
                <span>{{ v.sku || 'N/A' }}</span>
                <UTooltip :text="`${$t('quotations.available_stock')}: ${getStockOf(v)}`">
                  <span
                    class="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[10px] font-mono font-semibold border"
                    :class="getStockColorClass(getStockOf(v))">
                    <UIcon :name="getStockIcon(getStockOf(v))" class="size-2.5 shrink-0" />
                    <span>{{ getStockOf(v) }}</span>
                  </span>
                </UTooltip>
              </div>
              <div class="text-[10px] text-primary font-bold">
                {{ formatCurrency(v.salePrice || v.basePrice || product.salePrice || product.basePrice || 0) }}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <template v-if="getQuantity(v) > 0">
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-minus"
                @click="emit('decrement', v)" />
              <UBadge color="primary" variant="solid" size="xs">
                {{ getQuantity(v) }}
              </UBadge>
              <UButton size="xs" color="primary" variant="soft" icon="i-lucide-plus" @click="emit('add', v)" />
            </template>
            <template v-else>
              <UButton size="xs" color="primary" variant="soft" icon="i-lucide-plus" @click="emit('add', v)" />
            </template>
          </div>
        </div>
      </div>
    </template>
  </UPopover>

  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
</template>
