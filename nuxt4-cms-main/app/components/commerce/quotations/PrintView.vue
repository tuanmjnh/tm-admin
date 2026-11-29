<script setup lang="ts">
import { getImage, numberToVietnameseWords } from '~~/shared/utils/helper'

export interface QuotationTemplateConfig {
  primaryColor?: string
  showLogo?: boolean
  title?: string
  subtitle?: string
  companyName?: string
  companyAddress?: string
  companyPhone?: string
  companyEmail?: string
  companyTaxCode?: string
  companyWebsite?: string
  showSku?: boolean
  showThumbnail?: boolean
  showUom?: boolean
  showUnitPrice?: boolean
  showDiscount?: boolean
  showTotalInWords?: boolean
  showBankAccounts?: boolean
  terms?: string
  notes?: string
  showSignatures?: boolean
  senderTitle?: string
  receiverTitle?: string
  accountantTitle?: string
}

const props = defineProps<{
  quotation: any
  templateConfig?: QuotationTemplateConfig | null
  id?: string
}>()

const { t } = useI18n()
const { company, fetchCompany } = useCompany()
const { formatDate } = useDateTime()
const { formatCurrency } = useCurrency()
const { getLocalizedValue } = useContentLocale()

const containerId = computed(() => props.id || `printable-quotation-${props.quotation?._id || 'preview'}`)

const defaultCompanyAddress = computed(() => {
  const addr = company.value?.address?.find((a: any) => a.isDefault) || company.value?.address?.[0]
  return getLocalizedValue(addr?.address as any) || ''
})

const itemsList = computed(() => {
  return (props.quotation?.items || []) as any[]
})

const tpl = computed(() => {
  return {
    primaryColor: props.templateConfig?.primaryColor || '#0284c7',
    showLogo: props.templateConfig?.showLogo ?? true,
    title: props.templateConfig?.title || t('quotations.quote_title'),
    subtitle: props.templateConfig?.subtitle || '',
    companyName: props.templateConfig?.companyName || getLocalizedValue(company.value?.name as any) || 'V-CMS Enterprise',
    companyAddress: props.templateConfig?.companyAddress || defaultCompanyAddress.value || '',
    companyPhone: props.templateConfig?.companyPhone || company.value?.hotline || company.value?.phone || '',
    companyEmail: props.templateConfig?.companyEmail || company.value?.email || '',
    companyTaxCode: props.templateConfig?.companyTaxCode || company.value?.taxCode || '',
    companyWebsite: props.templateConfig?.companyWebsite || company.value?.website || '',
    showSku: props.templateConfig?.showSku ?? true,
    showThumbnail: props.templateConfig?.showThumbnail ?? false,
    showUom: props.templateConfig?.showUom ?? true,
    showUnitPrice: props.templateConfig?.showUnitPrice ?? true,
    showDiscount: props.templateConfig?.showDiscount ?? true,
    showTotalInWords: props.templateConfig?.showTotalInWords ?? true,
    showBankAccounts: props.templateConfig?.showBankAccounts ?? true,
    terms: props.templateConfig?.terms || t('quotations.terms_conditions_default'),
    notes: props.templateConfig?.notes || '',
    showSignatures: props.templateConfig?.showSignatures ?? true,
    senderTitle: props.templateConfig?.senderTitle || t('quotations.prepared_by'),
    receiverTitle: props.templateConfig?.receiverTitle || t('quotations.customer_signature'),
    accountantTitle: props.templateConfig?.accountantTitle || t('quotations.accountant_signature')
  }
})

const totalInWords = computed(() => {
  return numberToVietnameseWords(Number(props.quotation?.totalAmount) || 0)
})

onMounted(() => {
  if (!company.value) {
    fetchCompany()
  }
})
</script>

<template>
  <div :id="containerId"
    class="bg-white text-neutral-900 p-8 sm:p-12 w-full max-w-4xl mx-auto rounded-lg shadow-sm border border-neutral-200 print:border-none print:shadow-none print:p-0 print:max-w-none"
    style="font-family: inherit;">
    <div class="flex flex-col sm:flex-row justify-between items-start gap-4 pb-4 border-b border-neutral-200">
      <div class="flex flex-col gap-1 max-w-md">
        <div class="flex items-center gap-2.5">
          <div v-if="tpl.showLogo && company?.logo" class="shrink-0">
            <LazyMediaVisual :src="getImage(company.logo)" size="h-7 w-auto object-contain" />
          </div>
          <h2 class="text-sm sm:text-base font-bold tracking-tight uppercase text-neutral-800">
            {{ tpl.companyName }}
          </h2>
        </div>
        <div class="text-xs text-neutral-600 space-y-0.5 leading-relaxed mt-0.5">
          <p v-if="tpl.companyAddress">
            <span class="font-medium">{{ t('quotations.street') }}:</span> {{ tpl.companyAddress }}
          </p>
          <div class="flex flex-wrap gap-x-4">
            <p v-if="tpl.companyPhone">
              <span class="font-medium">{{ t('common.phone') }}:</span> {{ tpl.companyPhone }}
            </p>
            <p v-if="tpl.companyEmail">
              <span class="font-medium">{{ t('common.email') }}:</span> {{ tpl.companyEmail }}
            </p>
          </div>
          <div class="flex flex-wrap gap-x-4">
            <p v-if="tpl.companyTaxCode">
              <span class="font-medium">MST:</span> {{ tpl.companyTaxCode }}
            </p>
            <p v-if="tpl.companyWebsite">
              <span class="font-medium">Website:</span> {{ tpl.companyWebsite }}
            </p>
          </div>
        </div>
      </div>

      <div class="text-left sm:text-right flex flex-col items-start sm:items-end gap-1 text-xs shrink-0">
        <p class="font-mono font-bold text-neutral-800 text-sm">
          <span class="text-neutral-500 font-normal text-xs">{{ t('quotations.quote_number') }}:</span> #{{
            quotation?.code || '---' }}
        </p>
        <p v-if="quotation?.version" class="text-neutral-500">
          {{ t('quotations.version') }}: {{ quotation.version }}
        </p>
        <p class="text-neutral-500">
          {{ t('quotations.created_at') }}: <span class="font-medium text-neutral-700">{{
            formatDate(quotation?.createdAt) }}</span>
        </p>
        <p v-if="quotation?.validUntil" class="text-neutral-500">
          {{ t('quotations.valid_until') }}: <span class="font-medium text-neutral-700">{{
            formatDate(quotation.validUntil) }}</span>
        </p>
      </div>
    </div>

    <div class="py-4 text-center">
      <h1 class="text-lg sm:text-xl font-bold uppercase tracking-wider whitespace-nowrap"
        :style="{ color: tpl.primaryColor }">
        {{ tpl.title }}
      </h1>
      <p v-if="tpl.subtitle" class="text-xs text-neutral-500 italic mt-0.5">
        {{ tpl.subtitle }}
      </p>
    </div>

    <div
      class="grid grid-cols-1 sm:grid-cols-2 gap-6 my-6 p-4 bg-neutral-50 rounded-lg text-xs leading-relaxed border border-neutral-100">
      <div class="space-y-1">
        <h3 class="font-bold text-neutral-700 uppercase tracking-wider text-[11px] mb-1.5 flex items-center gap-1.5"
          :style="{ color: tpl.primaryColor }">
          <span class="w-1.5 h-3 rounded-full" :style="{ backgroundColor: tpl.primaryColor }"></span>
          {{ t('quotations.customer_info') }}
        </h3>
        <p class="font-bold text-sm text-neutral-900">
          {{ quotation?.shippingAddress?.fullName || quotation?.customer?.fullName || quotation?.customer?.name ||
            t('quotations.recipient') }}
        </p>
        <p v-if="quotation?.shippingAddress?.phone || quotation?.customer?.phone" class="text-neutral-600">
          <span class="font-medium">{{ t('quotations.phone') }}:</span> {{ quotation.shippingAddress?.phone ||
            quotation.customer?.phone }}
        </p>
        <p v-if="quotation?.customer?.email" class="text-neutral-600">
          <span class="font-medium">Email:</span> {{ quotation.customer.email }}
        </p>
      </div>

      <div class="space-y-1">
        <h3 class="font-bold text-neutral-700 uppercase tracking-wider text-[11px] mb-1.5 flex items-center gap-1.5"
          :style="{ color: tpl.primaryColor }">
          <span class="w-1.5 h-3 rounded-full" :style="{ backgroundColor: tpl.primaryColor }"></span>
          {{ t('quotations.shipping_address') }}
        </h3>
        <p class="text-neutral-700 leading-normal">
          <template v-if="quotation?.shippingAddress?.street">
            {{ quotation.shippingAddress.street }},
            {{ quotation.shippingAddress.ward ? quotation.shippingAddress.ward + ', ' : '' }}
            {{ quotation.shippingAddress.district ? quotation.shippingAddress.district + ', ' : '' }}
            {{ quotation.shippingAddress.city }}
          </template>
          <template v-else>
            ---
          </template>
        </p>
        <p v-if="quotation?.assignedStaff?.profile?.fullName" class="text-neutral-600 mt-2">
          <span class="font-medium">{{ t('quotations.assigned_staff') }}:</span> {{
            quotation.assignedStaff.profile.fullName }}
        </p>
      </div>
    </div>

    <div class="my-6 overflow-hidden rounded-md border border-neutral-200">
      <table class="w-full text-left text-xs border-collapse">
        <thead>
          <tr class="bg-neutral-100 text-neutral-800 font-bold border-b border-neutral-200">
            <th class="p-3 text-center w-10">#</th>
            <th v-if="tpl.showThumbnail" class="p-3 text-center w-12">{{ t('common.preview') }}</th>
            <th v-if="tpl.showSku" class="p-3 w-28">{{ t('quotations.sku') }}</th>
            <th class="p-3">{{ t('quotations.item') }}</th>
            <th v-if="tpl.showUom" class="p-3 text-center w-16">ĐVT</th>
            <th class="p-3 text-center w-16">{{ t('common.quantity') }}</th>
            <th v-if="tpl.showUnitPrice" class="p-3 text-right w-28">{{ t('quotations.quoted_price') }}</th>
            <th class="p-3 text-right w-32">{{ t('common.total') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-neutral-200 text-neutral-700">
          <tr v-for="(item, idx) in itemsList" :key="idx" class="break-inside-avoid">
            <td class="p-3 text-center font-mono text-neutral-500">{{ Number(idx) + 1 }}</td>
            <td v-if="tpl.showThumbnail" class="p-2 text-center">
              <LazyMediaVisual v-if="item.thumbnail" :src="getImage(item.thumbnail)"
                size="h-8 w-8 object-cover rounded mx-auto" />
            </td>
            <td v-if="tpl.showSku" class="p-3 font-mono text-neutral-600">{{ item.sku || '---' }}</td>
            <td class="p-3">
              <div class="font-bold text-neutral-900">{{ item.itemName }}</div>
              <div v-if="item.note" class="text-[11px] text-neutral-500 italic mt-0.5">{{ item.note }}</div>
            </td>
            <td v-if="tpl.showUom" class="p-3 text-center text-neutral-600">{{ item.uom || 'Cái' }}</td>
            <td class="p-3 text-center font-bold text-neutral-900">{{ item.quantity }}</td>
            <td v-if="tpl.showUnitPrice" class="p-3 text-right font-mono">{{ formatCurrency(item.quotedPrice) }}</td>
            <td class="p-3 text-right font-mono font-bold text-neutral-900">
              {{ formatCurrency((Number(item.quotedPrice) || 0) * (Number(item.quantity) || 1)) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex flex-col sm:flex-row justify-between items-start gap-6 my-6 break-inside-avoid">
      <div class="w-full sm:w-1/2 space-y-4">
        <div v-if="tpl.showBankAccounts && company?.bankAccounts?.length"
          class="p-3 bg-neutral-50 rounded border border-neutral-100 text-xs">
          <h4 class="font-bold text-neutral-700 uppercase tracking-wide text-[11px] mb-2"
            :style="{ color: tpl.primaryColor }">
            {{ t('quotations.bank_accounts') }}
          </h4>
          <div v-for="(bank, bIdx) in company.bankAccounts" :key="bIdx"
            class="space-y-0.5 text-neutral-600 mb-2 last:mb-0">
            <p><span class="font-medium">{{ t('quotations.bank_name') }}:</span> {{ bank.bankName }}</p>
            <p>
              <span class="font-medium">{{ t('quotations.bank_number') }}:</span> <span
                class="font-bold font-mono text-neutral-900">{{ bank.number }}</span>
            </p>
            <p><span class="font-medium">{{ t('quotations.bank_owner') }}:</span> {{ bank.owner }}</p>
          </div>
        </div>

        <div v-if="tpl.terms" class="text-xs text-neutral-600 leading-relaxed">
          <h4 class="font-bold text-neutral-700 uppercase tracking-wide text-[11px] mb-1"
            :style="{ color: tpl.primaryColor }">
            {{ t('quotations.terms_conditions') }}
          </h4>
          <p class="whitespace-pre-line text-[11px]">{{ tpl.terms }}</p>
        </div>

        <div v-if="quotation?.customerNote || quotation?.adminNote"
          class="text-xs text-neutral-600 bg-amber-50 p-2.5 rounded border border-amber-200">
          <p v-if="quotation?.adminNote">
            <span class="font-bold text-amber-900">{{ t('quotations.admin_note') }}:</span>
            {{ quotation.adminNote }}
          </p>
          <p v-if="quotation?.customerNote" class="mt-1">
            <span class="font-bold text-amber-900">{{
              t('quotations.customer_note') }}:</span> {{ quotation.customerNote }}
          </p>
        </div>
      </div>

      <div class="w-full sm:w-80 space-y-2 text-xs">
        <div class="flex justify-between py-1 text-neutral-600">
          <span>{{ t('quotations.subtotal') }}:</span>
          <span class="font-mono font-medium">{{ formatCurrency(quotation?.itemsPrice || 0) }}</span>
        </div>
        <div v-if="quotation?.discountAmount" class="flex justify-between py-1 text-emerald-600">
          <span>{{ t('quotations.discount') }}:</span>
          <span class="font-mono font-medium">-{{ formatCurrency(quotation.discountAmount) }}</span>
        </div>
        <div v-if="quotation?.shippingFee" class="flex justify-between py-1 text-neutral-600">
          <span>{{ t('quotations.shipping_fee') }}:</span>
          <span class="font-mono font-medium">+{{ formatCurrency(quotation.shippingFee) }}</span>
        </div>
        <div class="flex justify-between py-2 border-t-2 border-neutral-300 text-sm font-bold text-neutral-900">
          <span class="uppercase">{{ t('quotations.total_amount') }}:</span>
          <span class="font-mono text-base" :style="{ color: tpl.primaryColor }">{{
            formatCurrency(quotation?.totalAmount || 0) }}</span>
        </div>
        <div v-if="tpl.showTotalInWords" class="pt-1 text-[11px] text-neutral-500 italic text-right leading-tight">
          <span class="font-medium text-neutral-700">{{ t('quotations.total_in_words') }}:</span> {{ totalInWords }}
        </div>
      </div>
    </div>

    <div v-if="tpl.showSignatures"
      class="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-8 mt-8 border-t border-neutral-200 text-center break-inside-avoid">
      <div class="space-y-1">
        <h5 class="font-bold text-xs uppercase text-neutral-800">{{ tpl.senderTitle }}</h5>
        <p class="text-[11px] text-neutral-400">{{ t('quotations.sign_and_stamp') }}</p>
        <div class="h-20"></div>
        <p class="font-medium text-xs text-neutral-700">{{ quotation?.assignedStaff?.profile?.fullName || '' }}</p>
      </div>

      <div class="space-y-1 hidden sm:block">
        <h5 class="font-bold text-xs uppercase text-neutral-800">{{ tpl.accountantTitle }}</h5>
        <p class="text-[11px] text-neutral-400">{{ t('quotations.sign_and_stamp') }}</p>
        <div class="h-20"></div>
      </div>

      <div class="space-y-1">
        <h5 class="font-bold text-xs uppercase text-neutral-800">{{ tpl.receiverTitle }}</h5>
        <p class="text-[11px] text-neutral-400">{{ t('quotations.sign_and_stamp') }}</p>
        <div class="h-20"></div>
        <p class="font-medium text-xs text-neutral-700">
          {{ quotation?.shippingAddress?.fullName ||
            quotation?.customer?.fullName || '' }}
        </p>
      </div>
    </div>
  </div>
</template>
