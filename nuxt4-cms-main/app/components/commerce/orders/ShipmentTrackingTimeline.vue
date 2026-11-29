<script setup lang="ts">
import { useShipping } from '~~/app/composables/commerce/useShipping'

const props = withDefaults(defineProps<{
  shippingInfo?: any
  shipment?: any
  allowRefresh?: boolean
}>(), {
  allowRefresh: true
})

const { t } = useI18n()
const { trackShipment, loading } = useShipping()
const localShipment = ref<any>(props.shipment)

watch(() => props.shipment, (val) => {
  localShipment.value = val
})

const handleRefresh = async () => {
  const id = localShipment.value?._id || props.shippingInfo?.shipmentId
  if (id) {
    const updated = await trackShipment(id, true)
    if (updated) {
      localShipment.value = updated
    }
  }
}

const formatDate = (timestamp?: number) => {
  if (!timestamp) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(timestamp))
}

const getStatusColor = (status?: string) => {
  switch (status) {
    case 'delivered': return 'success'
    case 'delivery_failed':
    case 'cancelled': return 'error'
    case 'returning':
    case 'returned': return 'warning'
    case 'out_for_delivery':
    case 'in_transit': return 'info'
    default: return 'primary'
  }
}

const getStatusLabel = (status?: string) => {
  if (!status) return t('status.pending')
  const key = `status.${status}`
  return t(key) !== key ? t(key) : status
}
</script>

<template>
  <div class="p-4 sm:p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 space-y-4">
    <div class="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <UIcon name="i-lucide-truck" class="w-5 h-5 text-primary" />
        </div>
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-sm text-gray-900 dark:text-white">
              {{ localShipment?.carrierName || shippingInfo?.carrierName || $t('shipping.manual_carrier') }}
            </span>
            <UBadge
              :color="getStatusColor(localShipment?.status || shippingInfo?.shipmentStatus)"
              variant="subtle"
              size="xs"
            >
              {{ getStatusLabel(localShipment?.status || shippingInfo?.shipmentStatus) }}
            </UBadge>
          </div>
          <div v-if="localShipment?.trackingNumber || shippingInfo?.trackingNumber" class="text-xs text-gray-500 font-mono mt-0.5">
            {{ $t('shipping.tracking_number') }}: <span class="font-semibold text-gray-800 dark:text-gray-200">{{ localShipment?.trackingNumber || shippingInfo?.trackingNumber }}</span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          v-if="allowRefresh && (localShipment?._id || shippingInfo?.shipmentId) && (localShipment?.carrierCode !== 'manual')"
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-refresh-cw"
          :loading="loading.tracking"
          @click="handleRefresh"
        >
          {{ $t('shipping.sync_tracking') }}
        </UButton>
      </div>
    </div>

    <div
      v-if="localShipment?.currentLocation || shippingInfo?.currentLocation"
      class="text-xs p-2.5 rounded-lg bg-gray-50 dark:bg-gray-800/60 flex items-center gap-2 text-gray-700 dark:text-gray-300"
    >
      <UIcon name="i-lucide-map-pin" class="w-4 h-4 text-primary shrink-0" />
      <span>{{ $t('shipping.current_location') }}: <strong>{{ localShipment?.currentLocation || shippingInfo?.currentLocation }}</strong></span>
    </div>

    <div v-if="localShipment?.trackingLogs && localShipment.trackingLogs.length > 0" class="pt-2">
      <div class="space-y-4 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-200 dark:before:bg-gray-800">
        <div
          v-for="(log, idx) in localShipment.trackingLogs"
          :key="idx"
          class="flex items-start gap-3 relative"
        >
          <div
            class="w-6 h-6 rounded-full flex items-center justify-center shrink-0 z-10"
            :class="idx === 0 ? 'bg-primary text-white shadow-sm ring-4 ring-primary/20' : 'bg-gray-200 dark:bg-gray-800 text-gray-500'"
          >
            <UIcon
              :name="idx === 0 ? 'i-lucide-check' : 'i-lucide-circle'"
              class="w-3 h-3"
            />
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-gray-900 dark:text-white">
                {{ log.description || getStatusLabel(log.status) }}
              </span>
              <span class="text-gray-400 text-[11px]">
                {{ formatDate(log.timestamp) }}
              </span>
            </div>
            <div v-if="log.location" class="text-[11px] text-gray-500 mt-0.5">
              {{ log.location }}
            </div>
          </div>
        </div>
      </div>
    </div>
    <div v-else class="text-xs text-gray-400 italic py-2 text-center">
      {{ $t('shipping.no_tracking_logs') }}
    </div>
  </div>
</template>
