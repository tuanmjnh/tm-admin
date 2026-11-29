<script setup lang="ts">
const props = defineProps<{
  modelValue?: { k: string, v: number }[]
}>()

const emit = defineEmits(['update:modelValue'])
const { getCurrencySymbol } = useCurrency()
const prices = computed({
  get: () => props.modelValue || [],
  set: (val) => emit('update:modelValue', val)
})

const { fetchOptions } = useSystemData()
const { getLocalizedValue } = useContentLocale()
const priceTypes = ref<any[]>([])

// Fetch price types
onMounted(async () => {
  priceTypes.value = await fetchOptions('price_type')
})

const getPrice = (code: string) => {
  return prices.value.find((p: any) => p.k.toLowerCase() === code.toLowerCase())?.v
}

const updatePrice = (code: string, value: string | number) => {
  const newPrices = [...prices.value]
  const idx = newPrices.findIndex((p: any) => p.k.toLowerCase() === code.toLowerCase())

  if (value === '' || value === null || value === undefined) {
    if (idx !== -1) newPrices.splice(idx, 1)
  } else {
    if (idx !== -1) {
      newPrices[idx] = { k: code, v: Number(value) }
    } else {
      newPrices.push({ k: code, v: Number(value) })
    }
  }
  prices.value = newPrices
}
</script>

<template>
  <div class="space-y-4">
    <div v-if="priceTypes.length > 0" class="grid grid-cols-1 gap-4">
      <UFormField v-for="pt in priceTypes" :key="pt.code" :label="getLocalizedValue(pt.title)"
        :name="'price_' + pt.code">
        <UInput :model-value="getPrice(pt.code)" type="number" class="w-full"
          @update:model-value="(v) => updatePrice(pt.code, v)">
          <template #trailing>
            {{ getCurrencySymbol() }}
          </template>
        </UInput>
      </UFormField>
    </div>
    <div v-else class="text-center text-gray-500 py-4">
      {{ $t('common.no_data') }}
    </div>
  </div>
</template>
