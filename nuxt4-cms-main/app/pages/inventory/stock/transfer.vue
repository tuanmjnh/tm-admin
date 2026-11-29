<script setup lang="ts">
import type { z } from 'zod'
import type { FormSubmitEvent } from '#ui/types'

const localePath = useLocalePath()
const { t } = useI18n()
const { adjustStock, adjustmentSchema, loading } = useAdminInventory()

const schema = adjustmentSchema
type Schema = z.output<typeof schema>

const state = reactive<Schema>({
  type: 'transfer',
  warehouse: '',
  toWarehouse: '',
  items: [{ item: '', quantity: 1, unitCost: 0 }],
  note: '',
  reference: ''
})

const warehouses = ref<Models.Warehouse[]>([])
const productsData = ref<any>(null)

const [whRes, prodRes] = await Promise.all([
  $api<any>('/api/v1/admin/inventory/warehouses'),
  $api<any>('/api/v1/admin/products/items', { params: { limit: 100 } })
])
warehouses.value = Array.isArray(whRes) ? whRes : (whRes?.data || [])
productsData.value = prodRes

const products = computed(() => productsData.value?.posts || [])

const addItem = () => {
  state.items.push({ item: '', quantity: 1, unitCost: 0 })
}

const removeItem = (index: number) => {
  state.items.splice(index, 1)
}

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  const res = await adjustStock(event.data)
  if (res) {
    navigateTo(localePath('/inventory/stock'))
  }
}
</script>

<template>
  <div class="p-4">
    <div class="flex items-center gap-4">
      <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/products/inventory" />
      <h1 class="text-2xl font-bold">{{ t('inventory.transfer') }}</h1>
    </div>
    <UCard>
      <UForm :schema="schema" :state="state" class="space-y-4" @submit="onSubmit">
        <div class="grid grid-cols-2 gap-4">
          <UFormField :label="t('inventory.warehouse')" name="warehouse" required>
            <USelectMenu v-model="state.warehouse" :options="warehouses || []" value-attribute="_id"
              option-attribute="name" searchable />
          </UFormField>
          <UFormField :label="t('inventory.to_warehouse')" name="toWarehouse" required>
            <USelectMenu v-model="state.toWarehouse" :options="warehouses || []" value-attribute="_id"
              option-attribute="name" searchable />
          </UFormField>
        </div>
        <div class="border rounded p-4 space-y-4">
          <div class="flex justify-between items-center">
            <h3 class="font-semibold">{{ t('inventory.items') }}</h3>
            <UButton size="xs" icon="i-lucide-plus" @click="addItem">
              {{ t('common.add') }}
            </UButton>
          </div>
          <div v-for="(item, index) in state.items" :key="index"
            class="flex gap-4 items-end border-b pb-4 last:border-0 last:pb-0">
            <UFormField :label="t('products.name')" :name="`items.${index}.item`" class="flex-1">
              <USelectMenu v-model="item.item" :options="products" value-attribute="_id" option-attribute="name"
                searchable />
            </UFormField>
            <UFormField :label="t('products.stock_quantity')" :name="`items.${index}.quantity`" class="w-32">
              <UInput v-model.number="item.quantity" type="number" min="1" />
            </UFormField>
            <UButton color="error" variant="ghost" icon="i-lucide-trash" @click="removeItem(index)" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <UFormField :label="t('inventory.reference')" name="reference">
            <UInput v-model="state.reference" />
          </UFormField>
          <UFormField :label="t('inventory.note')" name="note">
            <UInput v-model="state.note" />
          </UFormField>
        </div>
        <div class="flex justify-end">
          <UButton type="submit" :loading="loading.action">
            {{ t('common.save') }}
          </UButton>
        </div>
      </UForm>
    </UCard>
  </div>
</template>
