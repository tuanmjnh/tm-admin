<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const { formatCurrency } = useCurrency()
const { formatDate } = useDateTime()
const localePath = useLocalePath()
const toast = useToast()
const { copy } = useClipboard()

const onCopy = (text: string) => {
  if (!text) return
  copy(text)
  toast.add({ title: t('common.copied'), icon: 'i-lucide-check-circle', color: 'success' })
}

const {
  fetchQuotationDetail,
  currentQuotation,
  updateQuotation,
  sendQuote,
  confirmQuotation,
  cancelQuotation,
  convertToOrder,
  fetchHistory,
  loading
} = useAdminQuotation()

const quotation = computed(() => currentQuotation.value)
const isEditing = ref(false)
const editableItems = ref<any[]>([])
const editableDiscount = ref(0)
const editableShippingFee = ref(0)
const editableAdminNote = ref('')
const editableInternalNote = ref('')
const historyList = ref<any[]>([])
const showHistoryModal = ref(false)

const showConfirmModal = ref(false)
const actionType = ref<'send_quote' | 'confirm_quote' | 'cancel' | 'convert'>('send_quote')

const confirmConfig = computed(() => {
  const type = actionType.value
  const code = quotation.value?.code || ''

  const configMap: Record<string, { color: string, icon: string, title: string, action: string }> = {
    send_quote: {
      color: 'primary',
      icon: 'i-lucide-send',
      title: t('quotations.send_quote'),
      action: t('quotations.send_quote')
    },
    confirm_quote: {
      color: 'primary',
      icon: 'i-lucide-check-circle',
      title: t('quotations.confirm_quote'),
      action: t('quotations.confirm_quote')
    },
    convert: {
      color: 'primary',
      icon: 'i-lucide-shopping-cart',
      title: t('quotations.convert_to_order'),
      action: t('quotations.convert_to_order')
    },
    cancel: {
      color: 'error',
      icon: 'i-lucide-x-circle',
      title: t('quotations.cancel'),
      action: t('quotations.cancel')
    }
  }

  const cfg = configMap[type] || { color: 'neutral', icon: 'i-lucide-info', title: t('common.confirm'), action: t('common.confirm') }

  return {
    title: cfg.title,
    description: t('confirm.confirm_desc_name', [code]),
    confirmLabel: cfg.action,
    color: cfg.color as any,
    icon: cfg.icon
  }
})

const loadData = async () => {
  const data = await fetchQuotationDetail(id)
  if (data) {
    editableItems.value = JSON.parse(JSON.stringify(data.items || []))
    editableDiscount.value = data.discountAmount || 0
    editableShippingFee.value = data.shippingFee || 0
    editableAdminNote.value = data.adminNote || ''
    editableInternalNote.value = data.internalNote || ''
  }
}

const onStartEdit = () => {
  isEditing.value = true
}

const onCancelEdit = () => {
  isEditing.value = false
  if (quotation.value) {
    editableItems.value = JSON.parse(JSON.stringify(quotation.value.items || []))
    editableDiscount.value = quotation.value.discountAmount || 0
    editableShippingFee.value = quotation.value.shippingFee || 0
    editableAdminNote.value = quotation.value.adminNote || ''
    editableInternalNote.value = quotation.value.internalNote || ''
  }
}

const onSaveEdit = async () => {
  if (loading.value.action) return
  try {
    await updateQuotation(id, {
      items: editableItems.value,
      discountAmount: editableDiscount.value,
      shippingFee: editableShippingFee.value,
      adminNote: editableAdminNote.value,
      internalNote: editableInternalNote.value
    })
    isEditing.value = false
    await loadData()
  } catch (e) { }
}

const triggerAction = (type: typeof actionType.value) => {
  actionType.value = type
  showConfirmModal.value = true
}

const onExecuteAction = async () => {
  if (loading.value.action) return
  const type = actionType.value
  try {
    if (type === 'send_quote') {
      await sendQuote(id, {
        items: editableItems.value,
        discountAmount: editableDiscount.value,
        shippingFee: editableShippingFee.value,
        adminNote: editableAdminNote.value,
        internalNote: editableInternalNote.value
      })
      isEditing.value = false
      await loadData()
    } else if (type === 'confirm_quote') {
      await confirmQuotation(id)
      await loadData()
    } else if (type === 'convert') {
      const res = await convertToOrder(id)
      if (res?.order) {
        showConfirmModal.value = false
        navigateTo(localePath('/commerce/orders'))
        return
      }
    } else if (type === 'cancel') {
      await cancelQuotation(id)
      await loadData()
    }
    showConfirmModal.value = false
  } catch (e) { }
}

const openHistory = async () => {
  showHistoryModal.value = true
  historyList.value = await fetchHistory(id)
}

const profitRate = computed(() => {
  if (!quotation.value?.totalAmount) return 0
  return (((quotation.value.estimatedProfit || 0) / quotation.value.totalAmount) * 100).toFixed(1)
})

const getChannelLabel = (channel?: string) => channel === 'portal'
  ? t('quotations.channel_portal')
  : t('quotations.channel_admin')

onMounted(() => {
  loadData()
})
</script>

<template>
  <div v-if="quotation" class="flex flex-col h-full overflow-hidden">
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center w-full md:w-auto gap-2 min-w-0">
        <UButton :to="localePath('/commerce/quotations')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0">
            <div class="flex items-center gap-2">
              <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
                {{ quotation.code }}
              </h1>
              <UBadge color="neutral" variant="subtle" size="xs">v{{ quotation.version || 1 }}</UBadge>
              <LazySharedStatus type="quotation_status" :value="quotation.status" variant="subtle" size="xs" />
              <UButton icon="i-lucide-copy" color="neutral" variant="ghost" size="xs" @click="onCopy(quotation.code)" />
            </div>
            <div class="text-xs text-gray-400 font-normal truncate mt-0.5">
              {{ formatDate(quotation.createdAt) }}
            </div>
          </div>
        </div>
      </div>

      <div class="hidden md:flex justify-end items-center w-full md:w-auto gap-2">


        <UButton v-if="quotation.status === 'confirmed' && !quotation.convertedOrderId" color="primary" variant="soft"
          icon="i-lucide-shopping-cart" :label="$t('quotations.convert_to_order')" :loading="loading.action"
          @click="triggerAction('convert')" />

        <UButton v-if="quotation.convertedOrderId" color="neutral" variant="soft" icon="i-lucide-external-link"
          :to="localePath('/commerce/orders')" :label="$t('quotations.converted_order')" />

        <UButton v-if="['draft', 'submitted', 'revision_requested', 'quoted'].includes(quotation.status)"
          color="primary" variant="soft" icon="i-lucide-send" :label="$t('quotations.send_quote')"
          :loading="loading.action" @click="triggerAction('send_quote')" />

        <UButton v-if="['quoted', 'revision_requested', 'submitted'].includes(quotation.status)" color="primary"
          variant="soft" icon="i-lucide-check-circle" :label="$t('quotations.confirm_quote')" :loading="loading.action"
          @click="triggerAction('confirm_quote')" />

        <UButton v-if="!isEditing && quotation.status !== 'converted'" color="neutral" variant="ghost"
          icon="i-lucide-edit-3" :label="$t('common.edit')" @click="onStartEdit" />

        <template v-else-if="isEditing">
          <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="onCancelEdit" />
          <UButton color="primary" variant="soft" :label="$t('quotations.save_draft')" :loading="loading.action"
            @click="onSaveEdit" />
        </template>
        <UButton variant="ghost" color="secondary" icon="i-lucide-history" @click="openHistory" />
        <CommerceQuotationsExportActions :quotation="quotation" mode="single" />
      </div>
    </div>

    <div class="flex-1 overflow-y-auto p-4 sm:p-6 pb-24 space-y-6">
      <UAlert v-if="quotation.status === 'revision_requested'" icon="i-lucide-message-circle" color="warning"
        :title="$t('status.revision_requested')" :description="quotation.customerNote || ''" />

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2 space-y-6">
          <UCard :ui="{ body: 'space-y-3' }">
            <template #header>
              <h3 class="font-semibold text-sm flex items-center gap-2">
                <UIcon name="i-lucide-user" class="size-4 text-primary" />
                {{ $t('quotations.customer') }} & {{ $t('quotations.shipping_address') }}
              </h3>
            </template>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <div class="text-xs text-gray-500">{{ $t('quotations.customer') }}:</div>
                <div class="font-semibold text-gray-900 dark:text-white">
                  {{ (quotation.customerId as any)?.fullName || (quotation.shippingAddress as any)?.fullName ||
                    $t('common.unknown') }}
                </div>
                <div class="text-xs text-gray-500 font-mono mt-0.5">
                  {{ (quotation.customerId as any)?.phone || (quotation.shippingAddress as any)?.phone || 'N/A' }}
                </div>
              </div>

              <div>
                <div class="text-xs text-gray-500">{{ $t('quotations.shipping_address') }}:</div>
                <div class="text-gray-900 dark:text-white">
                  {{ quotation.shippingAddress?.street }}, {{ quotation.shippingAddress?.ward || '' }} {{
                    quotation.shippingAddress?.district || '' }} {{ quotation.shippingAddress?.city || '' }}
                </div>
              </div>
            </div>
          </UCard>

          <UCard :ui="{ body: 'space-y-3' }">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-semibold text-sm flex items-center gap-2">
                  <UIcon name="i-lucide-user-round" class="size-4 text-primary" />
                  {{ $t('quotations.sender_account_info') }}
                </h3>
                <UBadge v-if="quotation.channel" color="neutral" variant="subtle" size="xs">
                  {{ getChannelLabel(quotation.channel) }}
                </UBadge>
              </div>
            </template>

            <div class="flex items-start gap-3">
              <UAvatar :alt="(quotation.userId as any)?.name || (quotation.userId as any)?.username || 'User'"
                size="md" />
              <div class="flex flex-col min-w-0">
                <span class="text-sm font-bold text-gray-900 dark:text-white truncate">
                  {{ (quotation.userId as any)?.name || (quotation.userId as any)?.username || $t('common.unknown') }}
                </span>
                <span v-if="(quotation.userId as any)?.username" class="text-xs text-gray-500 font-mono">
                  {{ $t('quotations.sender_username') }}: {{ (quotation.userId as any).username }}
                </span>
                <span v-if="(quotation.userId as any)?.email" class="text-xs text-gray-500 font-mono">
                  {{ $t('quotations.sender_email') }}: {{ (quotation.userId as any).email }}
                </span>
                <span v-if="quotation.assignedStaffId" class="text-xs text-gray-400 mt-1">
                  {{ $t('quotations.assigned_staff') }}: {{ (quotation.assignedStaffId as any)?.name ||
                    (quotation.assignedStaffId as any)?.username }}
                </span>
              </div>
            </div>
          </UCard>

          <UCard :ui="{ body: 'p-0' }">
            <template #header>
              <h3 class="font-semibold text-sm flex items-center gap-2">
                <UIcon name="i-lucide-package" class="size-4 text-primary" />
                {{ $t('quotations.items') }} ({{ (isEditing ? editableItems : quotation.items)?.length || 0 }})
              </h3>
            </template>

            <div class="hidden sm:block overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead
                  class="text-xs uppercase bg-gray-50 dark:bg-gray-800 text-gray-500 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th class="px-3 py-2.5">{{ $t('quotations.items') }}</th>
                    <th class="px-2 py-2.5 text-right">{{ $t('quotations.estimated_cost') }}</th>
                    <th class="px-2 py-2.5 text-right">{{ $t('quotations.price_per_unit') }}</th>
                    <th class="px-2 py-2.5 text-center w-24">{{ $t('common.quantity') }}</th>
                    <th class="px-2 py-2.5 text-right">{{ $t('quotations.total') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 dark:divide-gray-800">
                  <tr v-for="(item, idx) in (isEditing ? editableItems : quotation.items)" :key="idx">
                    <td class="px-3 py-2.5">
                      <div class="font-medium text-gray-900 dark:text-white">{{ item.itemName }}</div>
                      <div class="text-xs text-gray-400 font-mono">SKU: {{ item.sku || 'N/A' }}</div>
                      <div v-if="item.note" class="text-xs text-gray-500 italic mt-0.5">Note: {{ item.note }}</div>
                    </td>

                    <td class="px-2 py-2.5 text-right text-xs text-gray-500">
                      {{ formatCurrency(item.importPrice || 0) }}
                    </td>

                    <td class="px-2 py-2.5 text-right">
                      <UInput v-if="isEditing" v-model.number="item.quotedPrice" type="number" size="xs"
                        class="w-28 text-right font-medium ml-auto" />
                      <span v-else class="font-semibold text-gray-900 dark:text-white">
                        {{ formatCurrency(item.quotedPrice || 0) }}
                      </span>
                    </td>

                    <td class="px-2 py-2.5 text-center">
                      <UInput v-if="isEditing" v-model.number="item.quantity" type="number" size="xs" min="1"
                        class="w-16 mx-auto text-center" />
                      <span v-else>{{ item.quantity }}</span>
                    </td>

                    <td class="px-2 py-2.5 text-right font-semibold text-gray-900 dark:text-white">
                      {{ formatCurrency((item.quotedPrice || 0) * (item.quantity || 1)) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="sm:hidden divide-y divide-gray-100 dark:divide-gray-800">
              <div v-for="(item, idx) in (isEditing ? editableItems : quotation.items)" :key="idx"
                class="p-4 space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex flex-col min-w-0">
                    <span class="text-sm font-bold text-gray-900 dark:text-white truncate">{{ item.itemName }}</span>
                    <span class="text-[10px] text-gray-400 font-mono">SKU: {{ item.sku || 'N/A' }}</span>
                  </div>
                  <span class="font-bold text-sky-600 text-sm">
                    {{ formatCurrency((item.quotedPrice || 0) * (item.quantity || 1)) }}
                  </span>
                </div>

                <div v-if="isEditing" class="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <span class="text-[10px] text-gray-400 block mb-1 uppercase">{{ $t('quotations.price_per_unit')
                      }}</span>
                    <UInput v-model.number="item.quotedPrice" type="number" size="sm" class="w-full text-right" />
                  </div>
                  <div>
                    <span class="text-[10px] text-gray-400 block mb-1 uppercase">{{ $t('common.quantity') }}</span>
                    <UInput v-model.number="item.quantity" type="number" size="sm" min="1" class="w-full text-center" />
                  </div>
                </div>
                <div v-else class="flex justify-between items-center text-xs text-gray-500 pt-1">
                  <span>{{ item.quantity }} x {{ formatCurrency(item.quotedPrice || 0) }}</span>
                  <span>{{ $t('quotations.estimated_cost') }}: {{ formatCurrency(item.importPrice || 0) }}</span>
                </div>
              </div>
            </div>
          </UCard>

          <UCard :ui="{ body: 'space-y-4' }">
            <div>
              <div class="text-xs font-semibold uppercase text-gray-400 mb-1">
                {{ $t('quotations.customer_notes') }}:
              </div>
              <p
                class="text-sm text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800/50 p-2.5 rounded-lg border border-gray-100 dark:border-gray-800">
                {{ quotation.customerNote || '-' }}
              </p>
            </div>

            <div>
              <div class="text-xs font-semibold uppercase text-gray-400 mb-1">{{ $t('quotations.admin_notes') }}:</div>
              <UTextarea v-if="isEditing" v-model="editableAdminNote" :rows="2" class="w-full" />
              <p v-else
                class="text-sm text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800/50 p-2.5 rounded-lg border border-gray-100 dark:border-gray-800">
                {{ quotation.adminNote || '-' }}
              </p>
            </div>

            <div>
              <div class="text-xs font-semibold uppercase text-gray-400 mb-1">
                {{ $t('quotations.internal_notes') }}:
              </div>
              <UTextarea v-if="isEditing" v-model="editableInternalNote" :rows="2" class="w-full" />
              <p v-else
                class="text-sm text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800/50 p-2.5 rounded-lg border border-gray-100 dark:border-gray-800">
                {{ quotation.internalNote || '-' }}
              </p>
            </div>
          </UCard>
        </div>

        <div class="space-y-6">
          <UCard :ui="{ body: 'space-y-4' }">
            <template #header>
              <h3 class="font-semibold text-base flex items-center gap-2">
                <UIcon name="i-lucide-calculator" class="size-5 text-primary" />
                {{ $t('quotations.total_amount') }}
              </h3>
            </template>

            <div class="space-y-3 text-sm">
              <div class="flex justify-between text-gray-600 dark:text-gray-400">
                <span>{{ $t('quotations.subtotal') }}:</span>
                <span class="font-medium text-gray-900 dark:text-white">{{ formatCurrency(quotation.itemsPrice)
                  }}</span>
              </div>

              <div class="flex justify-between items-center text-gray-600 dark:text-gray-400">
                <span>{{ $t('quotations.discount') }}:</span>
                <UInput v-if="isEditing" v-model.number="editableDiscount" type="number" size="xs" min="0"
                  class="w-28 text-right" />
                <span v-else class="font-medium text-gray-900 dark:text-white">{{
                  formatCurrency(quotation.discountAmount ||
                    0) }}</span>
              </div>

              <div class="flex justify-between items-center text-gray-600 dark:text-gray-400">
                <span>{{ $t('quotations.shipping_fee') }}:</span>
                <UInput v-if="isEditing" v-model.number="editableShippingFee" type="number" size="xs" min="0"
                  class="w-28 text-right" />
                <span v-else class="font-medium text-gray-900 dark:text-white">{{ formatCurrency(quotation.shippingFee
                  || 0)
                  }}</span>
              </div>

              <div class="border-t border-gray-200 dark:border-gray-800 pt-3 flex justify-between items-center">
                <span class="font-semibold text-base">{{ $t('quotations.total_amount') }}:</span>
                <span class="font-bold text-xl text-primary">{{ formatCurrency(quotation.totalAmount) }}</span>
              </div>
            </div>

            <div class="border-t border-dashed border-gray-200 dark:border-gray-800 pt-4 space-y-2">
              <div class="flex justify-between text-xs text-gray-500">
                <span>{{ $t('quotations.estimated_cost') }}:</span>
                <span>{{ formatCurrency(quotation.estimatedCost || 0) }}</span>
              </div>

              <div class="flex justify-between text-sm font-semibold"
                :class="(quotation.estimatedProfit || 0) >= 0 ? 'text-success' : 'text-error'">
                <span>{{ $t('quotations.estimated_profit') }}:</span>
                <span>{{ formatCurrency(quotation.estimatedProfit || 0) }}</span>
              </div>

              <div class="flex justify-between text-xs text-gray-400">
                <span>{{ $t('quotations.profit_rate') }}:</span>
                <span>{{ profitRate }}%</span>
              </div>
            </div>
          </UCard>
        </div>
      </div>
    </div>

    <div
      class="md:hidden fixed bottom-0 left-0 right-0 p-3 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 z-30">
      <div class="flex items-center gap-1.5 min-w-0">
        <CommerceQuotationsExportActions :quotation="quotation" mode="single" size="xs" />
        <UButton v-if="!['cancelled', 'converted'].includes(quotation.status)" color="error" variant="ghost" size="xs"
          icon="i-lucide-x-circle" :label="$t('quotations.cancel')" @click="triggerAction('cancel')" />
        <UButton variant="ghost" color="neutral" size="xs" icon="i-lucide-history" @click="openHistory" />
      </div>

      <div class="flex items-center gap-1.5">
        <UButton v-if="quotation.status === 'confirmed' && !quotation.convertedOrderId" color="primary" variant="soft"
          size="sm" icon="i-lucide-shopping-cart" :label="$t('quotations.convert_to_order')"
          @click="triggerAction('convert')" />

        <UButton v-if="['draft', 'submitted', 'revision_requested', 'quoted'].includes(quotation.status)"
          color="primary" variant="soft" size="sm" icon="i-lucide-send" :label="$t('quotations.send_quote')"
          :loading="loading.action" @click="triggerAction('send_quote')" />

        <UButton v-if="['quoted', 'revision_requested', 'submitted'].includes(quotation.status)" color="primary"
          variant="soft" size="sm" icon="i-lucide-check-circle" :label="$t('quotations.confirm_quote')"
          :loading="loading.action" @click="triggerAction('confirm_quote')" />
      </div>
    </div>

    <LazyBaseConfirmModal v-model="showConfirmModal" :title="confirmConfig.title"
      :description="confirmConfig.description" :confirm-label="confirmConfig.confirmLabel"
      :cancel-label="$t('common.cancel')" :color="confirmConfig.color" :icon="confirmConfig.icon"
      :loading="loading.action" @confirm="onExecuteAction" @cancel="showConfirmModal = false" />

    <LazySharedHistoryModal v-if="historyList" v-model="showHistoryModal"
      :url="`/api/v1/admin/commerce/quotations/${quotation._id}/history`" />
  </div>
</template>
