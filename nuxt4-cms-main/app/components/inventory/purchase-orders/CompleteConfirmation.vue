<script setup lang="ts">
import type { PaymentMethod, PaymentType } from '~~/shared/utils/constants'

const props = withDefaults(defineProps<{
  totalAmount: number
  loading?: boolean
  hasUnfilledItems?: boolean
}>(), {
  totalAmount: 0,
  loading: false,
  hasUnfilledItems: false
})

const emit = defineEmits<{
  (e: 'confirm', payload: {
    payment: {
      type: PaymentType
      amount?: number
      method?: PaymentMethod
      bankingDetails?: any
    },
    forceComplete?: boolean
  }): void
}>()

const { t } = useI18n()
const { formatCurrency, getCurrencySymbol } = useCurrency()
const { paymentMethodOptions } = useTransaction()
const { company, fetchCompany } = useCompany()

const paymentType = ref<'debt' | 'now'>('debt')
const paidAmount = ref(0)
const paymentMethod = ref<PaymentMethod>('cash')
const bankAccount = ref('')
const forceComplete = ref(false)

// Initialize
onMounted(() => {
  fetchCompany()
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

// Watch totalAmount to set default paidAmount
watch(() => props.totalAmount, (val) => {
  paidAmount.value = val
}, { immediate: true })

// Watch paymentType to reset paidAmount
watch(paymentType, (val) => {
  if (val === 'now') {
    paidAmount.value = props.totalAmount
  }
})

const amountError = computed(() => {
  if (paymentType.value === 'now') {
    if (paidAmount.value <= 0) return t('error.amount_positive')
    if (paidAmount.value > props.totalAmount) return t('error.amount_exceeds_total')
  }
  return ''
})

const handleConfirm = () => {
  if (amountError.value) return

  let type: 'debt' | 'now' | 'partial' = 'debt'

  if (paymentType.value === 'now') {
    if (paidAmount.value < props.totalAmount) {
      type = 'partial'
    } else {
      type = 'now'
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
      amount: type !== 'debt' ? paidAmount.value : undefined,
      method: type !== 'debt' ? paymentMethod.value : undefined,
      bankingDetails
    },
    forceComplete: props.hasUnfilledItems ? forceComplete.value : false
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
      {{ $t('inventory.confirm_completion_description') }}
    </p>

    <!-- Force Complete Warning -->
    <div v-if="hasUnfilledItems"
      class="p-4 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-lg">
      <div class="flex items-start gap-3">
        <UIcon name="i-lucide-alert-triangle" class="w-5 h-5 text-orange-500 mt-0.5" />
        <div class="flex-1 space-y-2">
          <p class="text-sm font-medium text-orange-700 dark:text-orange-300">
            {{ $t('inventory.incomplete_items_notice') }}
          </p>
          <UCheckbox v-model="forceComplete" :label="$t('inventory.force_complete_order')" />
        </div>
      </div>
    </div>

    <!-- Total Amount Display -->
    <div class="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-lg flex justify-between items-center">
      <span class="text-sm font-medium">{{ $t('inventory.actual_total_amount') }}</span>
      <span class="text-xl font-bold text-primary">{{ formatCurrency(totalAmount) }}</span>
    </div>

    <div class="space-y-4">
      <UFormField :label="$t('finance.payment_type')">
        <URadioGroup v-model="paymentType" :items="[
          { value: 'debt', label: $t('finance.record_debt') },
          { value: 'now', label: $t('finance.pay_now') }
        ]" />
      </UFormField>

      <div v-if="paymentType === 'now'" class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg space-y-3 animate-fade-in">
        <UFormField :label="$t('finance.amount')" :error="amountError" :hint="getCurrencySymbol()">
          <UInputNumber v-model="paidAmount" :max="totalAmount" :min="0" class="w-full" />
          <div v-if="paidAmount < totalAmount && paidAmount > 0"
            class="mt-2 p-2 bg-orange-50 dark:bg-orange-900/10 rounded-lg text-[10px] text-orange-600 dark:text-orange-400 font-medium border border-orange-100 dark:border-orange-800/30">
            {{ $t('finance.partial_payment_notice', { remaining: formatCurrency(totalAmount - paidAmount) }) }}
          </div>
        </UFormField>

        <UFormField :label="$t('finance.method')">
          <USelect v-model="paymentMethod" :items="paymentMethodOptions" class="w-full" />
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
    </div>
  </div>
</template>
