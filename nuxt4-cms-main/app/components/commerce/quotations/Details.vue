<script setup lang="ts">
const props = defineProps<{
  id?: string
  quotation?: any
  isSlideover?: boolean
}>()

const emit = defineEmits(['close', 'updated'])

const {
  fetchQuotationDetail,
  currentQuotation,
  confirmQuotation,
  cancelQuotation,
  convertToOrder,
  sendQuote,
  loading
} = useAdminQuotation()

const { formatDate } = useDateTime()
const { formatCurrency } = useCurrency()
const { t } = useI18n()
const localePath = useLocalePath()
const toast = useToast()
const { copy } = useClipboard()

const onCopy = (text: string) => {
  if (!text) return
  copy(text)
  toast.add({ title: t('common.copied'), icon: 'i-lucide-check-circle', color: 'success' })
}

const getChannelLabel = (channel?: string) => channel === 'portal'
  ? t('quotations.channel_portal')
  : t('quotations.channel_admin')

const loadedQuotation = ref<any>(null)
const data = computed(() => props.quotation || loadedQuotation.value || currentQuotation.value)

const actionLoading = ref(false)
const showConfirmModal = ref(false)
const actionType = ref<'confirm' | 'cancel' | 'convert'>('confirm')

const confirmConfig = computed(() => {
  const type = actionType.value
  const item = data.value

  const configMap: Record<string, { color: string, icon: string }> = {
    confirm: { color: 'primary', icon: 'i-lucide-check-circle' },
    convert: { color: 'primary', icon: 'i-lucide-shopping-cart' },
    cancel: { color: 'error', icon: 'i-lucide-x-circle' }
  }

  const { color, icon } = configMap[type] || { color: 'neutral', icon: 'i-lucide-info' }

  return {
    title: t(`quotations.${type === 'convert' ? 'convert_to_order' : type}`),
    description: t(`confirm.${type === 'convert' ? 'confirm' : type}_desc_name`, [item?.code || '']),
    confirmLabel: t(`quotations.${type === 'convert' ? 'convert_to_order' : type}`),
    color: color as any,
    icon
  }
})

const init = async () => {
  if (props.id) {
    loadedQuotation.value = await fetchQuotationDetail(props.id)
  }
}

onMounted(() => {
  init()
})

watch(() => props.id, (newId) => {
  if (newId) init()
})

const handleStatusAction = (action: 'confirm' | 'cancel' | 'convert') => {
  actionType.value = action
  showConfirmModal.value = true
}

const onExecuteAction = async () => {
  if (!data.value?._id || actionLoading.value) return
  actionLoading.value = true
  try {
    if (actionType.value === 'confirm') {
      await confirmQuotation(data.value._id)
    } else if (actionType.value === 'cancel') {
      await cancelQuotation(data.value._id)
    } else if (actionType.value === 'convert') {
      const res = await convertToOrder(data.value._id)
      if (res?.order) {
        showConfirmModal.value = false
        emit('updated')
        emit('close')
        navigateTo(localePath('/commerce/orders'))
        return
      }
    }
    showConfirmModal.value = false
    emit('updated')
    if (props.id) await init()
  } finally {
    actionLoading.value = false
  }
}

const profitRate = computed(() => {
  if (!data.value?.totalAmount) return 0
  return (((data.value.estimatedProfit || 0) / data.value.totalAmount) * 100).toFixed(1)
})
</script>

<template>
  <div v-if="data" class="flex flex-col h-full bg-white dark:bg-gray-900">
    <div class="p-4 sm:p-6 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <span class="text-base sm:text-lg font-bold font-mono text-primary truncate">
          {{ data.code }}
        </span>
        <div class="flex gap-2">
          <UBadge color="neutral" variant="subtle" size="xs">
            v{{ data.version || 1 }}
          </UBadge>
          <LazySharedStatus type="quotation_status" :value="data.status" variant="subtle" size="sm" />
        </div>
      </div>

      <div class="flex items-center gap-1.5">
        <CommerceQuotationsExportActions :quotation="data" mode="single" size="xs" />
        <UButton icon="i-lucide-copy" color="neutral" variant="ghost" size="xs" @click="onCopy(data.code)" />
        <UButton :to="localePath(`/commerce/quotations/${data._id}`)" icon="i-lucide-external-link" color="neutral"
          variant="ghost" size="xs" />
        <UButton v-if="isSlideover" icon="i-lucide-x" color="neutral" variant="ghost" size="xs"
          @click="emit('close')" />
      </div>
    </div>

    <div class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
      <div
        class="bg-gray-50/70 dark:bg-gray-800/40 rounded-xl p-4 border border-gray-100 dark:border-gray-800 space-y-3">
        <div class="flex items-center justify-between text-xs text-gray-500">
          <span class="font-medium uppercase tracking-wider">{{ $t('quotations.customer') }}</span>
          <span v-if="data.channel" class="capitalize font-mono text-[10px]">{{ data.channel }}</span>
        </div>
        <div class="flex items-start gap-3">
          <UAvatar :alt="data.customerId?.fullName || data.shippingAddress?.fullName || 'Customer'" size="md" />
          <div class="flex flex-col min-w-0">
            <span class="text-sm font-bold text-gray-900 dark:text-white truncate">
              {{ data.customerId?.fullName || data.shippingAddress?.fullName || $t('common.unknown') }}
            </span>
            <span class="text-xs text-gray-500 font-mono">
              {{ data.customerId?.phone || data.shippingAddress?.phone || data.customerId?.email || 'N/A' }}
            </span>
            <span v-if="data.shippingAddress?.street" class="text-xs text-gray-400 mt-1 line-clamp-2">
              {{ data.shippingAddress.street }}, {{ data.shippingAddress.ward }}, {{ data.shippingAddress.district }},
              {{ data.shippingAddress.city }}
            </span>
          </div>
        </div>
      </div>

      <div
        class="bg-gray-50/70 dark:bg-gray-800/40 rounded-xl p-4 border border-gray-100 dark:border-gray-800 space-y-3">
        <div class="flex items-center justify-between text-xs text-gray-500">
          <span class="font-medium uppercase tracking-wider">{{ $t('quotations.sender_account') }}</span>
          <span v-if="data.channel" class="font-mono text-[10px]">{{ getChannelLabel(data.channel) }}</span>
        </div>
        <div class="flex items-start gap-3">
          <UAvatar :alt="data.userId?.name || data.userId?.username || 'User'" size="md" />
          <div class="flex flex-col min-w-0">
            <span class="text-sm font-bold text-gray-900 dark:text-white truncate">
              {{ data.userId?.name || data.userId?.username || $t('common.unknown') }}
            </span>
            <span v-if="data.userId?.username" class="text-xs text-gray-500 font-mono">
              {{ $t('quotations.sender_username') }}: {{ data.userId.username }}
            </span>
            <span v-if="data.userId?.email" class="text-xs text-gray-500 font-mono">
              {{ $t('quotations.sender_email') }}: {{ data.userId.email }}
            </span>
            <span v-if="data.assignedStaffId" class="text-xs text-gray-400 mt-1">
              {{ $t('quotations.assigned_staff') }}: {{ data.assignedStaffId.name || data.assignedStaffId.username }}
            </span>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="bg-gray-50/60 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
          <span class="text-[10px] text-gray-400 uppercase tracking-wider block">{{ $t('quotations.total_amount')
          }}</span>
          <span class="text-sm sm:text-base font-bold text-sky-600 block mt-0.5">
            {{ formatCurrency(data.totalAmount) }}
          </span>
        </div>
        <div class="bg-gray-50/60 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
          <span class="text-[10px] text-gray-400 uppercase tracking-wider block">{{ $t('quotations.estimated_cost')
          }}</span>
          <span class="text-sm sm:text-base font-semibold text-gray-700 dark:text-gray-300 block mt-0.5">
            {{ formatCurrency(data.estimatedCost || 0) }}
          </span>
        </div>
        <div class="bg-gray-50/60 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
          <span class="text-[10px] text-gray-400 uppercase tracking-wider block">{{ $t('quotations.estimated_profit')
          }}</span>
          <span class="text-sm sm:text-base font-bold block mt-0.5"
            :class="(data.estimatedProfit || 0) >= 0 ? 'text-success' : 'text-error'">
            {{ formatCurrency(data.estimatedProfit || 0) }}
          </span>
        </div>
        <div class="bg-gray-50/60 dark:bg-gray-800/30 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
          <span class="text-[10px] text-gray-400 uppercase tracking-wider block">{{ $t('quotations.profit_rate')
          }}</span>
          <span class="text-sm sm:text-base font-bold text-primary block mt-0.5">
            {{ profitRate }}%
          </span>
        </div>
      </div>

      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
            <UIcon name="i-lucide-package" class="size-3.5 text-primary" />
            {{ $t('quotations.items') }} ({{ data.items?.length || 0 }})
          </h4>
        </div>
        <div
          class="divide-y divide-gray-100 dark:divide-gray-800 border border-gray-100 dark:border-gray-800 rounded-xl overflow-hidden">
          <div v-for="(it, idx) in data.items" :key="idx"
            class="p-3 bg-white dark:bg-gray-900 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <UAvatar :src="typeof it.thumbnail === 'string' ? it.thumbnail : it.thumbnail?.url" :alt="it.itemName"
                size="sm" />
              <div class="flex flex-col min-w-0">
                <span class="text-xs font-medium text-gray-900 dark:text-white truncate">
                  {{ it.itemName }}
                </span>
                <span class="text-[10px] font-mono text-gray-400">
                  {{ it.sku }} <span v-if="it.uom">({{ it.uom }})</span>
                </span>
              </div>
            </div>
            <div class="flex flex-col items-end shrink-0">
              <span class="text-xs font-bold text-gray-900 dark:text-white">
                {{ formatCurrency(it.quotedPrice * it.quantity) }}
              </span>
              <span class="text-[10px] text-gray-500">
                {{ it.quantity }} x {{ formatCurrency(it.quotedPrice) }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="space-y-2 border-t border-gray-100 dark:border-gray-800 pt-4 text-xs">
        <div class="flex justify-between text-gray-500">
          <span>{{ $t('quotations.subtotal') }}</span>
          <span class="font-medium text-gray-900 dark:text-white">{{ formatCurrency(data.itemsPrice || 0) }}</span>
        </div>
        <div v-if="data.discountAmount" class="flex justify-between text-gray-500">
          <span>{{ $t('quotations.discount') }}</span>
          <span class="font-medium text-error">-{{ formatCurrency(data.discountAmount) }}</span>
        </div>
        <div v-if="data.shippingFee" class="flex justify-between text-gray-500">
          <span>{{ $t('quotations.shipping_fee') }}</span>
          <span class="font-medium text-gray-900 dark:text-white">+{{ formatCurrency(data.shippingFee) }}</span>
        </div>
        <div class="flex justify-between text-sm font-bold pt-2 border-t border-gray-100 dark:border-gray-800">
          <span class="text-gray-900 dark:text-white">{{ $t('quotations.total') }}</span>
          <span class="text-sky-600 text-base">{{ formatCurrency(data.totalAmount) }}</span>
        </div>
      </div>

      <div v-if="data.customerNote || data.adminNote || data.internalNote" class="space-y-3 pt-2">
        <div v-if="data.customerNote"
          class="p-3 rounded-lg bg-warning-50/50 dark:bg-warning-950/20 border border-warning-200 dark:border-warning-900/40 text-xs">
          <span class="font-bold text-warning-700 dark:text-warning-300 block mb-0.5">{{ $t('quotations.customer_notes')
          }}:</span>
          <p class="text-gray-700 dark:text-gray-300">{{ data.customerNote }}</p>
        </div>
        <div v-if="data.adminNote"
          class="p-3 rounded-lg bg-info-50/50 dark:bg-info-950/20 border border-info-200 dark:border-info-900/40 text-xs">
          <span class="font-bold text-info-700 dark:text-info-300 block mb-0.5">{{ $t('quotations.admin_notes')
          }}:</span>
          <p class="text-gray-700 dark:text-gray-300">{{ data.adminNote }}</p>
        </div>
      </div>

      <div class="text-[11px] text-gray-400 space-y-1 pt-2">
        <div class="flex justify-between">
          <span>{{ $t('quotations.created_at') }}:</span>
          <span>{{ formatDate(data.createdAt) }}</span>
        </div>
        <div v-if="data.validUntil" class="flex justify-between">
          <span>{{ $t('quotations.valid_until') }}:</span>
          <span>{{ formatDate(data.validUntil) }}</span>
        </div>
      </div>
    </div>

    <div
      class="p-3 sm:p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <UButton v-if="!['cancelled', 'converted'].includes(data.status)" color="error" variant="ghost" size="sm"
          icon="i-lucide-x-circle" :label="$t('quotations.cancel')" @click="handleStatusAction('cancel')" />
      </div>

      <div class="flex items-center gap-2">
        <UButton v-if="['quoted', 'revision_requested', 'submitted'].includes(data.status)" color="primary"
          variant="soft" size="sm" icon="i-lucide-check-circle" :label="$t('quotations.confirm_quote')"
          @click="handleStatusAction('confirm')" />

        <UButton v-if="data.status === 'confirmed' && !data.convertedOrderId" color="primary" variant="soft" size="sm"
          icon="i-lucide-shopping-cart" :label="$t('quotations.convert_to_order')"
          @click="handleStatusAction('convert')" />

        <UButton v-if="data.convertedOrderId" color="neutral" variant="soft" size="sm" icon="i-lucide-external-link"
          :to="localePath('/commerce/orders')" :label="$t('quotations.converted_order')" />

        <UButton :to="localePath(`/commerce/quotations/${data._id}`)" color="neutral" variant="ghost" size="sm"
          icon="i-lucide-eye" :label="$t('common.details')" />
      </div>
    </div>

    <LazyBaseConfirmModal v-model="showConfirmModal" :title="confirmConfig.title"
      :description="confirmConfig.description" :confirm-label="confirmConfig.confirmLabel"
      :cancel-label="$t('common.cancel')" :color="confirmConfig.color" :icon="confirmConfig.icon"
      :loading="actionLoading" @confirm="onExecuteAction" @cancel="showConfirmModal = false" />
  </div>
</template>
