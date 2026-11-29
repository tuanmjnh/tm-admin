<script setup lang="ts">
const props = defineProps<{
  open: boolean
  sampleQuotation?: any
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'select': [template: any]
}>()

const { t } = useI18n()
const { company, fetchCompany } = useCompany()
const { getLocalizedValue } = useContentLocale()
const { templates, currentTemplate, fetchTemplates, saveTemplate, loading } = useDocumentTemplate()
const { printDocument } = useQuotationExport()

const isOpen = computed({
  get: () => props.open,
  set: (val) => emit('update:open', val)
})

const activeTab = ref<'header' | 'table' | 'footer' | 'style'>('header')
const saving = ref(false)

const fallbackQuotation = computed(() => {
  if (props.sampleQuotation) return props.sampleQuotation
  return {
    code: 'BG-2026-0001',
    version: 1,
    createdAt: Date.now(),
    validUntil: Date.now() + 15 * 86400000,
    shippingAddress: {
      fullName: 'Công ty Cổ phần Công nghệ ABC',
      phone: '0901 234 567',
      street: '123 Đường Nguyễn Huệ',
      ward: 'Bến Nghé',
      district: 'Quận 1',
      city: 'TP. Hồ Chí Minh'
    },
    items: [
      {
        sku: 'LAP-PRO-16',
        itemName: 'Máy tính xách tay Pro 16 inch M3 Max',
        uom: 'Chiếc',
        quantity: 2,
        quotedPrice: 65000000,
        note: 'Bảo hành 24 tháng chính hãng'
      },
      {
        sku: 'MON-4K-27',
        itemName: 'Màn hình đồ họa UltraSharp 27 inch 4K IPS',
        uom: 'Cái',
        quantity: 3,
        quotedPrice: 14500000,
        note: 'Kèm cáp Thunderbolt 4'
      },
      {
        sku: 'KB-MECH-W',
        itemName: 'Bàn phím cơ công thái học không dây',
        uom: 'Chiếc',
        quantity: 5,
        quotedPrice: 3200000,
        note: 'Switch Red silent'
      }
    ],
    itemsPrice: 189500000,
    discountAmount: 4500000,
    shippingFee: 0,
    totalAmount: 185000000
  }
})

const form = reactive({
  _id: '',
  name: 'Mẫu báo giá tiêu chuẩn',
  code: 'standard_quotation',
  type: 'quotation' as const,
  isDefault: true,
  primaryColor: '#0284c7',
  showLogo: true,
  title: 'BẢNG BÁO GIÁ',
  subtitle: 'Kính gửi Quý Khách hàng',
  companyName: '',
  companyAddress: '',
  companyPhone: '',
  companyEmail: '',
  companyTaxCode: '',
  companyWebsite: '',
  showSku: true,
  showThumbnail: false,
  showUom: true,
  showUnitPrice: true,
  showDiscount: true,
  showTotalInWords: true,
  showBankAccounts: true,
  terms: '',
  notes: '',
  showSignatures: true,
  senderTitle: 'Người lập báo giá',
  receiverTitle: 'Khách hàng xác nhận',
  accountantTitle: 'Kế toán trưởng'
})

const syncFromTemplate = (tpl: any) => {
  if (!tpl) return
  form._id = tpl._id || ''
  form.name = tpl.name || 'Mẫu báo giá'
  form.code = tpl.code || `template_${Date.now()}`
  form.primaryColor = tpl.primaryColor || '#0284c7'
  form.showLogo = tpl.showLogo ?? true
  form.title = tpl.title || 'BẢNG BÁO GIÁ'
  form.subtitle = tpl.subtitle || ''
  form.companyName = tpl.companyName || ''
  form.companyAddress = tpl.companyAddress || ''
  form.companyPhone = tpl.companyPhone || ''
  form.companyEmail = tpl.companyEmail || ''
  form.companyTaxCode = tpl.companyTaxCode || ''
  form.companyWebsite = tpl.companyWebsite || ''
  form.showSku = tpl.showSku ?? true
  form.showThumbnail = tpl.showThumbnail ?? false
  form.showUom = tpl.showUom ?? true
  form.showUnitPrice = tpl.showUnitPrice ?? true
  form.showDiscount = tpl.showDiscount ?? true
  form.showTotalInWords = tpl.showTotalInWords ?? true
  form.showBankAccounts = tpl.showBankAccounts ?? true
  form.terms = tpl.terms || t('quotations.terms_conditions_default')
  form.notes = tpl.notes || ''
  form.showSignatures = tpl.showSignatures ?? true
  form.senderTitle = tpl.senderTitle || t('quotations.prepared_by')
  form.receiverTitle = tpl.receiverTitle || t('quotations.customer_signature')
  form.accountantTitle = tpl.accountantTitle || t('quotations.accountant_signature')
}

const selectTemplate = (item: any) => {
  currentTemplate.value = item
  syncFromTemplate(item)
}

const onSave = async () => {
  if (saving.value) return
  saving.value = true
  try {
    const saved = await saveTemplate(form)
    if (saved) {
      form._id = saved._id
      emit('select', saved)
    }
  } finally {
    saving.value = false
  }
}

const handlePrintPreview = () => {
  printDocument('preview-template-container', form.title)
}

onMounted(async () => {
  await fetchCompany()
  const list = await fetchTemplates('quotation')
  if (list && list.length > 0) {
    const def = list.find((t: any) => t.isDefault) || list[0]
    syncFromTemplate(def)
  } else {
    form.companyName = getLocalizedValue(company.value?.name) || ''
    form.companyAddress = getLocalizedValue(company.value?.address?.[0]?.address) || ''
    form.companyPhone = company.value?.hotline || company.value?.phone || ''
    form.companyEmail = company.value?.email || ''
    form.companyTaxCode = company.value?.taxCode || ''
    form.companyWebsite = company.value?.website || ''
    form.terms = t('quotations.terms_conditions_default')
  }
})
</script>

<template>
  <UModal v-model:open="isOpen" :ui="{ content: 'max-w-6xl w-full' }">
    <template #content>
      <div class="flex items-center justify-between p-4 border-b border-neutral-200 dark:border-neutral-800">
        <div class="flex items-center gap-3">
          <div class="p-2 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400">
            <UIcon name="i-lucide-layout-template" class="w-5 h-5" />
          </div>
          <div>
            <h3 class="font-bold text-base text-neutral-900 dark:text-white">
              {{ t('quotations.customize_template') }}
            </h3>
            <p class="text-xs text-neutral-500">
              {{ t('quotations.template_management') }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UButton color="neutral" variant="ghost" icon="i-lucide-printer" :label="t('quotations.print_quote')"
            size="sm" @click="handlePrintPreview" />
          <UButton color="primary" variant="soft" icon="i-lucide-save" :label="t('common.save')" size="sm"
            :loading="saving" @click="onSave" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-x" size="sm" @click="isOpen = false" />
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 h-[calc(88vh-80px)] overflow-hidden">
        <div
          class="lg:col-span-5 p-5 border-r border-neutral-200 dark:border-neutral-800 overflow-y-auto space-y-5 bg-neutral-50/50 dark:bg-neutral-900/50">
          <div v-if="templates.length > 1" class="space-y-1">
            <label class="text-xs font-semibold text-neutral-600 dark:text-neutral-400">{{ t('quotations.templates')
            }}</label>
            <div class="flex flex-wrap gap-2">
              <UButton v-for="tpl in templates" :key="tpl._id" size="xs"
                :color="form._id === tpl._id ? 'primary' : 'neutral'" :variant="form._id === tpl._id ? 'soft' : 'ghost'"
                :label="tpl.name" @click="selectTemplate(tpl)" />
            </div>
          </div>

          <div class="flex border-b border-neutral-200 dark:border-neutral-800 gap-1 pb-2">
            <UButton size="xs" :variant="activeTab === 'header' ? 'soft' : 'ghost'"
              :color="activeTab === 'header' ? 'primary' : 'neutral'" icon="i-lucide-heading" label="Header"
              @click="activeTab = 'header'" />
            <UButton size="xs" :variant="activeTab === 'table' ? 'soft' : 'ghost'"
              :color="activeTab === 'table' ? 'primary' : 'neutral'" icon="i-lucide-table" label="Bảng giá"
              @click="activeTab = 'table'" />
            <UButton size="xs" :variant="activeTab === 'footer' ? 'soft' : 'ghost'"
              :color="activeTab === 'footer' ? 'primary' : 'neutral'" icon="i-lucide-file-text" label="Footer"
              @click="activeTab = 'footer'" />
            <UButton size="xs" :variant="activeTab === 'style' ? 'soft' : 'ghost'"
              :color="activeTab === 'style' ? 'primary' : 'neutral'" icon="i-lucide-palette" label="Màu sắc"
              @click="activeTab = 'style'" />
          </div>

          <div v-show="activeTab === 'header'" class="space-y-4">
            <UFormField label="Tên mẫu cấu hình">
              <UInput v-model="form.name" class="w-full" size="sm" />
            </UFormField>

            <UFormField label="Tiêu đề văn bản">
              <UInput v-model="form.title" class="w-full" size="sm" />
            </UFormField>

            <UFormField label="Lời chào / Phụ đề">
              <UInput v-model="form.subtitle" class="w-full" size="sm" />
            </UFormField>

            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs font-medium text-neutral-700 dark:text-neutral-300">Hiển thị Logo công ty</span>
              <USwitch v-model="form.showLogo" size="sm" />
            </div>

            <div class="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <h4 class="text-xs font-bold text-neutral-800 dark:text-neutral-200 uppercase tracking-wide">
                {{ t('quotations.company_info') }}
              </h4>

              <UFormField label="Tên công ty (Ghi đè)">
                <UInput v-model="form.companyName" class="w-full" size="sm"
                  :placeholder="getLocalizedValue(company?.name)" />
              </UFormField>

              <UFormField label="Địa chỉ">
                <UInput v-model="form.companyAddress" class="w-full" size="sm" />
              </UFormField>

              <div class="grid grid-cols-2 gap-2">
                <UFormField label="Điện thoại / Hotline">
                  <UInput v-model="form.companyPhone" class="w-full" size="sm" />
                </UFormField>
                <UFormField label="Mã số thuế">
                  <UInput v-model="form.companyTaxCode" class="w-full" size="sm" />
                </UFormField>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <UFormField label="Email">
                  <UInput v-model="form.companyEmail" class="w-full" size="sm" />
                </UFormField>
                <UFormField label="Website">
                  <UInput v-model="form.companyWebsite" class="w-full" size="sm" />
                </UFormField>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'table'" class="space-y-3">
            <h4 class="text-xs font-bold text-neutral-800 dark:text-neutral-200 uppercase tracking-wide">
              Các cột hiển thị trong bảng
            </h4>

            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs text-neutral-700 dark:text-neutral-300">Cột Mã sản phẩm (SKU)</span>
              <USwitch v-model="form.showSku" size="sm" />
            </div>

            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs text-neutral-700 dark:text-neutral-300">Cột Hình ảnh Thumbnail</span>
              <USwitch v-model="form.showThumbnail" size="sm" />
            </div>

            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs text-neutral-700 dark:text-neutral-300">Cột Đơn vị tính (ĐVT)</span>
              <USwitch v-model="form.showUom" size="sm" />
            </div>

            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs text-neutral-700 dark:text-neutral-300">Cột Đơn giá niêm yết</span>
              <USwitch v-model="form.showUnitPrice" size="sm" />
            </div>
          </div>

          <div v-show="activeTab === 'footer'" class="space-y-4">
            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs text-neutral-700 dark:text-neutral-300">Đọc số tiền bằng chữ</span>
              <USwitch v-model="form.showTotalInWords" size="sm" />
            </div>

            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs text-neutral-700 dark:text-neutral-300">Thông tin tài khoản ngân hàng</span>
              <USwitch v-model="form.showBankAccounts" size="sm" />
            </div>

            <UFormField label="Điều khoản báo giá / Ghi chú">
              <UTextarea v-model="form.terms" :rows="4" class="w-full text-xs" />
            </UFormField>

            <div class="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800">
              <span class="text-xs text-neutral-700 dark:text-neutral-300">Khối chữ ký xác nhận</span>
              <USwitch v-model="form.showSignatures" size="sm" />
            </div>

            <div v-if="form.showSignatures" class="space-y-2">
              <UFormField label="Chức danh người lập">
                <UInput v-model="form.senderTitle" class="w-full" size="sm" />
              </UFormField>
              <UFormField label="Chức danh khách hàng">
                <UInput v-model="form.receiverTitle" class="w-full" size="sm" />
              </UFormField>
              <UFormField label="Chức danh kế toán">
                <UInput v-model="form.accountantTitle" class="w-full" size="sm" />
              </UFormField>
            </div>
          </div>

          <div v-show="activeTab === 'style'" class="space-y-4">
            <UFormField label="Màu sắc chủ đạo thương hiệu">
              <div class="flex items-center gap-3">
                <input v-model="form.primaryColor" type="color"
                  class="h-8 w-12 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer bg-transparent" />
                <UInput v-model="form.primaryColor" class="w-32" size="sm" />
              </div>
            </UFormField>
          </div>
        </div>

        <div class="lg:col-span-7 p-6 overflow-y-auto bg-neutral-200/60 dark:bg-neutral-950 flex justify-center">
          <div class="w-full shadow-lg rounded-lg overflow-hidden bg-white scale-[0.92] origin-top">
            <CommerceQuotationsPrintView id="preview-template-container" :quotation="fallbackQuotation"
              :template-config="form" />
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
