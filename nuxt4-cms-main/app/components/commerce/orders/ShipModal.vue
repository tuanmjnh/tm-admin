<script setup lang="ts">
import { useShipping } from '~~/app/composables/commerce/useShipping'

const props = defineProps<{
  open: boolean
  order: any
  warehouses?: any[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'success': [order: any]
}>()

const { t } = useI18n()
const { fetchRates, rates, loading: shippingLoading } = useShipping()
const toast = useToast()
const { formatCurrency } = useCurrency()

const deliveryMode = ref<'manual' | 'carrier'>('manual')

const form = reactive({
  warehouseId: '',
  carrierCode: 'manual',
  carrierName: 'Shipper',
  serviceCode: '',
  serviceName: '',
  trackingNumber: '',
  shippingFeePaidToCarrier: 0,
  weight: 500,
  dimensions: {
    length: 20,
    width: 15,
    height: 10
  },
  codAmount: 0,
  note: ''
})

const submitting = ref(false)

watch(() => props.open, async (isOpen) => {
  if (isOpen && props.order) {
    form.warehouseId = props.order.warehouseId || (props.warehouses?.[0]?._id || '')
    form.carrierCode = 'manual'
    form.carrierName = t('shipping.manual_carrier')
    form.trackingNumber = ''
    form.shippingFeePaidToCarrier = 0
    form.weight = 500
    form.dimensions = { length: 20, width: 15, height: 10 }
    form.codAmount = props.order.paymentStatus !== 'paid'
      ? Math.max(0, (props.order.totalAmount || 0) - (props.order.paidAmount || 0))
      : 0
    form.note = props.order.note || ''

    await loadCarrierRates()
  }
})

const loadCarrierRates = async () => {
  if (!props.order) return
  await fetchRates({
    orderId: props.order._id,
    warehouseId: form.warehouseId,
    shippingAddress: props.order.shippingAddress,
    weight: form.weight,
    dimensions: form.dimensions,
    codAmount: form.codAmount
  })
}

const selectQuote = (quote: any) => {
  form.carrierCode = quote.carrierCode
  form.carrierName = quote.carrierName
  form.serviceCode = quote.serviceCode
  form.serviceName = quote.serviceName
  form.shippingFeePaidToCarrier = quote.shippingFee
}

const handleShipOrder = async () => {
  if (submitting.value) return
  if (!form.warehouseId) {
    toast.add({ title: t('shipping.select_warehouse'), color: 'error' })
    return
  }

  submitting.value = true
  try {
    const payload: any = {
      warehouseId: form.warehouseId,
      carrierCode: deliveryMode.value === 'manual' ? 'manual' : form.carrierCode,
      carrierName: deliveryMode.value === 'manual' ? (form.carrierName || t('shipping.manual_carrier')) : form.carrierName,
      serviceCode: deliveryMode.value === 'manual' ? 'MANUAL' : form.serviceCode,
      serviceName: deliveryMode.value === 'manual' ? t('shipping.manual_carrier') : form.serviceName,
      trackingNumber: form.trackingNumber,
      codAmount: form.codAmount,
      shippingFeePaidToCarrier: form.shippingFeePaidToCarrier,
      weight: form.weight,
      dimensions: form.dimensions,
      note: form.note
    }

    const res: any = await $api(`/api/v1/admin/commerce/orders/${props.order._id}/ship`, {
      method: 'POST',
      body: payload
    })

    if (res?.success) {
      toast.add({
        title: t('common.success'),
        description: t('shipping.confirm_ship'),
        color: 'success'
      })
      emit('update:open', false)
      emit('success', res.data)
    }
  } catch (err: any) {
    toast.add({
      title: t('common.error'),
      description: err.data?.message || err.message,
      color: 'error'
    })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <UModal :open="open" @update:open="(val: boolean) => emit('update:open', val)">
    <template #content>
      <div class="p-6 space-y-5 max-h-[85vh] overflow-y-auto">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <UIcon name="i-lucide-truck" class="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 class="text-base font-bold text-gray-900 dark:text-white">
              {{ $t('shipping.ship_order') }} — #{{ order?.code }}
            </h3>
            <p class="text-xs text-gray-500">
              {{ $t('shipping.ship_order_desc') }}
            </p>
          </div>
        </div>

        <UFormField :label="$t('shipping.select_warehouse')" required>
          <USelect v-model="form.warehouseId"
            :items="(warehouses || []).map((w: any) => ({ label: w.title, value: w._id }))" class="w-full"
            :placeholder="$t('shipping.select_warehouse')" @update:model-value="loadCarrierRates" />
        </UFormField>

        <div class="p-1 bg-gray-100 dark:bg-gray-800 rounded-lg flex gap-1">
          <button type="button"
            class="flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-2"
            :class="deliveryMode === 'manual' ? 'bg-white dark:bg-gray-900 text-primary shadow-sm' : 'text-gray-500 hover:text-gray-900'"
            @click="deliveryMode = 'manual'">
            <UIcon name="i-lucide-user-check" class="w-4 h-4" />
            {{ $t('shipping.manual_carrier') }}
          </button>
          <button type="button"
            class="flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-2"
            :class="deliveryMode === 'carrier' ? 'bg-white dark:bg-gray-900 text-primary shadow-sm' : 'text-gray-500 hover:text-gray-900'"
            @click="deliveryMode = 'carrier'">
            <UIcon name="i-lucide-zap" class="w-4 h-4" />
            {{ $t('shipping.connected_carriers') }}
          </button>
        </div>

        <div v-if="deliveryMode === 'manual'"
          class="space-y-4 p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/20">
          <UAlert color="neutral" variant="subtle" icon="i-lucide-info" :title="$t('shipping.manual_carrier')"
            :description="$t('shipping.manual_carrier_desc')" />

          <UFormField :label="$t('shipping.carrier_name')">
            <UInput v-model="form.carrierName" :placeholder="$t('shipping.carrier_name_placeholder')" class="w-full" />
          </UFormField>

          <div class="grid grid-cols-2 gap-3">
            <UFormField :label="$t('shipping.tracking_number')">
              <UInput v-model="form.trackingNumber" :placeholder="$t('shipping.tracking_placeholder')" class="w-full" />
            </UFormField>
            <UFormField :label="$t('shipping.fee_paid_to_carrier')">
              <UInput v-model.number="form.shippingFeePaidToCarrier" type="number" min="0" class="w-full" />
            </UFormField>
          </div>
        </div>

        <div v-else class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <UFormField :label="$t('shipping.weight')">
              <UInput v-model.number="form.weight" type="number" min="50" class="w-full" @blur="loadCarrierRates" />
            </UFormField>
            <UFormField :label="$t('shipping.cod_amount')">
              <UInput v-model.number="form.codAmount" type="number" min="0" class="w-full" />
            </UFormField>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="text-xs font-semibold text-gray-700 dark:text-gray-300">
                {{ $t('shipping.rates') }}:
              </label>
              <UButton color="neutral" variant="ghost" size="xs" icon="i-lucide-refresh-cw"
                :loading="shippingLoading.rates" @click="loadCarrierRates">
                {{ $t('common.refreshing') }}
              </UButton>
            </div>

            <div v-if="shippingLoading.rates" class="py-8 text-center text-xs text-gray-500">
              {{ $t('common.refreshing') }}
            </div>
            <div v-else-if="rates.length === 0" class="py-6 text-center text-xs text-gray-500 border rounded-lg">
              {{ $t('shipping.no_active_carriers') }}
            </div>
            <div v-else class="space-y-2 max-h-48 overflow-y-auto">
              <div v-for="quote in rates" :key="quote.carrierCode + quote.serviceCode"
                class="p-3 rounded-lg border cursor-pointer transition-all flex items-center justify-between" :class="form.carrierCode === quote.carrierCode && form.serviceCode === quote.serviceCode
                  ? 'border-primary bg-primary/5 dark:bg-primary/10'
                  : 'border-gray-200 dark:border-gray-800 hover:border-gray-300'" @click="selectQuote(quote)">
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                    <UIcon name="i-lucide-truck" class="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div class="font-bold text-xs text-gray-900 dark:text-white">
                      {{ quote.serviceName }}
                    </div>
                    <div class="text-[11px] text-gray-500">
                      {{ quote.carrierName }} • {{ quote.expectedDelivery || '' }}
                    </div>
                  </div>
                </div>
                <div class="text-right">
                  <div class="font-bold text-sm text-primary">
                    {{ formatCurrency(quote.shippingFee) }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <UFormField :label="$t('shipping.manual_ship_note')">
          <UInput v-model="form.note" class="w-full" />
        </UFormField>

        <div class="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-800">
          <UButton color="neutral" variant="ghost" @click="emit('update:open', false)">
            {{ $t('common.preview') }}
          </UButton>
          <UButton color="primary" variant="soft" icon="i-lucide-check-circle" :loading="submitting"
            @click="handleShipOrder">
            {{ $t('shipping.confirm_ship') }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
