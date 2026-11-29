<script setup lang="ts">
import type { PaymentMethod } from '~~/shared/utils/constants'

const props = withDefaults(defineProps<{
  totalAmount: number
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
const { paymentMethodOptions } = useTransaction()
const { company, fetchCompany } = useCompany()

const paidAmount = ref(0)
const paymentMethod = ref<PaymentMethod>('cash')
const bankAccount = ref('')
const note = ref('')

// Initialize with props
onMounted(() => {
  fetchCompany()
  if (props.initialPayment) {
    paidAmount.value = props.initialPayment.amount || 0
    paymentMethod.value = props.initialPayment.method || 'cash'
    note.value = props.initialPayment.note || ''
    bankAccount.value = props.initialPayment.bankAccount || ''
  } else {
    paidAmount.value = 0 // For create order, default to 0 (all debt)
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
  if (paidAmount.value < 0) return t('error.amount_positive')
  if (paidAmount.value > props.totalAmount) return t('error.amount_exceeds_total')
  return ''
})

const handleConfirm = () => {
  if (amountError.value) return

  let type: 'debt' | 'now' | 'partial' = 'debt'

  if (paidAmount.value >= props.totalAmount) {
    type = 'now'
  } else if (paidAmount.value > 0) {
    type = 'partial'
  } else {
    type = 'debt'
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
      amount: paidAmount.value,
      method: paidAmount.value > 0 ? paymentMethod.value : undefined,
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
      {{ description || $t('orders.confirm_create_description') }}
    </p>

    <!-- Total Amount Display -->
    <div
      class="bg-primary-50 dark:bg-primary-900/10 p-4 rounded-xl flex justify-between items-center border border-primary-100 dark:border-primary-800/30">
      <span class="text-xs font-bold uppercase tracking-widest text-primary-700 dark:text-primary-300">{{
        $t('common.total') }}</span>
      <span class="text-xl font-black text-primary">{{ formatCurrency(totalAmount) }}</span>
    </div>

    <div class="space-y-5 pt-2">
      <div
        class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl space-y-4 animate-fade-in border border-gray-100 dark:border-gray-800">
        <UFormField :label="$t('finance.initial_payment') || 'Initial Payment'" :error="amountError"
          :hint="getCurrencySymbol()">
          <UInputNumber v-model="paidAmount" :max="totalAmount" :min="0" class="w-full" />
          <div v-if="paidAmount > 0 && paidAmount < totalAmount"
            class="mt-2 p-2 bg-orange-50 dark:bg-orange-900/10 rounded-lg text-[10px] text-orange-600 dark:text-orange-400 font-medium border border-orange-100 dark:border-orange-800/30">
            <UIcon name="i-lucide-info" class="w-3 h-3 mr-1 inline" />
            {{ $t('finance.partial_payment_notice', { remaining: formatCurrency(totalAmount - paidAmount) }) }}
          </div>
          <div v-else-if="paidAmount === 0"
            class="mt-2 p-2 bg-blue-50 dark:bg-blue-900/10 rounded-lg text-[10px] text-blue-600 dark:text-blue-400 font-medium border border-blue-100 dark:border-blue-800/30">
            <UIcon name="i-lucide-info" class="w-3 h-3 mr-1 inline" />
            {{ $t('finance.record_all_debt') || 'The entire amount will be recorded as debt.' }}
          </div>
        </UFormField>

        <Transition enter-active-class="transition duration-300 ease-out"
          enter-from-class="max-h-0 opacity-0 overflow-hidden"
          enter-to-class="max-h-[300px] opacity-100 overflow-hidden">
          <div v-if="paidAmount > 0" class="space-y-4 pt-2 border-t border-gray-200 dark:border-gray-700">
            <UFormField :label="$t('finance.method')">
              <USelect v-model="paymentMethod" :items="paymentMethodOptions" icon="i-lucide-credit-card"
                class="w-full" />
            </UFormField>

            <Transition enter-active-class="transition duration-300 ease-out"
              enter-from-class="max-h-0 opacity-0 overflow-hidden"
              enter-to-class="max-h-[200px] opacity-100 overflow-hidden">
              <UFormField v-if="paymentMethod === 'banking'" :label="$t('checkout.select_bank') || 'Bank Account'"
                required>
                <USelect v-if="bankOptions.length > 0" v-model="bankAccount" :items="bankOptions" value-key="value"
                  label-key="label" class="w-full" />
                <UInput v-else v-model="bankAccount" size="lg" :placeholder="$t('checkout.enter_bank_info')" />
              </UFormField>
            </Transition>
          </div>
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
