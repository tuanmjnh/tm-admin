<script setup lang="ts">
import { useShipping } from '~~/app/composables/commerce/useShipping'

const { t } = useI18n()
const {
  carriers,
  loading,
  fetchCarriers,
  connectCarrier,
  updateCarrierStatus,
  disconnectCarrier,
  updateCarrierConfig
} = useShipping()

const { fetchList: fetchWarehouses, warehouses } = useAdminWarehouse()
const toast = useToast()

const selectedCarrier = ref<any>(null)
const showConnectModal = ref(false)
const showDisconnectModal = ref(false)
const carrierToDisconnect = ref<any>(null)

const connectForm = reactive({
  code: '',
  environment: 'production' as 'sandbox' | 'production',
  username: '',
  password: '',
  appId: '',
  appSecret: '',
  customerCode: '',
  defaultServiceCode: '',
  autoCompleteOrderOnDelivered: true,
  defaultNote: 'Cho xem hàng, không cho thử hàng'
})

const showWarehouseModal = ref(false)
const mappingForm = ref<any[]>([])

onMounted(async () => {
  await fetchCarriers()
  await fetchWarehouses({ limit: 100 })
})

const openConnectModal = (carrier: any) => {
  selectedCarrier.value = carrier
  connectForm.code = carrier.code
  connectForm.environment = carrier.environment || 'production'
  connectForm.username = carrier.credentials?.username || ''
  connectForm.password = ''
  connectForm.appId = carrier.credentials?.appId || ''
  connectForm.appSecret = ''
  connectForm.customerCode = carrier.credentials?.customerCode || ''
  connectForm.defaultServiceCode = carrier.settings?.defaultServiceCode || ''
  connectForm.autoCompleteOrderOnDelivered = carrier.settings?.autoCompleteOrderOnDelivered ?? true
  connectForm.defaultNote = carrier.settings?.defaultNote || 'Cho xem hàng, không cho thử hàng'
  showConnectModal.value = true
}

const handleSaveConnect = async () => {
  if (!connectForm.code) return

  const credentials: any = {
    username: connectForm.username,
    customerCode: connectForm.customerCode,
    appId: connectForm.appId
  }
  if (connectForm.password) credentials.password = connectForm.password
  if (connectForm.appSecret) credentials.appSecret = connectForm.appSecret

  const res = await connectCarrier({
    code: connectForm.code,
    environment: connectForm.environment,
    credentials,
    settings: {
      defaultServiceCode: connectForm.defaultServiceCode,
      autoCompleteOrderOnDelivered: connectForm.autoCompleteOrderOnDelivered,
      defaultNote: connectForm.defaultNote
    }
  })

  if (res) {
    showConnectModal.value = false
  }
}

const handleToggleActive = async (carrier: any) => {
  await updateCarrierStatus(carrier.code, !carrier.isActive)
}

const handleSetDefault = async (carrier: any) => {
  await updateCarrierStatus(carrier.code, undefined, true)
}

const openDisconnect = (carrier: any) => {
  carrierToDisconnect.value = carrier
  showDisconnectModal.value = true
}

const handleConfirmDisconnect = async () => {
  if (carrierToDisconnect.value) {
    await disconnectCarrier(carrierToDisconnect.value.code)
    showDisconnectModal.value = false
  }
}

const openWarehouseModal = (carrier: any) => {
  selectedCarrier.value = carrier
  mappingForm.value = warehouses.value.map(wh => {
    const existing = carrier.warehouseMappings?.find((m: any) => m.warehouseId === wh._id)
    return {
      warehouseId: wh._id,
      warehouseTitle: wh.title,
      senderName: existing?.senderName || wh.title,
      senderPhone: existing?.senderPhone || wh.phone || '',
      address: existing?.address || ((wh.address as any)?.street || wh.address || ''),
      provinceCode: existing?.provinceCode || (wh.address as any)?.city || '',
      districtCode: existing?.districtCode || '',
      wardCode: existing?.wardCode || ''
    }
  })
  showWarehouseModal.value = true
}

const handleSaveMappings = async () => {
  if (!selectedCarrier.value) return
  await updateCarrierConfig(selectedCarrier.value.code, {
    warehouseMappings: mappingForm.value
  })
  showWarehouseModal.value = false
}
</script>

<template>
  <div class="h-full flex flex-col min-h-0 relative">
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 h-16 sm:h-20 px-4 sm:px-6">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <div class="flex flex-col min-w-0">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('shipping.title') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('shipping.description') }}
          </div>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UButton color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="loading.carriers"
          @click="fetchCarriers">
          {{ $t('common.refreshing') }}
        </UButton>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto p-4 sm:p-6 pb-24">
      <div class="max-w-6xl mx-auto space-y-6">
        <UAlert color="primary" variant="subtle" icon="i-lucide-info" :title="$t('shipping.manual_carrier')"
          :description="$t('shipping.manual_carrier_desc')" />

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <UCard v-for="carrier in carriers" :key="carrier.code"
            :ui="{ body: 'p-5 flex flex-col justify-between h-full' }"
            class="relative border transition-all duration-200 hover:shadow-md"
            :class="carrier.isConnected && carrier.isActive ? 'border-primary/50' : 'border-gray-200 dark:border-gray-800'">
            <div>
              <div class="flex items-start justify-between gap-3 mb-4">
                <div class="flex items-center gap-3">
                  <div
                    class="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center p-2 border border-gray-200 dark:border-gray-700">
                    <UIcon name="i-lucide-truck" class="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 class="font-bold text-base text-gray-900 dark:text-white leading-tight">
                      {{ carrier.title }}
                    </h3>
                    <div class="flex items-center gap-2 mt-1">
                      <UBadge :color="carrier.isConnected ? 'success' : 'neutral'" variant="subtle" size="xs">
                        {{ carrier.isConnected ? $t('shipping.connected') : $t('shipping.disconnected') }}
                      </UBadge>
                      <UBadge v-if="carrier.isDefault" color="primary" variant="subtle" size="xs">
                        Default
                      </UBadge>
                    </div>
                  </div>
                </div>

                <USwitch v-if="carrier.isConnected" :model-value="carrier.isActive" :disabled="loading.action"
                  @update:model-value="() => handleToggleActive(carrier)" />
              </div>

              <p class="text-xs text-gray-500 line-clamp-2 mb-4">
                {{ carrier.description }}
              </p>

              <div v-if="carrier.isConnected"
                class="space-y-2 text-xs text-gray-600 dark:text-gray-400 mb-4 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
                <div class="flex justify-between">
                  <span>{{ $t('shipping.environment') }}:</span>
                  <span class="font-semibold uppercase">{{ carrier.environment }}</span>
                </div>
                <div class="flex justify-between">
                  <span>{{ $t('shipping.auto_complete') }}:</span>
                  <span class="font-semibold">{{ carrier.settings?.autoCompleteOrderOnDelivered ? $t('status.active') :
                    $t('status.inactive') }}</span>
                </div>
              </div>
            </div>

            <div class="pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2 justify-end">
              <template v-if="carrier.isConnected">
                <UButton v-if="!carrier.isDefault" color="neutral" variant="ghost" size="xs"
                  @click="handleSetDefault(carrier)">
                  Default
                </UButton>
                <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-warehouse"
                  @click="openWarehouseModal(carrier)">
                  {{ $t('shipping.warehouse_mapping') }}
                </UButton>
                <UButton color="primary" variant="outline" size="xs" icon="i-lucide-settings"
                  @click="openConnectModal(carrier)">
                  {{ $t('shipping.configure_carrier') }}
                </UButton>
                <UButton color="error" variant="ghost" size="xs" icon="i-lucide-power-off"
                  @click="openDisconnect(carrier)" />
              </template>
              <template v-else>
                <UButton color="primary" variant="solid" size="sm" class="w-full justify-center" icon="i-lucide-link"
                  @click="openConnectModal(carrier)">
                  {{ $t('shipping.connect') }}
                </UButton>
              </template>
            </div>
          </UCard>
        </div>
      </div>
    </div>

    <UModal v-model:open="showConnectModal">
      <template #content>
        <div class="p-6 space-y-5">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <UIcon name="i-lucide-link" class="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 class="text-base font-bold text-gray-900 dark:text-white">
                {{ selectedCarrier?.title }} - {{ $t('shipping.configure_carrier') }}
              </h3>
              <p class="text-xs text-gray-500">
                {{ $t('shipping.connected_carriers_desc') }}
              </p>
            </div>
          </div>

          <div class="space-y-4">
            <UFormField :label="$t('shipping.environment')">
              <USelect v-model="connectForm.environment" :items="[
                { label: $t('shipping.production'), value: 'production' },
                { label: $t('shipping.sandbox'), value: 'sandbox' }
              ]" class="w-full" />
            </UFormField>

            <template v-if="connectForm.code === 'spx_express'">
              <UFormField :label="$t('shipping.app_id')" required>
                <UInput v-model="connectForm.appId" class="w-full" />
              </UFormField>
              <UFormField :label="$t('shipping.app_secret')" required>
                <UInput v-model="connectForm.appSecret" type="password" class="w-full" />
              </UFormField>
            </template>

            <template v-else>
              <UFormField :label="$t('shipping.username')" required>
                <UInput v-model="connectForm.username" class="w-full" />
              </UFormField>
              <UFormField :label="$t('shipping.password')" required>
                <UInput v-model="connectForm.password" type="password" class="w-full" />
              </UFormField>
              <UFormField v-if="connectForm.code === 'vnpost'" :label="$t('shipping.app_id')">
                <UInput v-model="connectForm.customerCode" class="w-full" />
              </UFormField>
            </template>

            <UFormField :label="$t('shipping.manual_ship_note')">
              <UInput v-model="connectForm.defaultNote" class="w-full" />
            </UFormField>

            <div class="flex items-center justify-between pt-2">
              <span class="text-xs text-gray-700 dark:text-gray-300">
                {{ $t('shipping.auto_complete') }}
              </span>
              <USwitch v-model="connectForm.autoCompleteOrderOnDelivered" />
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-800">
            <UButton color="neutral" variant="ghost" @click="showConnectModal = false">
              {{ $t('common.preview') }}
            </UButton>
            <UButton color="primary" variant="solid" :loading="loading.action" @click="handleSaveConnect">
              {{ $t('common.add') }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>

    <UModal v-model:open="showWarehouseModal">
      <template #content>
        <div class="p-6 space-y-5">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <UIcon name="i-lucide-warehouse" class="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 class="text-base font-bold text-gray-900 dark:text-white">
                {{ selectedCarrier?.title }} - {{ $t('shipping.warehouse_mapping') }}
              </h3>
              <p class="text-xs text-gray-500">
                {{ $t('shipping.connected_carriers_desc') }}
              </p>
            </div>
          </div>

          <div class="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
            <div v-for="item in mappingForm" :key="item.warehouseId"
              class="p-4 rounded-xl border border-gray-200 dark:border-gray-800 space-y-3 bg-gray-50 dark:bg-gray-800/40">
              <div class="font-bold text-sm text-primary">
                {{ item.warehouseTitle }}
              </div>
              <div class="grid grid-cols-2 gap-3">
                <UFormField :label="$t('shipping.sender_name')">
                  <UInput v-model="item.senderName" class="w-full" />
                </UFormField>
                <UFormField :label="$t('shipping.sender_phone')">
                  <UInput v-model="item.senderPhone" class="w-full" />
                </UFormField>
              </div>
              <UFormField :label="$t('shipping.sender_address')">
                <UInput v-model="item.address" class="w-full" />
              </UFormField>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-800">
            <UButton color="neutral" variant="ghost" @click="showWarehouseModal = false">
              {{ $t('common.preview') }}
            </UButton>
            <UButton color="primary" variant="solid" :loading="loading.action" @click="handleSaveMappings">
              {{ $t('common.add') }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>

    <UModal v-model:open="showDisconnectModal">
      <template #content>
        <div class="p-6 space-y-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-error/10 flex items-center justify-center">
              <UIcon name="i-lucide-alert-triangle" class="w-5 h-5 text-error" />
            </div>
            <div>
              <h3 class="text-base font-bold text-gray-900 dark:text-white">
                {{ carrierToDisconnect?.title }} - {{ $t('shipping.disconnect') }}?
              </h3>
              <p class="text-xs text-gray-500">
                {{ $t('shipping.disconnected') }}
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-4">
            <UButton color="neutral" variant="ghost" @click="showDisconnectModal = false">
              {{ $t('common.preview') }}
            </UButton>
            <UButton color="error" variant="solid" :loading="loading.action" @click="handleConfirmDisconnect">
              {{ $t('shipping.disconnect') }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
