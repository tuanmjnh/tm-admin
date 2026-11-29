<script setup lang="ts">
import type { PaymentMethod } from '~~/shared/utils/constants'

const props = withDefaults(defineProps<{
  totalAmount: number
  paidAmount?: number
  description?: string
  loading?: boolean
  showNote?: boolean
  initialPayment?: {
    type?: PaymentType
    amount?: number
    method?: PaymentMethod
    note?: string
    bankAccount?: string
  }
}>(), {
  totalAmount: 0,
  paidAmount: 0,
  loading: false,
  showNote: false
})

const emit = defineEmits<{
  (e: 'confirm', payload: {
    payment: {
      type: 'debt' | 'now' | 'partial'
      amount?: number
      method?: string
      note?: string
      bankingDetails?: any
    }
  }): void
}>()

const { t } = useI18n()
const { formatCurrency, getCurrencySymbol } = useCurrency()
const { paymentMethodOptions, paymentTypeOptions } = useTransaction()
const { company, fetchCompany } = useCompany()

const paymentType = ref<'debt' | 'now'>('now')
const inputPaidAmount = ref(0)
const paymentMethod = ref<PaymentMethod>('cash')
const bankAccount = ref('')
const note = ref('')

// Calculate remaining
const remainingAmount = computed(() => Math.max(0, props.totalAmount - (props.paidAmount || 0)))

// Initialize with props
onMounted(() => {
  fetchCompany()
  if (props.initialPayment) {
    if (props.initialPayment.type === 'now' || props.initialPayment.type === 'partial') {
      paymentType.value = 'now'
    } else {
      paymentType.value = 'debt'
    }
    inputPaidAmount.value = props.initialPayment.amount || remainingAmount.value
    paymentMethod.value = props.initialPayment.method || 'cash'
    note.value = props.initialPayment.note || ''
    bankAccount.value = props.initialPayment.bankAccount || ''
  } else {
    inputPaidAmount.value = remainingAmount.value
  }
})

// Watch totalAmount to update inputPaidAmount if it was paid in full
watch(() => props.totalAmount, (val) => {
  if (paymentType.value === 'now' && inputPaidAmount.value === 0) {
    inputPaidAmount.value = val - (props.paidAmount || 0)
  }
}, { immediate: true })

// Auto-fill when switching to 'now'
watch(paymentType, (val) => {
  if (val === 'now' && inputPaidAmount.value === 0) {
    inputPaidAmount.value = remainingAmount.value
  }
})

const bankOptions = computed(() => {
  if (!company.value?.bankAccounts?.length) return []
  return company.value.bankAccounts
    .filter((bank: any) => bank.isActive !== false)
    .map((bank: any) => ({
      label: `${bank.bankName} - ${bank.number} (${bank.owner})`,
      value: `${bank.bankName} - ${bank.number} - ${bank.owner}`,
      isDefault: bank.isDefault,
      raw: bank
    }))
})

watch(bankOptions, (options) => {
  if (options.length > 0 && !bankAccount.value) {
    const defaultBank = options.find((b: any) => b.isDefault)
    if (defaultBank) {
      bankAccount.value = defaultBank.value
    } else {
      bankAccount.value = options[0].value
    }
  }
}, { immediate: true })

const amountError = computed(() => {
  if (paymentType.value === 'now') {
    if (inputPaidAmount.value < 0) return t('error.amount_positive')
    if (inputPaidAmount.value > remainingAmount.value) return t('error.amount_exceeds_total')
  }
  return ''
})

const handleConfirm = () => {
  if (amountError.value) return

  let type: 'debt' | 'now' | 'partial' = 'debt'

  if (paymentType.value === 'now') {
    if (inputPaidAmount.value < remainingAmount.value && inputPaidAmount.value > 0) {
      type = 'partial'
    } else if (inputPaidAmount.value >= remainingAmount.value) {
      type = 'now'
    } else {
      type = 'debt'
    }
  }

  let bankingDetails = undefined
  if (paymentMethod.value === 'banking' && bankAccount.value) {
    const selectedBank = bankOptions.value.find((b: any) => b.value === bankAccount.value)?.raw
    if (selectedBank) {
      bankingDetails = {
        bankName: selectedBank.bankName,
        number: selectedBank.number,
        owner: selectedBank.owner,
        qrCode: selectedBank.qrCode
      }
    } else if (typeof bankAccount.value === 'string') {
      bankingDetails = { bankName: bankAccount.value }
    }
  }

  const payload = {
    payment: {
      type,
      amount: type !== 'debt' ? inputPaidAmount.value : 0,
      method: type !== 'debt' ? paymentMethod.value : undefined,
      note: note.value || undefined,
      bankingDetails
    }
  }

  emit('confirm', payload)
}

defineExpose({
  handleConfirm,
  isValid: computed(() => !amountError.value)
})
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm text-gray-500">
      {{ description || $t('orders.confirm_completion_description') }}
    </p>

    <!-- Total Amount Display -->
    <!-- Payment Info Sticky Card -->
    <div class="space-y-2">
      <div
        class="bg-primary-50 dark:bg-primary-900/10 p-4 rounded-xl flex justify-between items-center border border-primary-100 dark:border-primary-800/30">
        <span class="text-xs font-bold uppercase tracking-widest text-primary-700 dark:text-primary-300">
          {{ $t('common.total') }}
        </span>
        <span class="text-lg font-black text-primary">{{ formatCurrency(totalAmount) }}</span>
      </div>

      <div v-if="props.paidAmount > 0"
        class="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-xl flex justify-between items-center border border-gray-100 dark:border-gray-800/30">
        <span class="text-[10px] font-bold uppercase tracking-widest text-gray-500">
          {{ $t('finance.paid') }}
        </span>
        <span class="text-sm font-bold text-gray-700 dark:text-gray-300">{{ formatCurrency(props.paidAmount) }}</span>
      </div>

      <div
        class="bg-sky-50 dark:bg-sky-900/10 p-4 rounded-xl flex justify-between items-center border border-sky-100 dark:border-sky-800/30 shadow-sm">
        <span class="text-xs font-bold uppercase tracking-widest text-sky-700 dark:text-sky-300">
          {{ $t('finance.remaining_amount') || 'Remaining Balance' }}
        </span>
        <span class="text-xl font-black text-sky-600">{{ formatCurrency(remainingAmount) }}</span>
      </div>
    </div>

    <div class="space-y-5 pt-2">
      <UFormField :label="$t('finance.payment_type')">
        <URadioGroup v-model="paymentType" :items="[
          { value: 'now', label: $t('finance.pay_now') || 'Pay Now' },
          { value: 'debt', label: $t('finance.record_debt') || 'Record Debt' }
        ]" orientation="horizontal" :ui="{ fieldset: 'justify-between flex-wrap gap-2' }" />
      </UFormField>

      <div v-if="paymentType === 'now'"
        class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl space-y-4 animate-fade-in border border-gray-100 dark:border-gray-800">
        <UFormField :label="$t('finance.amount')" :error="amountError" :hint="getCurrencySymbol()">
          <UInputNumber v-model="inputPaidAmount" :max="remainingAmount" :min="0" class="w-full" />
          <div v-if="inputPaidAmount < remainingAmount && inputPaidAmount > 0"
            class="mt-2 p-2 bg-orange-50 dark:bg-orange-900/10 rounded-lg text-[10px] text-orange-600 dark:text-orange-400 font-medium border border-orange-100 dark:border-orange-800/30">
            <UIcon name="i-lucide-info" class="w-3 h-3 mr-1 inline" />
            {{ $t('finance.partial_payment_notice', { remaining: formatCurrency(remainingAmount - inputPaidAmount) }) }}
          </div>
        </UFormField>

        <UFormField :label="$t('finance.method')">
          <USelect v-model="paymentMethod" :items="paymentMethodOptions" icon="i-lucide-credit-card" class="w-full" />
        </UFormField>

        <Transition enter-active-class="transition duration-300 ease-out"
          enter-from-class="max-h-0 opacity-0 overflow-hidden"
          enter-to-class="max-h-[200px] opacity-100 overflow-hidden">
          <UFormField v-if="paymentMethod === 'banking'" :label="$t('checkout.select_bank') || 'Bank Account'" required>
            <USelect v-if="bankOptions.length > 0" v-model="bankAccount" :items="bankOptions" value-key="value"
              label-key="label" class="w-full" />
            <UInput v-else v-model="bankAccount" size="lg" :placeholder="$t('checkout.enter_bank_info')" />
          </UFormField>
        </Transition>
      </div>

      <UFormField v-if="showNote" :label="$t('common.note')" :hint="`${note?.length || 0}/500`"
        :ui="{ hint: 'text-[9px]' }">
        <UTextarea v-model="note" :placeholder="$t('orders.note_placeholder')" :maxlength="500"
          class="w-full bg-amber-50/10 dark:bg-amber-900/5 focus:ring-amber-500" :rows="3" v-format-text:first />
      </UFormField>
    </div>
  </div>
</template>
