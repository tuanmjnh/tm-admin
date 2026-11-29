<script setup lang="ts">
import printJS from 'print-js'

const props = defineProps<{
  id?: string
  order?: any
  showPrint?: boolean
}>()
const { t } = useI18n()
const { company, fetchCompany } = useCompany()
const { formatDate } = useDateTime()
const { formatCurrency } = useCurrency()
const { getOrderDetail } = useCustomerOrder()
const { getLocalizedValue } = useContentLocale()
const orderDetail = ref<any>(null)
const loading = ref(false)

const data = computed(() => props.order || orderDetail.value)

const getUser = (userOrId: string | Models.User | undefined | null) => {
  return (typeof userOrId === 'object') ? userOrId : undefined
}

const init = async () => {
  if (props.id && !props.order) {
    loading.value = true
    try {
      orderDetail.value = await getOrderDetail(props.id)
    } finally {
      loading.value = false
    }
  }
}

const invoiceId = computed(() => {
  const id = props.id || data.value?._id || 'new'
  return `printable-invoice-${id}`
})

const handlePrint = () => {
  const element = document.getElementById(invoiceId.value)
  if (!element) {
    console.warn(`Print element not found: ${invoiceId.value}`)
    return
  }

  // Gom tất cả nội dung thẻ <style> hiện có trên trang
  const internalStyles = Array.from(document.querySelectorAll('style'))
    .map(style => style.innerHTML)
    .join('\n')

  // Lấy danh sách các file CSS external
  const externalStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map(link => (link as HTMLLinkElement).href)

  printJS({
    printable: invoiceId.value,
    // documentTitle: t('orders.invoice'),
    type: 'html',
    css: externalStyles,
    style: internalStyles + `
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #${invoiceId.value} {
        padding: 0 !important;
        margin: 0 !important;
        width: 100% !important;
        background-color: white !important;
        color: black !important;
      }
      /* Ensure the text displays correctly when printed. */
      .text-gray-500, .text-gray-400 { color: #666 !important; }
      .text-primary-500 { color: #000 !important; font-weight: bold !important; }

      @page {
        margin: 0.5cm !important;
        size: auto;
      }
      .no-print {
        display: none !important;
      }
      /* Mobile optimization for thermal printers if needed */
      @media print {
        body { margin: 0; }
        .invoice-container { box-shadow: none !important; border: none !important; }
      }
    `,
    scanStyles: false // Already passed CSS manually through style and css props
  })
}
const companyAddress = computed(() => {
  const addr = company.value?.address?.find(a => a.isDefault) || company.value?.address?.[0]
  return getLocalizedValue(addr?.address)
})
onMounted(() => {
  init()
  fetchCompany()
})

watch(() => props.id, () => init())
</script>

<template>
  <div :id="invoiceId" class="invoice-container bg-gray-100/50 dark:bg-gray-900 p-4 sm:p-8 rounded-lg shadow-sm">
    <!-- Header: Company & Invoice Info -->
    <div
      class="flex flex-col sm:flex-row justify-between gap-6 mb-8 pb-8 border-b border-gray-100 dark:border-gray-800">
      <div class="company-info flex flex-col gap-2">
        <div class="flex items-center gap-2">
          <LazyMediaVisual :src="getImage(company?.logo)" size="h-8 w-auto" />
          <h2 class="text-xl font-black tracking-tight text-primary-500">
            {{ getLocalizedValue(company?.name) || 'V-CMS' }}
          </h2>
        </div>
        <p class="text-sm text-gray-500 max-w-xs leading-relaxed">
          {{ companyAddress }}
          <br />
          {{ t('common.phone') }}: {{ company?.phone }}
          <br />
          {{ t('common.email') }}: {{ company?.email }}
        </p>
      </div>

      <div class="invoice-meta text-right flex flex-col items-end gap-1">
        <h1 class="text-lg font-black text-gray-900 dark:text-white uppercase mb-2">
          {{ t('orders.invoice') }}
        </h1>
        <p class="text-xs font-bold font-mono text-gray-500">
          #{{ data?.code || data?._id?.slice(-8).toUpperCase() }}
        </p>
        <p class="text-[9px] text-gray-400 uppercase tracking-widest font-bold">
          <!-- {{ formatDate(data?.createdAt, 'PPP') }} -->
          {{ formatDate(data?.createdAt) }}
        </p>

        <div v-if="showPrint" class="mt-4 flex gap-2 no-print">
          <UButton icon="i-lucide-printer" color="primary" variant="subtle" size="sm" @click="handlePrint">
            {{ t('common.print') }}
          </UButton>
        </div>
      </div>
    </div>

    <!-- Billing & Shipping Info -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-8 mb-8 px-2">
      <div class="bill-to border-l-4 border-gray-100 dark:border-gray-800 pl-4">
        <h3 class="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">
          {{ t('orders.bill_to') }}
        </h3>
        <p class="font-bold text-gray-800 dark:text-gray-200">
          {{ data?.shippingAddress?.fullName || getUser(data?.userId)?.profile?.fullName || 'Customer' }}
        </p>
        <p class="text-sm text-gray-500 leading-relaxed mt-1">
          {{ getUser(data?.userId)?.email || '' }}
          <br />
          {{ data?.shippingAddress?.phone || getUser(data?.userId)?.profile?.phone || '' }}
        </p>
      </div>

      <div class="ship-to border-l-4 border-primary-500 pl-4">
        <h3 class="text-[10px] font-black text-primary-500/50 uppercase tracking-widest mb-3">
          {{ t('checkout.shipping_address') }}
        </h3>
        <p v-if="data?.channel === 'pos'" class="text-sm text-gray-500 font-bold italic">
          {{ t('checkout.at_counter') }}
        </p>
        <p v-else class="text-sm text-gray-500 leading-relaxed">
          {{ data?.shippingAddress?.street }}
          <br />
          {{ data?.shippingAddress?.ward ? data?.shippingAddress?.ward + ', ' : '' }}{{ data?.shippingAddress?.district
            ? data?.shippingAddress?.district + ', ' : '' }}
          <br />
          {{ data?.shippingAddress?.city }}, {{ data?.shippingAddress?.country }}
        </p>
      </div>
    </div>

    <!-- Items Table -->
    <div class="items-table mb-8 mt-4 overflow-hidden rounded-xl border border-gray-100 dark:border-gray-800 shadow-sm">
      <table class="w-full text-left">
        <thead class="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-800">
          <tr>
            <th class="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">
              {{ t('products.items') }}
            </th>
            <th class="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">
              {{ t('common.quantity') }}
            </th>
            <th class="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">
              {{ t('products.price') }}
            </th>
            <th class="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">
              {{ t('common.total') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-50 dark:divide-gray-800/50">
          <tr v-for="item in data?.items" :key="item.itemId" class="group">
            <td class="px-4 py-4">
              <div class="flex items-center gap-3">
                <!-- <NuxtImg v-if="item.thumbnail"
                  :src="typeof item.thumbnail === 'string' ? item.thumbnail : item.thumbnail?.url"
                  class="h-10 w-10 rounded-lg object-cover border border-gray-100 dark:border-gray-800 shrink-0" /> -->
                <div class="flex flex-row items-center min-w-0 gap-1">
                  <span class="font-bold text-gray-800 dark:text-gray-200 text-sm">
                    {{ item.itemName }}
                  </span>
                  <span v-if="item.sku" class="text-[6px] font-mono text-gray-400 tracking-wider mt-1">
                    SKU: {{ item.sku }}
                  </span>
                </div>
              </div>
            </td>
            <td class="px-4 py-4 text-center">
              <span class="text-xs font-mono font-bold text-gray-600 dark:text-gray-400">
                ×{{ item.quantity }}
              </span>
            </td>
            <td class="px-4 py-4 text-right">
              <span class="text-xs text-gray-500">
                {{ formatCurrency(item.price) }}
              </span>
            </td>
            <td class="px-4 py-4 text-right font-bold text-gray-900 dark:text-white text-sm">
              {{ formatCurrency(item.price * item.quantity) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Totals -->
    <div class="flex flex-col items-end gap-3 px-2">
      <div class="w-full sm:w-80 space-y-3">
        <div class="flex justify-between items-center text-xs">
          <span class="font-bold text-gray-400 uppercase tracking-widest">
            {{ t('checkout.subtotal') }}
          </span>
          <span class="font-bold text-gray-900 dark:text-white">
            {{ formatCurrency(data?.itemsPrice) }}
          </span>
        </div>
        <div class="flex justify-between items-center text-xs">
          <span class="font-bold text-gray-400 uppercase tracking-widest">
            {{ t('checkout.shipping') }}
          </span>
          <span class="font-bold text-gray-900 dark:text-white">
            {{ formatCurrency(data?.shippingFee || 0) }}
          </span>
        </div>
        <div v-if="data?.discountAmount" class="flex justify-between items-center text-xs text-error-500">
          <span class="font-bold uppercase tracking-widest">{{ t('checkout.discount') }}</span>
          <span class="font-bold">-{{ formatCurrency(data.discountAmount) }}</span>
        </div>
        <div class="pt-4 border-t-4 border-primary-500 shadow-[0_-8px_16px_-8px_rgba(var(--color-primary-500),0.2)]">
          <div class="flex justify-between items-center px-1">
            <span class="text-sm font-black text-gray-900 dark:text-white uppercase tracking-[0.2em]">{{
              t('common.total') }}</span>
            <span class="text-3xl font-black text-primary-500 tabular-nums">
              {{ formatCurrency(data?.totalAmount) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer Note -->
    <div class="mt-10 pt-10 border-t border-gray-100 dark:border-gray-800 text-center relative">
      <div
        class="absolute -top-px left-1/2 -translate-x-1/2 w-24 h-1 px-4 bg-linear-to-r from-transparent via-primary-500/20 to-transparent">
      </div>
      <!-- <p class="text-xs text-gray-400 font-bold uppercase tracking-widest mb-2 italic">
        {{ t('common.thank_you') }}
      </p> -->
      <p class="text-[10px] text-gray-400 max-w-xs mx-auto leading-relaxed">
        {{ t('orders.invoice_disclaimer') }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.invoice-container {
  /* Additional styles for UI */
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
</style>
