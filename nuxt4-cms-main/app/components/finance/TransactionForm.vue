<script setup lang="ts">
const { t } = useI18n()
const { fetchOptions, getOptionTitle } = useSystemData()
const { getCurrencyCode } = useCurrency()
const { schema, refModelOptions, paymentMethodOptions, partnerTypeOptions, getRefModelLabel, getPaymentMethodLabel } = useTransaction()

const props = defineProps<{
  initialData?: Partial<Models.PaymentTransaction>
  mode?: 'form' | 'quick'
  readOnly?: boolean
}>()

const formRef = ref()
const state = reactive<Models.PaymentTransaction>({
  amount: props.initialData?.amount || 0,
  type: props.initialData?.type || 'in',
  category: props.initialData?.category || 'sale',
  source: props.initialData?.source || 'admin',
  method: props.initialData?.method || 'cash',
  referenceId: props.initialData?.referenceId || '',
  referenceCode: props.initialData?.referenceCode || '',
  referenceModel: props.initialData?.referenceModel || 'None',
  partnerId: props.initialData?.partnerId || '',
  partnerName: props.initialData?.partnerName || '',
  partnerType: props.initialData?.partnerType || 'Customer',
  partnerAvatar: props.initialData?.partnerAvatar || '',
  note: props.initialData?.note || ''
})

// Sync if props change
watch(() => props.initialData, (val) => {
  if (val) {
    Object.keys(state).forEach((key) => {
      const k = key as keyof Models.PaymentTransaction
      if (val[k] !== undefined) {
        ; (state as any)[k] = val[k]
      }
    })
  }
}, { deep: true, immediate: true })

const categories = ref<any[]>([])

onMounted(async () => {
  categories.value = await fetchOptions('transaction_category')
})

const categoryOptions = computed(() => {
  if (!categories.value?.length) return []
  return categories.value
    .filter(c => {
      const type = c.meta?.type
      if (!type || type === 'any') return true
      return type === state.type
    })
    .map(c => ({
      label: getOptionTitle('transaction_category', c.code),
      value: c.code
    }))
})

// Auto-reset category when type changes if current category is not valid for new type
watch(() => state.type, (newType) => {
  const currentCategory = categories.value.find(c => c.code === state.category)
  if (currentCategory && currentCategory.meta?.type !== 'any' && currentCategory.meta?.type !== newType) {
    const defaultForType = categories.value.find(c => c.meta?.type === newType)
    state.category = defaultForType?.code || 'other'
  }
})

const transactionOptions = computed(() => [
  { label: t('finance.income'), value: 'in' },
  { label: t('finance.expense'), value: 'out' }
])

const isLinked = computed(() => !!state.referenceId)
const isReferenceRequired = computed(() => {
  const debtCategories = ['sale', 'debt_collection', 'purchase', 'debt_payment']
  return debtCategories.includes(state.category)
})

const emit = defineEmits<{
  (e: 'submit', data: Models.PaymentTransaction): void
}>()

const handleSubmit = (event: any) => {
  const data = JSON.parse(JSON.stringify(event.data))
  // Clean empty ID strings to avoid BSON error
  if (data.partnerId === '') delete data.partnerId
  if (data.referenceId === '') delete data.referenceId

  emit('submit', data)
}

const submit = () => {
  if (props.mode === 'quick') {
    emit('submit', state)
  } else {
    formRef.value?.submit()
  }
}

// Search is now handled in PartnerSelect component
const isSearching = ref(false)
const lookupStatus = ref<{ type: 'success' | 'error' | 'none', message: string }>({ type: 'none', message: '' })

const lookupReference = async (codeValue: string) => {
  if (!codeValue || codeValue.length < 3) {
    lookupStatus.value = { type: 'none', message: '' }
    state.referenceId = ''
    state.referenceModel = 'None'
    // Optional: Reset amount if needed, but keeping for now as user might have manual entry
    return
  }

  isSearching.value = true
  lookupStatus.value = { type: 'none', message: '' }
  try {
    const code = codeValue.trim()
    let result: any = null
    let foundModel: typeof REF_MODELS[number] = 'None'

    // 1. Try searching in Orders first
    const orderRes: any = await $api('/api/v1/admin/commerce/orders/list', {
      method: 'POST',
      body: { q: code, limit: 1 }
    })
    if (orderRes.data?.length) {
      const match = orderRes.data.find((i: any) => i.code?.toUpperCase() === code.toUpperCase())
      if (match) {
        result = match
        foundModel = 'Order'
      }
    }

    // 2. If not found, try searching in Purchase Orders
    if (!result) {
      const poRes: any = await $api('/api/v1/admin/inventory/purchase-orders', {
        method: 'GET',
        params: { search: code, limit: 10 }
      })
      if (poRes.data?.length) {
        const match = poRes.data.find((i: any) => i.code?.toUpperCase() === code.toUpperCase())
        if (match) {
          result = match
          foundModel = 'PurchaseOrder'
        }
      }
    }

    if (result && foundModel !== 'None') {
      state.referenceModel = foundModel
      state.referenceId = result._id
      state.amount = Math.max(0, (result.totalAmount || 0) - (result.paidAmount || 0))

      if (foundModel === 'Order') {
        state.type = 'in'
        state.category = 'sale'
        const customer = result.customerId
        if (customer) {
          state.partnerId = customer._id
          state.partnerType = 'Customer'
          const user = customer.userId
          state.partnerName = user?.profile?.fullName || user?.username || t('common.guest')
          state.partnerAvatar = getImage(user?.profile?.avatar)
        }
      } else if (foundModel === 'PurchaseOrder') {
        state.type = 'out'
        state.category = 'purchase'
        const supplier = result.supplierId
        if (supplier) {
          state.partnerId = typeof supplier === 'string' ? supplier : supplier._id
          state.partnerType = 'Supplier'
          state.partnerName = typeof supplier === 'string' ? 'Supplier' : (supplier.title || supplier.name || 'Supplier')
        }
      }
      lookupStatus.value = { type: 'success', message: `${t('common.found')}: ${foundModel}` }
    } else {
      lookupStatus.value = { type: 'error', message: t('common.no_data') }
      state.referenceId = ''
    }
  } catch (error) {
    console.error('Failed to lookup reference', error)
    lookupStatus.value = { type: 'error', message: t('error.server_error') }
  } finally {
    isSearching.value = false
  }
}

const debouncedLookup = useDebounceFn((code: string) => {
  lookupReference(code)
}, 800)

watch(() => state.referenceCode, (newCode) => {
  debouncedLookup(newCode || '')
})

watch(() => state.referenceModel, () => {
  if (state.referenceCode) {
    debouncedLookup(state.referenceCode)
  }
})

// Reset partner details on type change
watch(() => state.partnerType, () => {
  state.partnerId = ''
  state.partnerName = ''
  state.partnerAvatar = ''
})

defineExpose({
  submit
})
</script>

<template>
  <div v-if="props.mode === 'quick'" class="space-y-4">
    <!-- Quick Detail Summary View -->
    <div
      class="bg-gray-50/50 dark:bg-gray-800/30 rounded-2xl border border-gray-100 dark:border-gray-800 overflow-hidden shadow-sm">
      <div class="p-6 space-y-6 relative overflow-hidden">
        <!-- Abstract Background Decoration -->
        <div class="absolute -top-10 -right-10 w-32 h-32 bg-primary/5 rounded-full blur-3xl pointer-events-none"></div>
        <div class="absolute -bottom-10 -left-10 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl pointer-events-none">
        </div>

        <!-- Header: Partner & Type -->
        <div class="flex items-center justify-between gap-4 relative z-10">
          <div class="flex items-center gap-3">
            <UAvatar :src="state?.partnerAvatar" :alt="state?.partnerName" size="md"
              class="ring-2 ring-white dark:ring-gray-800 shadow-sm" />
            <div class="flex flex-col min-w-0">
              <span class="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                {{ state.partnerType }}
              </span>
              <span class="text-sm font-bold truncate">
                {{ state.partnerName || $t('common.unknown') }}
              </span>
            </div>
          </div>
          <UBadge :color="state.type === 'in' ? 'success' : 'error'" variant="soft" size="sm"
            class="rounded-full px-3 py-1 font-bold">
            <UIcon :name="state.type === 'in' ? 'i-lucide-arrow-down-left' : 'i-lucide-arrow-up-right'" class="mr-1" />
            {{ state.type === 'in' ? $t('finance.income') : $t('finance.expense') }}
          </UBadge>
        </div>

        <!-- Main Amount Display -->
        <div class="text-center py-4 border-y border-gray-100/50 dark:border-gray-800/50 relative z-10">
          <span class="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] block mb-1">
            {{ $t('finance.amount') }}
          </span>
          <div class="flex items-baseline justify-center gap-1.5">
            <span class="text-3xl font-black text-primary tracking-tight">
              {{ formatCurrency(state.amount) }}
            </span>
          </div>
        </div>

        <!-- Details Grid -->
        <div class="grid grid-cols-2 gap-y-4 relative z-10">
          <div class="flex flex-col">
            <span class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">
              {{ $t('common.category') }}
            </span>
            <div class="flex items-center gap-1.5">
              <UIcon name="i-lucide-tag" class="w-3 h-3 text-primary" />
              <span class="text-xs font-bold">
                {{ getOptionTitle('transaction_category', state.category) }}
              </span>
            </div>
          </div>
          <div class="flex flex-col border-l border-gray-100 dark:border-gray-800 pl-4">
            <span class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">
              {{ $t('finance.method') }}
            </span>
            <div class="flex items-center gap-1.5">
              <UIcon name="i-lucide-credit-card" class="w-3 h-3 text-primary" />
              <span class="text-xs font-bold">
                {{ getPaymentMethodLabel(state.method) }}
              </span>
            </div>
          </div>

          <div v-if="state.referenceCode" class="col-span-2 pt-2">
            <span class="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">
              {{ $t('finance.ref_code') }}
            </span>
            <div
              class="flex items-center gap-2 bg-white/50 dark:bg-gray-900/50 p-2 rounded-lg border border-gray-100 dark:border-gray-800">
              <UIcon :name="state.referenceModel === 'Order' ? 'i-lucide-shopping-bag' : 'i-lucide-package'"
                class="w-3.5 h-3.5 text-gray-400" />
              <div class="flex flex-col">
                <span class="text-[10px] font-bold font-mono">
                  {{ state.referenceCode }}
                </span>
                <span class="text-[8px] text-gray-500 uppercase">
                  {{ getRefModelLabel(state.referenceModel) }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Note Section -->
        <div v-if="state.note" class="bg-primary/5 p-3 rounded-xl border border-primary/10 relative z-10">
          <span class="text-[9px] font-black text-primary/60 uppercase tracking-widest block mb-1">
            {{ $t('common.note') }}
          </span>
          <p class="text-[11px] leading-relaxed italic text-gray-600 dark:text-gray-400">
            {{ state.note }}
          </p>
        </div>
      </div>
    </div>

    <!-- Optional editable fields even in quick mode? The user said "confirm only", but payment method might be changed -->
    <div v-if="!props.readOnly" class="space-y-4 pt-2">
      <UFormField :label="$t('finance.method')" name="method">
        <USelect v-model="state.method" :items="paymentMethodOptions" class="w-full" />
      </UFormField>
      <UFormField :label="$t('common.note')" name="note">
        <UInput v-model="state.note" class="w-full" size="sm" />
      </UFormField>
    </div>
  </div>

  <UForm v-else ref="formRef" :state="state" :schema="schema" @submit="handleSubmit" class="flex flex-col gap-4">
    <p
      class="text-[11px] sm:text-xs text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-900/10 p-3 rounded-lg border border-blue-100 dark:border-blue-900/30 font-medium">
      {{ $t('finance.transaction_note_helper', 'Select category and fill details. Sales/Purchases require reference.')
      }}
    </p>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <UFormField :label="$t('finance.type')" name="type">
        <USelect v-model="state.type" :items="transactionOptions" class="w-full" :disabled="isLinked" />
      </UFormField>

      <UFormField :label="$t('common.category')" name="category">
        <USelect v-model="state.category" :items="categoryOptions" class="w-full" :disabled="isLinked" />
      </UFormField>
    </div>

    <UFormField v-if="isReferenceRequired || state.referenceCode" :label="$t('finance.ref_code') || 'Reference Code'"
      name="referenceCode" :hint="`${state.referenceCode?.length || 0}/50`" :ui="{ hint: 'text-[9px]' }"
      :required="isReferenceRequired">
      <template #help>
        <div class="flex items-center gap-2">
          <span v-if="state.referenceId" class="text-[10px] text-primary">ID: {{ state.referenceId }}</span>
          <span v-if="lookupStatus.message"
            :class="['text-[10px]', lookupStatus.type === 'success' ? 'text-green-500' : 'text-red-500']">
            {{ lookupStatus.message }}
          </span>
        </div>
      </template>
      <UInput v-model="state.referenceCode" :placeholder="$t('finance.ref_code_placeholder') || 'Enter Order/PO code'"
        class="w-full" :maxlength="50" :loading="isSearching" />
    </UFormField>

    <UFormField v-if="isLinked" :label="$t('finance.ref_model')" name="referenceModel">
      <USelect v-model="state.referenceModel" :items="refModelOptions" class="w-full" disabled />
    </UFormField>

    <UFormField :label="$t('finance.amount')" name="amount" :hint="getCurrencyCode()" :ui="{ hint: 'text-[9px]' }">
      <UInputNumber v-model="state.amount" class="w-full" :min="1" :step="1" :decimal-digits="2" />
    </UFormField>

    <UFormField :label="$t('finance.method')" name="method">
      <USelect v-model="state.method" :items="paymentMethodOptions" class="w-full" />
    </UFormField>

    <!-- <div class="grid grid-cols-1 sm:grid-cols-3 gap-4"> -->
    <UFormField :label="$t('finance.partner_type')" name="partnerType">
      <USelect v-model="state.partnerType" :items="partnerTypeOptions" class="w-full" :disabled="isLinked" />
    </UFormField>

    <UFormField :label="$t('finance.partner_id')" name="partnerId" class="sm:col-span-2">
      <LazyFinancePartnerSelect v-model="state.partnerId" v-model:partner-name="state.partnerName"
        :partner-type="state.partnerType" v-model:partner-avatar="state.partnerAvatar"
        :placeholder="$t('finance.select_partner')" :disabled="isLinked" />
    </UFormField>
    <!-- </div> -->

    <UFormField :label="$t('common.note')" name="note" :hint="`${state.note?.length || 0}/500`"
      :ui="{ hint: 'text-[9px]' }">
      <UTextarea v-model="state.note" class="w-full" :maxlength="500" />
    </UFormField>
  </UForm>
</template>
