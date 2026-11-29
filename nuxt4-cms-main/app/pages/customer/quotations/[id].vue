<script setup lang="ts">
definePageMeta({ layout: 'customer' })

const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const { getLocalizedValue } = useContentLocale()
const localePath = useLocalePath()
const toast = useToast()

const {
  fetchQuotationDetail,
  currentQuotation,
  confirmQuote,
  requestRevision,
  cancelQuotation,
  loading
} = useCustomerQuotation()

const quotation = computed(() => currentQuotation.value)
const isRevisionMode = ref(false)
const revisionItems = ref<any[]>([])
const revisionNote = ref('')
const isProductModalOpen = ref(false)

const findRevisionItemIndex = (productId: string, variantId?: string) => {
  return revisionItems.value.findIndex(i => {
    const matchProduct = String(i.itemId) === String(productId)
    if (variantId) return matchProduct && String(i.variantId) === String(variantId)
    return matchProduct && !i.variantId
  })
}

const addRevisionItem = (product: any, variant: any = null) => {
  const existingIdx = findRevisionItemIndex(product._id, variant?._id)
  if (existingIdx >= 0) {
    revisionItems.value[existingIdx].quantity += 1
    return
  }

  const basePrice = Number(variant?.salePrice || variant?.basePrice || product.salePrice || product.basePrice || 0)
  const itemName = getLocalizedValue(product.title) || 'Product'

  revisionItems.value.push({
    itemId: product._id,
    variantId: variant?._id || null,
    itemName: variant?.sku ? `${itemName} - ${variant.sku}` : itemName,
    sku: variant?.sku || product.sku || '',
    thumbnail: variant?.thumbnail || product.thumbnail,
    uom: product.uom || '',
    basePrice,
    requestedPrice: null,
    quantity: 1,
    note: ''
  })
}

const onRevisionModalRemoveItem = (payload: { product: any, variant?: any }) => {
  const idx = findRevisionItemIndex(payload.product._id, payload.variant?._id)
  if (idx >= 0) revisionItems.value.splice(idx, 1)
}

const onRevisionModalUpdateQuantity = (payload: { product: any, variant?: any, quantity: number }) => {
  const idx = findRevisionItemIndex(payload.product._id, payload.variant?._id)
  if (idx >= 0) {
    if (payload.quantity <= 0) {
      revisionItems.value.splice(idx, 1)
    } else {
      revisionItems.value[idx].quantity = payload.quantity
    }
  } else if (payload.quantity > 0) {
    addRevisionItem(payload.product, payload.variant)
    revisionItems.value[revisionItems.value.length - 1].quantity = payload.quantity
  }
}

const removeRevisionItem = (idx: number) => {
  revisionItems.value.splice(idx, 1)
}

const getStatusBadge = (status: string) => {
  const map: Record<string, { label: string, color: 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info' }> = {
    draft: { label: t('status.draft'), color: 'neutral' },
    submitted: { label: t('status.submitted'), color: 'warning' },
    quoted: { label: t('status.quoted'), color: 'info' },
    revision_requested: { label: t('status.revision_requested'), color: 'warning' },
    confirmed: { label: t('status.confirmed'), color: 'success' },
    converted: { label: t('status.converted'), color: 'primary' },
    rejected: { label: t('status.rejected'), color: 'error' },
    expired: { label: t('status.expired'), color: 'neutral' },
    cancelled: { label: t('status.cancelled'), color: 'error' }
  }
  return map[status] || { label: status, color: 'neutral' }
}

const loadData = async () => {
  const res = await fetchQuotationDetail(id)
  if (res) {
    revisionItems.value = JSON.parse(JSON.stringify(res.items || []))
    revisionNote.value = res.customerNote || ''
  }
}

const onConfirm = async () => {
  if (!confirm(t('quotations.confirm_quote') + '?')) return
  try {
    await confirmQuote(id)
    await loadData()
  } catch (e) { }
}

const onCancel = async () => {
  if (!confirm(t('quotations.cancel') + '?')) return
  try {
    await cancelQuotation(id)
    await loadData()
  } catch (e) { }
}

const startRevision = () => {
  isRevisionMode.value = true
}

const cancelRevision = () => {
  isRevisionMode.value = false
  if (quotation.value) {
    revisionItems.value = JSON.parse(JSON.stringify(quotation.value.items || []))
    revisionNote.value = quotation.value.customerNote || ''
  }
}

const submitRevision = async () => {
  if (!confirm(t('quotations.request_revision') + '?')) return
  try {
    await requestRevision(id, {
      items: revisionItems.value,
      customerNote: revisionNote.value
    })
    isRevisionMode.value = false
    await loadData()
  } catch (e) { }
}

onMounted(() => {
  loadData()
})
</script>

<template>
  <div v-if="quotation" class="space-y-6 w-full mx-auto py-6 px-4 pb-16">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <UButton :to="localePath('/customer/quotations')" icon="i-lucide-arrow-left" variant="ghost" color="neutral" />
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-2xl font-bold text-gray-900 dark:text-white">{{ quotation.code }}</h1>
            <UBadge color="neutral" variant="subtle" size="sm">v{{ quotation.version || 1 }}</UBadge>
            <UBadge :color="getStatusBadge(quotation.status).color" variant="subtle" size="sm">
              {{ getStatusBadge(quotation.status).label }}
            </UBadge>
          </div>
          <p class="text-xs text-gray-400 mt-0.5">
            {{ formatDate(quotation.createdAt) }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <CommerceQuotationsExportActions :quotation="quotation" mode="single" />

        <template v-if="quotation.status === 'quoted' && !isRevisionMode">
          <UButton color="success" icon="i-lucide-check-circle" :label="$t('quotations.confirm_quote')"
            :loading="loading" @click="onConfirm" />
          <UButton color="warning" variant="outline" icon="i-lucide-message-square"
            :label="$t('quotations.request_revision')" @click="startRevision" />
          <UButton color="error" variant="ghost" icon="i-lucide-x" :label="$t('quotations.cancel')" @click="onCancel" />
        </template>

        <template v-else-if="isRevisionMode">
          <UButton color="neutral" variant="ghost" :label="$t('common.preview')" @click="cancelRevision" />
          <UButton color="primary" :label="$t('quotations.submit_request')" :loading="loading"
            @click="submitRevision" />
        </template>
      </div>
    </div>

    <UCard :ui="{ body: 'p-0' }">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-semibold text-base flex items-center gap-2">
            <UIcon name="i-lucide-package" class="size-5 text-primary" />
            {{ $t('quotations.items') }}
          </h3>
          <UButton v-if="isRevisionMode" size="sm" color="primary" icon="i-lucide-plus" variant="soft"
            :label="$t('quotations.select_products')" @click="isProductModalOpen = true" />
        </div>
      </template>

      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead
            class="text-xs uppercase bg-gray-50 dark:bg-gray-800 text-gray-500 border-b border-gray-200 dark:border-gray-700">
            <tr>
              <th class="px-4 py-3">{{ $t('quotations.item') }}</th>
              <th class="px-4 py-3 text-right">{{ $t('quotations.base_price') }}</th>
              <th class="px-4 py-3 text-right">{{ $t('quotations.quoted_price') }}</th>
              <th v-if="isRevisionMode || quotation.items.some((i: any) => i.requestedPrice)"
                class="px-4 py-3 text-right text-warning">
                {{ $t('quotations.requested_price') }}
              </th>
              <th class="px-4 py-3 text-center w-24">{{ $t('quotations.quantity') }}</th>
              <th class="px-4 py-3 text-right">{{ $t('quotations.subtotal') }}</th>
              <th v-if="isRevisionMode" class="px-2 py-3 text-center w-12"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200 dark:divide-gray-800">
            <tr v-if="isRevisionMode && !revisionItems.length">
              <td colspan="7" class="py-10 text-center text-gray-500">
                {{ $t('quotations.empty') }}
              </td>
            </tr>
            <tr v-for="(item, idx) in (isRevisionMode ? revisionItems : quotation.items)" :key="idx">
              <td class="px-4 py-3">
                <div class="flex items-center gap-3 min-w-0">
                  <NuxtImg v-if="getImage(item.thumbnail)" :src="getImage(item.thumbnail)" loading="lazy"
                    class="size-10 rounded-lg object-cover shrink-0 border border-gray-100 dark:border-gray-800" />
                  <div class="min-w-0">
                    <div class="font-medium text-gray-900 dark:text-white">{{ item.itemName }}</div>
                    <div class="text-xs text-gray-400">SKU: {{ item.sku || 'N/A' }}</div>
                  </div>
                </div>
              </td>

              <td class="px-4 py-3 text-right text-gray-400 text-xs">
                {{ formatCurrency(item.basePrice || 0) }}
              </td>

              <td class="px-4 py-3 text-right font-semibold text-gray-900 dark:text-white">
                {{ item.quotedPrice ? formatCurrency(item.quotedPrice) : '-' }}
              </td>

              <td v-if="isRevisionMode || quotation.items.some((i: any) => i.requestedPrice)"
                class="px-4 py-3 text-right">
                <UInput v-if="isRevisionMode" v-model.number="item.requestedPrice" type="number" min="0" size="xs"
                  class="w-28 text-right" />
                <span v-else class="text-warning font-medium">
                  {{ item.requestedPrice ? formatCurrency(item.requestedPrice) : '-' }}
                </span>
              </td>

              <td class="px-4 py-3 text-center">
                <UInput v-if="isRevisionMode" v-model.number="item.quantity" type="number" min="1" size="xs"
                  class="w-16 text-center" />
                <span v-else>{{ item.quantity }}</span>
              </td>

              <td class="px-4 py-3 text-right font-bold text-primary">
                {{ formatCurrency((item.quotedPrice || item.basePrice || 0) * (item.quantity || 1)) }}
              </td>

              <td v-if="isRevisionMode" class="px-2 py-3 text-center">
                <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2"
                  @click="removeRevisionItem(idx)" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
      <UCard :ui="{ body: 'space-y-3' }">
        <template #header>
          <h3 class="font-semibold text-sm">{{ $t('quotations.note') }}</h3>
        </template>

        <div v-if="quotation.adminNote">
          <div class="text-xs font-semibold text-gray-400 mb-1">{{ $t('quotations.admin_note') }}:</div>
          <p class="text-sm bg-gray-50 dark:bg-gray-800 p-3 rounded text-gray-700 dark:text-gray-300">
            {{ quotation.adminNote }}
          </p>
        </div>

        <div>
          <div class="text-xs font-semibold text-gray-400 mb-1">{{ $t('quotations.customer_note') }}:</div>
          <UTextarea v-if="isRevisionMode" v-model="revisionNote" :rows="2" />
          <p v-else class="text-sm bg-gray-50 dark:bg-gray-800 p-3 rounded text-gray-700 dark:text-gray-300">
            {{ quotation.customerNote || '-' }}
          </p>
        </div>
      </UCard>

      <UCard :ui="{ body: 'space-y-3' }">
        <template #header>
          <h3 class="font-semibold text-sm">{{ $t('quotations.subtotal') }}</h3>
        </template>

        <div class="flex justify-between text-sm text-gray-600 dark:text-gray-400">
          <span>{{ $t('quotations.subtotal') }}:</span>
          <span class="font-medium text-gray-900 dark:text-white">{{ formatCurrency(quotation.itemsPrice || 0) }}</span>
        </div>

        <div v-if="quotation.discountAmount" class="flex justify-between text-sm text-success">
          <span>{{ $t('quotations.discount') }}:</span>
          <span>-{{ formatCurrency(quotation.discountAmount) }}</span>
        </div>

        <div v-if="quotation.shippingFee" class="flex justify-between text-sm text-gray-600 dark:text-gray-400">
          <span>{{ $t('quotations.shipping_fee') }}:</span>
          <span>{{ formatCurrency(quotation.shippingFee) }}</span>
        </div>

        <div class="border-t border-gray-200 dark:border-gray-800 pt-3 flex justify-between items-center">
          <span class="font-bold text-base">{{ $t('quotations.total_amount') }}:</span>
          <span class="font-bold text-xl text-primary">{{ formatCurrency(quotation.totalAmount || 0) }}</span>
        </div>
      </UCard>
    </div>

    <LazyCustomerQuotationsProductSelectorModal v-if="isRevisionMode" v-model:open="isProductModalOpen"
      :items="revisionItems" @add-item="({ product, variant }) => addRevisionItem(product, variant)"
      @remove-item="onRevisionModalRemoveItem" @update-quantity="onRevisionModalUpdateQuantity" />
  </div>
</template>
