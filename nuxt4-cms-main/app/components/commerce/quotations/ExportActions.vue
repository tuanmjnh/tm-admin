<script setup lang="ts">
const props = withDefaults(defineProps<{
  quotation?: any
  selectedQuotations?: any[]
  mode?: 'single' | 'batch'
  showPrint?: boolean
  size?: 'xs' | 'sm' | 'md'
  variant?: 'soft' | 'ghost' | 'outline' | 'subtle'
  color?: 'primary' | 'neutral'
}>(), {
  mode: 'single',
  showPrint: true,
  size: 'sm',
  variant: 'ghost',
  color: 'neutral'
})

const { t } = useI18n()
const { exportSingleQuotation, exportBatchQuotations, printDocument } = useQuotationExport()
const { currentTemplate, isCustomerScope } = useDocumentTemplate()

const canCustomizeTemplate = computed(() => !isCustomerScope())

const showTemplateModal = ref(false)
const printing = ref(false)

const printableId = computed(() => {
  return `export-printable-quotation-${props.quotation?._id || 'view'}`
})

const waitForMenuClose = () => new Promise<void>((resolve) => {
  const startedAt = Date.now()
  const check = () => {
    if (document.body.style.pointerEvents !== 'none' || Date.now() - startedAt > 600) resolve()
    else requestAnimationFrame(check)
  }
  requestAnimationFrame(check)
})

const handlePrint = async () => {
  if (printing.value) return
  printing.value = true
  try {
    await waitForMenuClose()
    printDocument(printableId.value, props.quotation?.code)
  } finally {
    printing.value = false
  }
}

const handleExport = (format: 'excel' | 'csv' | 'json') => {
  if (props.mode === 'single') {
    if (props.quotation) {
      exportSingleQuotation(props.quotation, format)
    }
  } else {
    if (props.selectedQuotations?.length) {
      exportBatchQuotations(props.selectedQuotations, format)
    }
  }
}

const dropdownItems = computed(() => {
  if (props.mode === 'single') {
    const items: any[] = []

    if (props.showPrint) {
      items.push([
        {
          label: t('quotations.print_quote'),
          icon: 'i-lucide-printer',
          onSelect: () => handlePrint()
        },
        {
          label: t('quotations.print_pdf'),
          icon: 'i-lucide-file-text',
          onSelect: () => handlePrint()
        }
      ])
    }

    items.push([
      {
        label: t('quotations.export_excel'),
        icon: 'i-lucide-file-spreadsheet',
        onSelect: () => handleExport('excel')
      },
      {
        label: t('quotations.export_csv'),
        icon: 'i-lucide-file-code',
        onSelect: () => handleExport('csv')
      },
      {
        label: t('quotations.export_json'),
        icon: 'i-lucide-braces',
        onSelect: () => handleExport('json')
      }
    ])

    if (canCustomizeTemplate.value) {
      items.push([
        {
          label: t('quotations.customize_template'),
          icon: 'i-lucide-layout-template',
          onSelect: () => {
            showTemplateModal.value = true
          }
        }
      ])
    }

    return items
  }

  const batchItems: any[] = [
    [
      {
        label: t('quotations.export_excel'),
        icon: 'i-lucide-file-spreadsheet',
        onSelect: () => handleExport('excel')
      },
      {
        label: t('quotations.export_csv'),
        icon: 'i-lucide-file-code',
        onSelect: () => handleExport('csv')
      },
      {
        label: t('quotations.export_json'),
        icon: 'i-lucide-braces',
        onSelect: () => handleExport('json')
      }
    ]
  ]

  if (canCustomizeTemplate.value) {
    batchItems.push([
      {
        label: t('quotations.customize_template'),
        icon: 'i-lucide-layout-template',
        onSelect: () => {
          showTemplateModal.value = true
        }
      }
    ])
  }

  return batchItems
})
</script>

<template>
  <div class="inline-flex items-center">
    <UDropdownMenu :items="dropdownItems">
      <UButton :color="color" :variant="variant" :size="size" icon="i-lucide-download"
        :label="mode === 'single' ? t('quotations.export') : `${t('quotations.export')} (${selectedQuotations?.length || 0})`"
        trailing-icon="i-lucide-chevron-down" />
    </UDropdownMenu>

    <div v-if="mode === 'single' && quotation" class="hidden">
      <CommerceQuotationsPrintView :id="printableId" :quotation="quotation" :template-config="currentTemplate" />
    </div>

    <CommerceQuotationsTemplateModal v-model:open="showTemplateModal"
      :sample-quotation="quotation || selectedQuotations?.[0]" />
  </div>
</template>
