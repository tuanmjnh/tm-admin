<script setup lang="ts">
import type { GridColumn } from '~/components/gridList/Index.vue'

const { t, n } = useI18n()
const { formatCurrency } = useCurrency()

const props = defineProps<{
  item: Models.Item
  uom: string
}>()

const emit = defineEmits(['viewStock', 'click'])

const columns = computed<GridColumn[]>(() => [
  {
    key: 'sku',
    label: 'SKU',
    class: 'flex-1 min-w-[150px]'
  },
  // {
  //   key: 'attributes',
  //   label: t('products.attributes'),
  //   class: 'flex-1 min-w-[200px]'
  // },
  {
    key: 'price',
    label: t('products.price'),
    class: 'w-39 text-right justify-end flex'
  },
  {
    key: 'lastImportPrice',
    label: t('products.last_import_price'),
    class: 'w-39 text-right justify-end flex'
  },
  {
    key: 'stock',
    label: t('products.stock'),
    class: 'w-36 text-center justify-center flex'
  }
])

const handleItemClick = (variant: any) => {
  emit('click', variant)
}

const getAttributeLabel = (k: string) => {
  const option = props.item.options?.find(o => o.code === k)
  return option?.title || k
}

const getAttributeValueLabel = (k: string, v: string) => {
  const option = props.item.options?.find(o => o.code === k)
  if (!option) return v
  const valueOption = option.values?.find(val => val.value === v)
  return valueOption?.label || v
}
</script>

<template>
  <LazyGridList :items="item.variants || []" :columns="columns" view-mode="list" actions-button-visibility="never"
    class="flex-1 min-h-0" @click="handleItemClick">
    <!-- SKU & Thumbnail Slot -->
    <template #sku="{ item: variant }">
      <div class="flex items-center gap-3 py-1">
        <div
          class="w-10 h-10 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 shrink-0">
          <NuxtImg v-if="getImage(variant?.thumbnail) || getImage(item?.thumbnail)"
            :src="getImage(variant?.thumbnail) || getImage(item?.thumbnail)" :alt="variant.sku"
            class="w-full h-full object-cover" loading="lazy" placeholder />
          <div v-else class="w-full h-full flex items-center justify-center text-gray-300">
            <UIcon name="i-lucide-image" class="w-5 h-5" />
          </div>
        </div>
        <div class="flex flex-col min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-sm font-bold truncate">{{ variant.sku }}</span>
            <span v-if="variant.barcode" class="text-[10px] text-gray-400 font-mono">{{ variant.barcode }}</span>
          </div>
          <div class="flex flex-wrap gap-1">
            <UBadge v-for="attr in variant.attributes" :key="attr.k" color="neutral" variant="outline" size="sm"
              class="capitalize">
              <span class="text-gray-400 mr-1">{{ getAttributeLabel(attr.k) }}:</span> {{ getAttributeValueLabel(attr.k,
              attr.v) }}
            </UBadge>
          </div>
        </div>
      </div>
    </template>

    <!-- Attributes Slot -->
    <!-- <template #attributes="{ item: variant }">
      <div class="flex flex-wrap gap-1">
        <UBadge v-for="attr in variant.attributes" :key="attr.k" color="neutral" variant="outline" size="sm"
          class="capitalize">
          <span class="text-gray-400 mr-1">{{ getAttributeLabel(attr.k) }}:</span> {{ getAttributeValueLabel(attr.k, attr.v) }}
        </UBadge>
      </div>
    </template> -->

    <!-- Price Slot -->
    <template #price="{ item: variant }">
      <div class="flex flex-col items-end">
        <span class="text-sm font-bold text-primary-600 dark:text-primary-400">
          {{ formatCurrency(variant.salePrice || variant.basePrice || 0) }}
        </span>
        <span v-if="variant.salePrice" class="text-[10px] text-gray-400 line-through">
          {{ formatCurrency(variant.basePrice) }}
        </span>
      </div>
    </template>

    <!-- Last Import Price Slot -->
    <template #lastImportPrice="{ item: variant }">
      <span class="text-xs font-mono font-medium text-orange-500">
        {{ formatCurrency(variant.lastImportPrice || 0) }}
      </span>
    </template>

    <!-- Stock Slot -->
    <template #stock="{ item: variant }">
      <div
        class="flex items-baseline gap-1 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 px-2 py-1 rounded transition-colors"
        @click.stop="emit('viewStock', variant)">
        <span class="text-sm font-black" :class="{ 'text-red-500': (variant.stock || 0) <= 0 }">
          {{ n(variant.stock || 0) }}
        </span>
        <span class="text-[10px] text-gray-400 uppercase tracking-tighter">{{ uom }}</span>
      </div>
    </template>

    <template #empty>
      <div
        class="flex flex-col items-center justify-center py-12 text-gray-400 bg-gray-50/50 dark:bg-gray-800/10 rounded-2xl border-2 border-dashed border-gray-100 dark:border-gray-800">
        <UIcon name="i-lucide-layers" class="w-12 h-12 opacity-20 mb-3" />
        <p class="text-sm">{{ t('common.no_data') }}</p>
      </div>
    </template>

    <!-- Mobile Card View -->
    <template #mobile-content="{ item: variant }">
      <div class="flex gap-4 p-2 items-start">
        <!-- Thumbnail -->
        <div
          class="w-16 h-16 rounded-xl overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800 shrink-0">
          <NuxtImg v-if="getImage(variant?.thumbnail) || getImage(item?.thumbnail)"
            :src="getImage(variant?.thumbnail) || getImage(item?.thumbnail)" :alt="variant.sku"
            class="w-full h-full object-cover" loading="lazy" placeholder />
          <div v-else class="w-full h-full flex items-center justify-center text-gray-300">
            <UIcon name="i-lucide-image" class="w-6 h-6" />
          </div>
        </div>

        <!-- Info -->
        <div class="flex-1 min-w-0 flex flex-col gap-1.5">
          <!-- Header -->
          <div class="flex flex-col min-w-0">
            <span class="text-sm font-bold truncate tracking-tight text-gray-900 dark:text-gray-100 leading-tight">
              {{ variant.sku }}
            </span>
            <span v-if="variant.barcode" class="text-[10px] text-gray-400 font-mono truncate leading-tight">
              {{ variant.barcode }}
            </span>
          </div>

          <!-- Attributes Flow -->
          <div v-if="variant.attributes?.length" class="flex flex-wrap gap-1">
            <UBadge v-for="attr in variant.attributes" :key="attr.k" color="neutral" variant="subtle" size="xs"
              class="capitalize text-[10px] py-0 px-1.5 h-4">
              <span class="opacity-50 mr-1">{{ getAttributeLabel(attr.k) }}:</span>{{ getAttributeValueLabel(attr.k,
              attr.v) }}
            </UBadge>
          </div>

          <!-- Metrics Matrix -->
          <div class="flex flex-col gap-1 mt-1">
            <!-- Price -->
            <div class="flex items-center gap-2">
              <span class="text-[10px] text-gray-400 uppercase font-medium min-w-[75px] md:min-w-[90px]">{{
                t('products.price') }}:</span>
              <div class="flex items-baseline gap-1.5">
                <span class="text-sm font-black text-primary-600 dark:text-primary-400">
                  {{ formatCurrency(variant.salePrice || variant.basePrice || 0) }}
                </span>
                <span v-if="variant.salePrice" class="text-[10px] text-gray-400 line-through decoration-red-500/20">
                  {{ formatCurrency(variant.basePrice) }}
                </span>
              </div>
            </div>

            <!-- Last Import Price -->
            <div class="flex items-center gap-2">
              <span class="text-[10px] text-gray-400 uppercase font-medium min-w-[75px] md:min-w-[90px]">{{
                t('products.last_import_price') }}:</span>
              <span class="text-[11px] font-mono font-bold text-orange-500">
                {{ formatCurrency(variant.lastImportPrice || 0) }}
              </span>
            </div>

            <!-- Stock -->
            <div class="flex items-center gap-2 cursor-pointer" @click.stop="emit('viewStock', variant)">
              <span class="text-[10px] text-gray-400 uppercase font-medium min-w-[75px] md:min-w-[90px]">{{
                t('products.stock') }}:</span>
              <div class="flex items-baseline gap-1">
                <span class="text-sm font-black" :class="{ 'text-red-500': (variant.stock || 0) <= 0 }">
                  {{ n(variant.stock || 0) }}
                </span>
                <span class="text-[9px] text-gray-500 uppercase font-bold tracking-tighter">{{ uom }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </LazyGridList>
</template>
