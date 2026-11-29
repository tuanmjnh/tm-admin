<script setup lang="ts">
definePageMeta({ layout: 'customer' })

const { t } = useI18n()
const { formatCurrency } = useCurrency()
const localePath = useLocalePath()
const toast = useToast()
const { getLocalizedValue } = useContentLocale()

const {
  requestQuotation,
  loading
} = useCustomerQuotation()

const form = reactive({
  items: [] as any[],
  customerNote: '',
  shippingAddress: {
    fullName: '',
    phone: '',
    street: '',
    ward: '',
    district: '',
    city: '',
    country: 'Vietnam'
  }
})

const isProductModalOpen = ref(false)

const openProductModal = () => {
  isProductModalOpen.value = true
}

const findItemIndex = (productId: string, variantId?: string) => {
  return form.items.findIndex(i => {
    const matchProduct = String(i.itemId) === String(productId)
    if (variantId) return matchProduct && String(i.variantId) === String(variantId)
    return matchProduct && !i.variantId
  })
}

const addItemFromProduct = (product: any, variant: any = null) => {
  const existingIdx = findItemIndex(product._id, variant?._id)
  if (existingIdx >= 0) {
    form.items[existingIdx].quantity += 1
    return
  }

  const basePrice = Number(variant?.salePrice || variant?.basePrice || product.salePrice || product.basePrice || 0)
  const itemName = getLocalizedValue(product.title) || 'Product'

  form.items.push({
    itemId: product._id,
    variantId: variant?._id || null,
    itemName: variant?.sku ? `${itemName} - ${variant.sku}` : itemName,
    sku: variant?.sku || product.sku || '',
    thumbnail: variant?.thumbnail || product.thumbnail,
    uom: product.uom || '',
    basePrice,
    requestedPrice: null,
    quantity: 1,
    availableStock: Number(variant?.stock ?? product.available_stock ?? product.stock ?? 0),
    note: ''
  })
}

const onModalRemoveItem = (payload: { product: any, variant?: any }) => {
  const idx = findItemIndex(payload.product._id, payload.variant?._id)
  if (idx >= 0) form.items.splice(idx, 1)
}

const onModalUpdateQuantity = (payload: { product: any, variant?: any, quantity: number }) => {
  const idx = findItemIndex(payload.product._id, payload.variant?._id)
  if (idx >= 0) {
    if (payload.quantity <= 0) {
      form.items.splice(idx, 1)
    } else {
      form.items[idx].quantity = payload.quantity
    }
  } else if (payload.quantity > 0) {
    addItemFromProduct(payload.product, payload.variant)
    form.items[form.items.length - 1].quantity = payload.quantity
  }
}

const removeItem = (idx: number) => {
  form.items.splice(idx, 1)
}

const lineTotal = (item: any) => {
  const price = Number(item.requestedPrice) || Number(item.basePrice) || 0
  return price * (Number(item.quantity) || 1)
}

const totalQuantity = computed(() => form.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0))
const estimatedTotal = computed(() => form.items.reduce((sum, item) => sum + lineTotal(item), 0))

const onSubmit = async (action: 'draft' | 'submit') => {
  if (!form.items.length) {
    toast.add({ title: t('quotations.empty'), color: 'error' })
    return
  }

  try {
    const res = await requestQuotation({
      ...form,
      action
    })
    if (res?._id) {
      navigateTo(localePath(`/customer/quotations/${res._id}`))
    }
  } catch (e) { }
}
</script>

<template>
  <div class="space-y-6 w-full mx-auto py-6 px-4 pb-16">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <UButton :to="localePath('/customer/quotations')" icon="i-lucide-arrow-left" variant="ghost" color="neutral" />
        <div>
          <h1 class="text-2xl font-bold text-gray-900 dark:text-white">{{ $t('quotations.request_quote') }}</h1>
          <p class="text-sm text-gray-500">{{ $t('quotations.request_quote_desc') }}</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <UButton color="neutral" variant="outline" :label="$t('quotations.save_draft')" :loading="loading"
          @click="onSubmit('draft')" />
        <UButton color="primary" icon="i-lucide-send" variant="soft" :label="$t('quotations.submit_request')"
          :loading="loading" @click="onSubmit('submit')" />
      </div>
    </div>

    <UCard :ui="{ body: 'p-0' }">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-semibold text-base flex items-center gap-2">
            <UIcon name="i-lucide-package" class="size-5 text-primary" />
            {{ $t('quotations.items') }} ({{ form.items.length }})
          </h3>
          <UButton size="sm" color="primary" icon="i-lucide-plus" variant="soft"
            :label="$t('quotations.select_products')" :ui="{ label: 'hidden md:block' }" @click="openProductModal" />
        </div>
      </template>

      <div class="hidden sm:block overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead
            class="text-xs uppercase bg-gray-50 dark:bg-gray-800 text-gray-500 border-b border-gray-200 dark:border-gray-700">
            <tr>
              <th class="px-4 py-3">{{ $t('quotations.item') }}</th>
              <th class="px-4 py-3 text-right">{{ $t('quotations.base_price') }}</th>
              <th class="px-4 py-3 text-right text-warning">{{ $t('quotations.requested_price') }}</th>
              <th class="px-4 py-3 text-center w-28">{{ $t('quotations.quantity') }}</th>
              <th class="px-4 py-3 text-right">{{ $t('quotations.subtotal') }}</th>
              <th class="px-2 py-3 text-center w-12"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200 dark:divide-gray-800">
            <tr v-if="!form.items.length">
              <td colspan="6" class="py-10 text-center text-gray-500">
                {{ $t('quotations.empty') }}
              </td>
            </tr>
            <tr v-for="(item, idx) in form.items" :key="idx" class="hover:bg-gray-50/50 dark:hover:bg-gray-800/50">
              <td class="px-4 py-3">
                <div class="flex items-center gap-3 min-w-0">
                  <NuxtImg v-if="getImage(item.thumbnail)" :src="getImage(item.thumbnail)" loading="lazy"
                    class="size-11 rounded-lg object-cover shrink-0 border border-gray-100 dark:border-gray-800" />
                  <div v-else
                    class="size-11 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 shrink-0">
                    <UIcon name="i-lucide-package" class="size-5" />
                  </div>
                  <div class="min-w-0">
                    <div class="font-medium text-gray-900 dark:text-white truncate">{{ item.itemName }}</div>
                    <div class="text-xs text-gray-400 font-mono">
                      SKU: {{ item.sku || 'N/A' }}
                      <span v-if="item.uom" class="ml-1 px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-[10px]">
                        {{ item.uom }}
                      </span>
                    </div>
                    <div v-if="item.availableStock !== undefined" class="text-xs text-info">
                      {{ $t('quotations.available_stock') }}: {{ item.availableStock }}
                    </div>
                  </div>
                </div>
              </td>

              <td class="px-4 py-3 text-right text-xs text-gray-400">
                {{ formatCurrency(item.basePrice || 0) }}
              </td>

              <td class="px-4 py-3 text-right">
                <UInput v-model.number="item.requestedPrice" type="number" min="0" size="xs"
                  :placeholder="String(item.basePrice || 0)" class="w-28 text-right ml-auto" />
              </td>

              <td class="px-4 py-3 text-center">
                <UInput v-model.number="item.quantity" type="number" min="1" size="xs"
                  class="w-16 text-center mx-auto" />
              </td>

              <td class="px-4 py-3 text-right font-semibold text-gray-900 dark:text-white">
                {{ formatCurrency(lineTotal(item)) }}
              </td>

              <td class="px-2 py-3 text-center">
                <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2" @click="removeItem(idx)" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="sm:hidden divide-y divide-gray-100 dark:divide-gray-800">
        <div v-if="!form.items.length" class="p-6 text-center text-gray-500 text-sm">
          {{ $t('quotations.empty') }}
        </div>
        <div v-for="(item, idx) in form.items" :key="idx" class="p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-3 min-w-0">
              <NuxtImg v-if="getImage(item.thumbnail)" :src="getImage(item.thumbnail)" loading="lazy"
                class="size-10 rounded-lg object-cover shrink-0 border border-gray-100 dark:border-gray-800" />
              <div class="flex flex-col min-w-0">
                <span class="text-sm font-bold text-gray-900 dark:text-white truncate">{{ item.itemName }}</span>
                <span class="text-[10px] text-gray-400 font-mono">SKU: {{ item.sku || 'N/A' }}</span>
              </div>
            </div>
            <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2" @click="removeItem(idx)" />
          </div>

          <div class="grid grid-cols-2 gap-3 pt-1">
            <div>
              <span class="text-[10px] text-gray-400 block mb-1 uppercase">{{ $t('quotations.requested_price')
                }}</span>
              <UInput v-model.number="item.requestedPrice" type="number" min="0" size="sm" class="w-full text-right"
                :placeholder="String(item.basePrice || 0)" />
            </div>
            <div>
              <span class="text-[10px] text-gray-400 block mb-1 uppercase">{{ $t('quotations.quantity') }}</span>
              <UInput v-model.number="item.quantity" type="number" min="1" size="sm" class="w-full text-center" />
            </div>
          </div>

          <div class="flex justify-between items-center pt-2 border-t border-gray-100 dark:border-gray-800 text-xs">
            <span class="text-gray-400">{{ $t('quotations.base_price') }}: {{ formatCurrency(item.basePrice || 0)
              }}</span>
            <span class="font-bold text-primary text-sm">{{ formatCurrency(lineTotal(item)) }}</span>
          </div>
        </div>
      </div>
    </UCard>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <UCard class="lg:col-span-2" :ui="{ body: 'space-y-4' }">
        <template #header>
          <h3 class="font-semibold text-base">{{ $t('quotations.note') }} & {{ $t('quotations.shipping_address') }}</h3>
        </template>

        <UFormField :label="$t('quotations.customer_note')">
          <UTextarea v-model="form.customerNote" :rows="3" class="w-full" />
        </UFormField>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UFormField :label="$t('quotations.recipient_name')">
            <UInput v-model="form.shippingAddress.fullName" class="w-full" />
          </UFormField>
          <UFormField :label="$t('quotations.phone')">
            <UInput v-model="form.shippingAddress.phone" class="w-full" />
          </UFormField>
        </div>

        <UFormField :label="$t('quotations.shipping_address')">
          <UInput v-model="form.shippingAddress.street" class="w-full" />
        </UFormField>
      </UCard>

      <UCard :ui="{ body: 'space-y-4' }">
        <template #header>
          <h3 class="font-semibold text-base flex items-center gap-2">
            <UIcon name="i-lucide-calculator" class="size-5 text-primary" />
            {{ $t('quotations.subtotal') }}
          </h3>
        </template>

        <div class="space-y-3 text-sm">
          <div class="flex justify-between text-gray-600 dark:text-gray-400">
            <span>{{ $t('common.quantity') }}:</span>
            <span class="font-medium text-gray-900 dark:text-white">{{ totalQuantity }}</span>
          </div>
          <div class="flex justify-between text-gray-600 dark:text-gray-400">
            <span>{{ $t('quotations.items') }}:</span>
            <span class="font-medium text-gray-900 dark:text-white">{{ form.items.length }}</span>
          </div>
          <div class="border-t border-gray-200 dark:border-gray-800 pt-3 flex justify-between items-center">
            <span class="font-bold text-base">{{ $t('quotations.subtotal') }}:</span>
            <span class="font-bold text-xl text-primary">{{ formatCurrency(estimatedTotal) }}</span>
          </div>
        </div>
      </UCard>
    </div>

    <LazyCustomerQuotationsProductSelectorModal v-model:open="isProductModalOpen" :items="form.items"
      @add-item="({ product, variant }) => addItemFromProduct(product, variant)" @remove-item="onModalRemoveItem"
      @update-quantity="onModalUpdateQuantity" />
  </div>
</template>
