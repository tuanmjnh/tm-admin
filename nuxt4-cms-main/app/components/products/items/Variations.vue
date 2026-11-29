<script setup lang="ts">
import { useSortable } from '@vueuse/integrations/useSortable'
const props = withDefaults(defineProps<{
  variants: any[]
  options: Models.ItemOption[]
  basePrice?: number
  salePrice?: number
  uom?: string
  mainAvatar?: any
  mainGallery?: any[]
  isEdit?: boolean
  itemId?: string
  mainSku?: string
  mainBarcode?: string
}>(), {
  basePrice: 0,
  salePrice: 0,
  options: () => [],
  variants: () => [],
  uom: '',
  mainGallery: () => []
})

const emit = defineEmits(['update:variants', 'update:options', 'done'])
const toast = useToast()
const { formatCurrency, getCurrencySymbol } = useCurrency()
const { validateField, generateSku } = useAdminItem()
// Global Options for Suggestions
const { searchOptions, options: globalOptions, loading } = useAdminOption()
const { systemConfig } = useSystemConfig()

onMounted(async () => {
  if (globalOptions.value.length === 0) await searchOptions('', 10)
})

const getFilteredOptions = (currentIndex: number) => {
  // Collect codes of options already selected in OTHER rows
  const otherSelectedCodes = localOptions.value
    .filter((_, i) => i !== currentIndex)
    .map(o => o.code)
    .filter(Boolean)

  return globalOptions.value
    .filter(o => !otherSelectedCodes.includes(o.code))
    .map(o => ({
      label: o.title,
      code: o.code,
      values: o.values || []
    }))
}

const { t } = useI18n()

// Stepper State
const currentStep = ref(0) // UStepper is 0-indexed usually? Or 1? Let's check Nuxt UI docs or assume 0 for array based components usually. But the request example didn't specify. The previous manual code was 1-based (1, 2).
// User snippet: `<UStepper :items="items" />`
// Let's assume `v-model` binds to index (0-based) or value.
// If I change `currentStep` to be controlled by UStepper, I should align my `v-show` logic (currently `currentStep === 1`).

// IF UStepper is 0-indexed:
// Step 1 -> index 0
// Step 2 -> index 1

// Let's change `currentStep` to 0.
// And update `v-show` to `currentStep === 0` and `currentStep === 1`.

const stepperItems = computed(() => [
  {
    title: t('products.configure_options_title'),
    description: t('products.configure_options_desc'),
    icon: 'i-lucide-list'
  },
  {
    title: t('products.manage_variants'),
    description: t('products.manage_variants_desc'),
    icon: 'i-lucide-layers'
  }
])

// Internal State (cloned from props to avoid immediate updates)
const internalOptions = ref<Models.ItemOption[]>(JSON.parse(JSON.stringify(props.options)))
const internalVariants = ref<any[]>(JSON.parse(JSON.stringify(props.variants)))

// We still refer to them as localOptions in some places for convenience, or just use the refs directly.
// Let's rename them locally to avoid confusion.
const localOptions = internalOptions

// Navigation
const handleNext = () => {
  if (currentStep.value === 0) {
    // Generate or sync when leaving step 1
    // if (internalVariants.value.length === 0) {
    //   generateVariations()
    // } else {
    //   syncVariations()
    // }
  }
  currentStep.value++
}

// Drag & Drop (Step 1)
const optionsListEl = ref<HTMLElement | null>(null)
useSortable(optionsListEl, localOptions, {
  handle: '.option-drag-handle',
  animation: 300,
  delay: 0,
  touchStartThreshold: 5,
  onEnd: (evt) => {
    if (evt.oldIndex !== undefined && evt.newIndex !== undefined && evt.oldIndex !== evt.newIndex) {
      const newOpts = [...localOptions.value]
      const [removed] = newOpts.splice(evt.oldIndex, 1)
      if (removed) {
        newOpts.splice(evt.newIndex, 0, removed)
        localOptions.value = newOpts
      }
    }
  }
})

const addOption = () => {
  const newOpt: Models.ItemOption = {
    title: '',
    code: '',
    ui_type: 'text',
    values: []
  }
  localOptions.value = [...localOptions.value, newOpt]
}

// Option Values Helper
const getOptionValues = (opt: Models.ItemOption) => {
  if (!opt.title) return []
  const titleLower = opt.title.toLowerCase()
  const cachedOpt = globalOptions.value.find(o => o.title.toLowerCase() === titleLower || (o.code && o.code === opt.code))
  if (cachedOpt && cachedOpt.values) return cachedOpt.values
  return []
}

const getOptionValuesSuggestions = async (opt: Models.ItemOption, query: string = '') => {
  // Try to find in global options store first (cached from searchOptions)
  if (opt.title) {
    const titleLower = opt.title.toLowerCase()

    // Find the matching global option definition
    const cachedOpt = globalOptions.value.find(o => o.title.toLowerCase() === titleLower || (o.code && o.code === opt.code))

    let values: any[] = []

    if (cachedOpt) values = cachedOpt.values || []
    else {
      // Fallback: search if not in cache
      const suggestions = await searchOptions(opt.title)
      const match = suggestions.find(s => s.label.toLowerCase() === titleLower || (s.code && s.code === opt.code))
      if (match) values = match.values || []
    }

    // Extract just the labels which are the strings we want to suggest
    const labels = values.map((v: any) => v.label)

    if (!query) return labels
    return labels.filter((label: string) => label.toLowerCase().includes(query.toLowerCase()))
  }
  return []
}

const onAddValue = (index: number, val: any) => {
  if (!val) return

  const newOpts = [...localOptions.value]
  const opt = newOpts[index]
  if (!opt) return

  const currentLabels = opt.values.map(v => v.label.toLowerCase())

  if (typeof val === 'string') {
    onCreateValue(index, val)
    return
  }

  if (!currentLabels.includes(val.label.toLowerCase())) {
    opt.values.push(JSON.parse(JSON.stringify(val)))
    localOptions.value = newOpts
  }

  nextTick(() => {
    addStates[index] = null
    searchStates[`${index}_value`] = ''
  })
}

const onCreateValue = (index: number, label: string) => {
  const trimmed = label?.trim()
  if (!trimmed) return

  const newOpts = [...localOptions.value]
  const opt = newOpts[index]
  if (!opt) return

  const currentLabels = opt.values.map(v => v.label.toLowerCase())
  if (!currentLabels.includes(trimmed.toLowerCase())) {
    opt.values.push({
      label: trimmed,
      value: toSlug(trimmed),
      meta: ''
    })
    localOptions.value = newOpts
  }

  nextTick(() => {
    addStates[index] = null
    searchStates[`${index}_value`] = ''
  })
}

const removeOptionValue = (optIndex: number, valIndex: number) => {
  const newOpts = [...localOptions.value]
  const opt = newOpts[optIndex]
  if (opt && opt.values[valIndex]) {
    opt.values.splice(valIndex, 1)
    localOptions.value = newOpts
  }
}

const sortableInstances = new Map<any, any>()
const initValuesSortable = (el: any, index: number) => {
  if (!el || !(el instanceof HTMLElement)) return
  const opt = localOptions.value[index]
  if (!opt || sortableInstances.has(opt)) return

  useSortable(el, opt.values, {
    handle: '.value-tag-handle',
    animation: 300,
    delay: 0,
    touchStartThreshold: 5,
    onEnd: (evt) => {
      if (evt.oldIndex !== undefined && evt.newIndex !== undefined && evt.oldIndex !== evt.newIndex) {
        // Trigger explicit update to localOptions to ensure reactivity for combine()
        localOptions.value = [...localOptions.value]
      }
    }
  })
  sortableInstances.set(opt, true)
}

const updateOptionField = (index: number, field: keyof Models.ItemOption, val: any) => {
  const newOpts = [...localOptions.value]
  const current = newOpts[index]
  if (!current) return

  const updated = { ...current, [field]: val || '' } as Models.ItemOption
  newOpts[index] = updated

  // Auto code
  if (field === 'title' && val && !newOpts[index].code)
    newOpts[index].code = toSlug(val)

  localOptions.value = newOpts
}

// Global Suggestion Handler
const onOptionSelect = (index: number, suggestion: any) => {
  const newOpts = [...localOptions.value]
  if (!newOpts[index]) return

  newOpts[index] = {
    ...newOpts[index],
    title: suggestion.label,
    code: suggestion.code,
    values: [] // Start empty, user will add values with suggestions
  }
  localOptions.value = newOpts
}

// Cartesian Item Options Helper
const combine = (opts: Models.ItemOption[]): any[] => {
  if (opts.length === 0) return [{ attributes: [] }]
  const first = opts[0]
  if (!first) return []
  const rest = opts.slice(1)
  const combinations = combine(rest)
  const result: any[] = []
  first.values.forEach(val => {
    combinations.forEach(comb => {
      result.push({
        attributes: [
          { k: first.code, v: val.value }, // Store as k/v for backend
          ...comb.attributes
        ]
      })
    })
  })
  return result
}


const isVariantMatch = (v: any, combo: any) => {
  if (!v.attributes || !combo.attributes || v.attributes.length !== combo.attributes.length) return false

  return combo.attributes.every((ca: any) => {
    return v.attributes.some((va: any) => {
      const vaK = String(va.k).toLowerCase()
      const caK = String(ca.k).toLowerCase()

      // Direct match (Code to Code)
      if (vaK === caK) return String(va.v).toLowerCase() === String(ca.v).toLowerCase()

      // Title match (DB Title to current Code)
      // Check if the variant's key (vaK) matches the Title of any option that has the current code (caK)
      const opt = localOptions.value.find(o =>
        (String(o.title).toLowerCase() === vaK || String(o.code).toLowerCase() === vaK) &&
        String(o.code).toLowerCase() === caK
      )

      if (opt) {
        return String(va.v).toLowerCase() === String(ca.v).toLowerCase()
      }
      return false
    })
  })
}

// --- STEP 2: VARIANTS MANAGEMENT ---
const generateVariations = () => {
  const validOptions = localOptions.value.filter(o => o.title && o.code && o.values?.length > 0)
  if (validOptions.length === 0) {
    internalVariants.value = []
    return
  }

  // Generate all possible combinations
  const combos = combine(validOptions)

  const newVariants = combos.map(combo => {
    // Check if we already have a variant matching this combo (using robust match)
    const existing = internalVariants.value.find(v => isVariantMatch(v, combo))

    if (existing) {
      // KEEP existing data, but FORCE SKU to UPPERCASE and UPDATE attributes to canonical form
      return {
        ...existing,
        sku: String(existing.sku || '').toUpperCase(),
        attributes: JSON.parse(JSON.stringify(combo.attributes))
      }
    }

    // Create a NEW variant if no match found
    return {
      sku: generateSku(props.mainSku, combo.attributes),
      barcode: '',
      attributes: JSON.parse(JSON.stringify(combo.attributes)),
      basePrice: props.basePrice || 0,
      lastImportPrice: 0,
      stock: 0,
      manageStock: systemConfig.value?.allow_edit_stock === false ? true : false,
      hasImei: false,
      thumbnail: null,
      shipping: {
        weight: 0,
        length: 0,
        width: 0,
        height: 0
      }
    }
  })

  internalVariants.value = newVariants
  listVersion.value++
}

const syncVariations = () => {
  const validOptions = localOptions.value.filter(o => o.title && o.code && o.values?.length > 0)
  if (validOptions.length === 0) return

  const combos = combine(validOptions)

  const newVariants = combos.map(combo => {
    // Check if we already have a variant matching this combo (using robust match)
    const existing = internalVariants.value.find(v => isVariantMatch(v, combo))

    if (existing) {
      // KEEP existing data, but FORCE SKU to UPPERCASE and UPDATE attributes to canonical form
      return {
        ...existing,
        sku: String(existing.sku || '').toUpperCase(),
        attributes: JSON.parse(JSON.stringify(combo.attributes))
      }
    }

    // Create a NEW variant if no match found
    const variant: any = {
      sku: generateSku(props.mainSku, combo.attributes),
      barcode: '',
      attributes: JSON.parse(JSON.stringify(combo.attributes)),
      basePrice: props.basePrice || 0,
      lastImportPrice: 0,
      stock: 0,
      manageStock: systemConfig.value?.allow_edit_stock === false ? true : false,
      hasImei: false,
      thumbnail: null,
      shipping: {
        weight: 0,
        length: 0,
        width: 0,
        height: 0
      }
    }
    return variant
  })

  internalVariants.value = newVariants
  listVersion.value++
}

const autoAssignImages = () => {
  const newVars = internalVariants.value.map(v => {
    if (v.thumbnail) return v

    let matchedImage = null
    if (props.mainGallery?.length) {
      const attrValues = v.attributes.map((a: any) => {
        const opt = localOptions.value.find(o => o.code === a.k)
        const val = opt?.values.find(vv => vv.value === a.v)
        const label = val?.label || a.v || ''
        return String(label).toLowerCase()
      }).filter(Boolean)

      if (attrValues.length > 0) {
        matchedImage = props.mainGallery.find((img: any) => {
          if (!img) return false
          const title = String(img.title || '').toLowerCase()
          const name = String(img.name || '').toLowerCase()
          const url = String(typeof img === 'string' ? img : (img.url || '')).toLowerCase()
          const target = `${title} ${name} ${url}`
          return attrValues.some(val => target.includes(val))
        })
      }
    }

    return {
      ...v,
      thumbnail: matchedImage || props.mainAvatar || v.thumbnail
    }
  })
  internalVariants.value = newVars
}

// Helper to display variant name
const getVariantName = (variant: any) => {
  if (!variant.attributes || variant.attributes.length === 0) return 'Default'
  return variant.attributes.map((a: any) => {
    // Find label from options if possible
    const opt = localOptions.value.find(o => o.code === a.k)
    const val = opt?.values.find(v => v.value === a.v)
    return val ? val.label : a.v
  }).join(' / ')
}

// Drag & Drop (Step 2)
const variantsListEl = ref<HTMLElement | null>(null)
const sortableList = ref<any[]>([]) // Dummy list for useSortable signature
const listVersion = ref(0)

useSortable(variantsListEl, sortableList, {
  handle: '.cursor-move',
  animation: 300,
  delay: 0,
  touchStartThreshold: 5,
  ghostClass: 'sortable-ghost',
  swapThreshold: 0.65,
  onEnd: (evt) => {
    if (evt.oldIndex !== undefined && evt.newIndex !== undefined && evt.oldIndex !== evt.newIndex) {
      const newVars = [...internalVariants.value]
      const [removed] = newVars.splice(evt.oldIndex, 1)
      if (removed) {
        newVars.splice(evt.newIndex, 0, removed)
        internalVariants.value = newVars
      }
    }
  }
})

const resetVariantsOrder = () => {
  if (!internalVariants.value.length) return

  const validOptions = localOptions.value.filter(o => o.title && o.code && o.values?.length > 0)
  if (validOptions.length === 0) return

  // Calculate sort keys based on the current order in localOptions
  const getSortKey = (v: any) => {
    return validOptions.map(opt => {
      // Find attribute by robust matching (Code or Title)
      const attr = v.attributes?.find((at: any) => {
        const atK = String(at.k).toLowerCase()
        const optK = String(opt.code).toLowerCase()
        const optT = String(opt.title).toLowerCase()
        return atK === optK || atK === optT
      })

      if (!attr) return '99999'

      const valIdx = opt.values.findIndex((ov: any) =>
        String(ov.value).toLowerCase() === String(attr.v).toLowerCase()
      )

      // If found, return padded index, otherwise put at the end
      return valIdx === -1 ? '99999' : String(valIdx).padStart(5, '0')
    }).join('-')
  }

  const newVars = [...internalVariants.value].sort((a, b) => {
    const keyA = getSortKey(a)
    const keyB = getSortKey(b)
    return keyA.localeCompare(keyB)
  })

  // Re-assign with new object references and increment version to force UI update
  internalVariants.value = newVars.map(v => ({ ...v }))
  listVersion.value++
}

// Edit Modal (Step 2)
const isEditOpen = ref(false)
const editingVariant = ref<any>(null)
const selectedIndex = ref(-1)
const variantErrors = reactive({
  sku: null as string | null,
  barcode: null as string | null
})

const editVariant = (variant: any, index: number) => {
  selectedIndex.value = index
  editingVariant.value = JSON.parse(JSON.stringify(variant))
  isEditOpen.value = true
}

const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)

const openPreviewModal = (file: any) => {
  if (!file) return
  previewFile.value = file
  isPreviewOpen.value = true
}

const saveVariant = async () => {
  if (selectedIndex.value > -1 && editingVariant.value) {
    // Final check before saving
    const skuError = await validateField('sku', editingVariant.value.sku, { _id: props.itemId }, {
      sku: props.mainSku,
      variants: internalVariants.value.filter((_, i) => i !== selectedIndex.value)
    })
    const barcodeError = await validateField('barcode', editingVariant.value.barcode, { _id: props.itemId }, {
      barcode: props.mainBarcode,
      variants: internalVariants.value.filter((_, i) => i !== selectedIndex.value)
    })

    if (skuError || barcodeError) {
      toast.add({
        title: t('common.error'),
        description: skuError || barcodeError || '',
        color: 'error'
      })
      return
    }

    const newVars = [...internalVariants.value]
    newVars[selectedIndex.value] = editingVariant.value
    internalVariants.value = newVars
  }
  isEditOpen.value = false
  selectedIndex.value = -1
  editingVariant.value = null
}

// Bulk Update (Step 2)
const isBulkOpen = ref(false)
const bulkData = reactive({
  basePrice: 0,
  salePrice: 0,
  stock: 0,
  manageStock: true
})

const applyBulkUpdate = () => {
  const newVars = internalVariants.value.map(v => {
    const updated = { ...v }
    if (bulkData.basePrice !== undefined && bulkData.basePrice !== null) updated.basePrice = bulkData.basePrice
    if (bulkData.salePrice !== undefined && bulkData.salePrice !== null) updated.salePrice = bulkData.salePrice
    if (bulkData.stock !== undefined && bulkData.stock !== null && systemConfig.value?.allow_edit_stock !== false && !bulkData.manageStock) updated.stock = bulkData.stock

    if (systemConfig.value?.allow_edit_stock === false) {
      updated.manageStock = true
    } else if (bulkData.manageStock !== undefined && bulkData.manageStock !== null) {
      updated.manageStock = bulkData.manageStock
    }
    return updated
  })
  internalVariants.value = newVars
  isBulkOpen.value = false
  // Reset bulk data
  bulkData.basePrice = 0
  bulkData.salePrice = 0
  bulkData.stock = 0
  bulkData.manageStock = true
}

const searchStates = reactive<Record<string, string>>({})
const addStates = reactive<Record<number, any>>({})
const loadingState = reactive<Record<number, boolean>>({})

const doSearchOptions = useDebounceFn(async (q: string, index: number) => {
  loadingState[index] = true
  try {
    await searchOptions(q, 10)
  } finally {
    loadingState[index] = false
  }
}, 300)

const onSearchOption = (q: string, index: number) => {
  if (!q) return
  searchStates[`${index}_title`] = q
  doSearchOptions(q, index)
}

const onOptionCreate = (index: number, val: string) => {
  updateOptionField(index, 'title', val)
}

const onOptionChange = (index: number, val: any) => {
  if (typeof val === 'object' && val !== null) {
    onOptionSelect(index, val)
  } else {
    // String search fallback
    const match = globalOptions.value.find(o => o.title === val)
    if (match) onOptionSelect(index, { label: match.title, code: match.code, values: [] })
    else updateOptionField(index, 'title', val)
  }
}

// Confirmation Modal State
const confirm = reactive({
  isOpen: false,
  title: '',
  description: '',
  action: null as (() => void) | null
})

const requestDelete = (title: string, description: string, action: () => void) => {
  confirm.title = title
  confirm.description = description
  confirm.action = action
  confirm.isOpen = true
}

const onConfirm = () => {
  if (confirm.action) confirm.action()
  confirm.isOpen = false
}

const removeOption = (index: number) => {
  requestDelete($t('products.delete_option'), $t('products.delete_option_desc'),
    () => {
      const newOpts = [...localOptions.value]
      newOpts.splice(index, 1)
      localOptions.value = newOpts
    }
  )
}

const removeVariant = (index: number) => {
  requestDelete($t('products.delete_variant'), $t('products.delete_variant_desc'),
    () => {
      const newVars = [...internalVariants.value]
      newVars.splice(index, 1)
      internalVariants.value = newVars
    }
  )
}

const clearAllVariants = () => {
  requestDelete($t('products.clear_all_variants'), $t('products.clear_all_variants_desc'),
    () => {
      internalVariants.value = []
    }
  )
}
// Variant Stock Modal
const isVariantInventoryOpen = ref(false)
const selectedVariantId = ref<string | null>(null)

// Product ID is needed to fetch inventory?
// The inventory query uses `variantId`. And usually `productId` too.
// But here we might not have easy access to productId in the variant object if it's nested structure?
// Props doesn't pass productId?
// Actually fetchStock needs productId OR variantId.
// Ideally both.
// Let's assume we can fetch by variantId alone if the backend supports it, or we rely on the parent component context?
// `Variations.vue` doesn't seem to have `productId` prop.
// However, variants are embedded in Product.
// If we edit an existing product, we might be able to get ID from route params?
// Or we should add a prop `productId`.

// Let's add productId prop to Variations.vue for better context.
const route = useRoute()
const currentItemId = computed(() => route.params.id as string)

const openVariantStockModal = (variant: any) => {
  if (variant._id) {
    selectedVariantId.value = variant._id
    isVariantInventoryOpen.value = true
  }
}

// Final Save
const handleDone = () => {
  emit('update:options', internalOptions.value)
  emit('update:variants', internalVariants.value)
  emit('done')
}

// Dropdown Items for Header
const variantHeaderActions = computed(() => {
  const groups: any[] = []

  // Main Actions
  groups.push([
    {
      label: t('products.generate_variations'),
      icon: 'i-lucide-wand-2',
      description: t('products.generate_variations_desc'),
      ui: { itemLeadingIcon: 'text-secondary' },
      onSelect: generateVariations
    },
    {
      label: t('products.sync_variations'),
      icon: 'i-lucide-refresh-cw',
      description: t('products.sync_variations_desc'),
      ui: { itemLeadingIcon: 'text-primary' },
      onSelect: syncVariations
    },
    {
      label: t('products.auto_assign_images'),
      icon: 'i-lucide-image-plus',
      description: t('products.auto_assign_images_desc'),
      ui: { itemLeadingIcon: 'text-info' },
      onSelect: autoAssignImages
    }
  ])

  if (internalVariants.value.length > 0) {
    groups.push([
      {
        label: t('products.bulk_update'),
        icon: 'i-lucide-edit-3',
        // description: t('products.bulk_update_desc'),
        ui: { itemLeadingIcon: 'text-primary' },
        onSelect: () => isBulkOpen.value = true
      },
      {
        label: t('products.reset_order'),
        icon: 'i-lucide-rotate-ccw',
        // description: t('products.reset_order_desc'),
        ui: { itemLeadingIcon: 'text-warning' },
        onSelect: resetVariantsOrder
      }
    ])

    groups.push([
      {
        label: t('common.clear_all'),
        icon: 'i-lucide-trash-2',
        // description: t('products.delete_variant_desc'),
        ui: { itemLeadingIcon: 'text-error' },
        onSelect: clearAllVariants
      }
    ])
  }

  return groups
})

// Dropdown Items for Variant
const getVariantDropdownItems = (variant: any) => {
  const index = internalVariants.value.findIndex(v => v === variant || (v._id && v._id === variant._id) || (v.sku && v.sku === variant.sku))
  return [
    [
      {
        label: t('common.edit'),
        icon: 'i-lucide-edit',
        ui: { itemLeadingIcon: 'text-primary' },
        onSelect: () => editVariant(variant, index)
      }
    ],
    [
      {
        label: t('common.delete'),
        icon: 'i-lucide-trash',
        ui: { itemLeadingIcon: 'text-error' },
        onSelect: () => removeVariant(index)
      }
    ]
  ]
}

const variantColumns = computed(() => [
  { key: 'title', label: t('common.title'), class: 'flex-1 min-w-[150px]', slot: 'title' },
  { key: 'sku', label: t('products.sku'), class: 'w-60 hidden sm:block' },
  { key: 'price', label: t('common.price'), class: 'w-32', slot: 'price' },
  { key: 'stock', label: t('common.stock'), class: 'w-26', slot: 'stock' }
])

const handleUpdateItems = (newItems: any[]) => {
  internalVariants.value = newItems
}
</script>

<template>
  <div class="h-full flex flex-col">
    <!-- Stepper Header -->
    <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-800">
      <UStepper :model-value="currentStep" :items="stepperItems"
        :ui="{ title: 'text-[12px] sm:text-sm', description: 'text-[10px]' }"
        @update:model-value="v => currentStep = Number(v)" />
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-hidden">
      <!-- STEP 1: OPTIONS -->
      <div v-show="currentStep === 0" class="h-full flex flex-col overflow-hidden p-6 space-y-4">
        <div class="flex justify-between items-center shrink-0">
          <div>
            <h3 class="font-bold text-lg">{{ $t('products.configure_options_title') }}</h3>
            <p class="text-sm text-gray-400">{{ $t('products.configure_options_desc') }}</p>
          </div>
          <UButton icon="i-lucide-plus" variant="soft" :label="$t('common.add_new')" :ui="{ label: 'hidden md:block' }"
            @click="addOption" />
        </div>

        <div v-if="localOptions.length === 0"
          class="flex-1 flex flex-col justify-center items-center py-12 px-6 whitespace-normal border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
          <p class="text-gray-500">{{ $t('attributes.no_data') }}</p>
        </div>

        <div v-else class="flex-1 overflow-y-auto pr-1 space-y-4" ref="optionsListEl">
          <div v-for="(opt, index) in localOptions" :key="index"
            class="p-4 sm:p-5 border border-gray-200 dark:border-gray-700 rounded-2xl bg-gray-50/20 dark:bg-gray-800/20 shadow-xs transition-all hover:border-primary-500/30">
            <div class="flex items-center gap-2 sm:gap-4 overflow-hidden">
              <!-- Drag Handle & Remove -->
              <div class="flex flex-col items-center justify-center gap-2 pt-1 shrink-0">
                <div
                  class="option-drag-handle cursor-grab active:cursor-grabbing p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                  <UIcon name="i-lucide-grip-vertical" class="w-5 h-5 text-gray-400" />
                </div>
                <UButton icon="i-lucide-trash" color="error" variant="ghost" size="xs" @click="removeOption(index)" />
              </div>

              <!-- Main Content Grid -->
              <div class="flex-1 grid grid-cols-12 gap-3 lg:gap-6 min-w-0">
                <!-- Column 1: Config (Option Name & Value Adder) -->
                <div class="col-span-12 lg:col-span-4 flex flex-col gap-5 min-w-0">
                  <!-- 1.1 Option Key Selection -->
                  <div class="space-y-1.5">
                    <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                      {{ $t('products.option_name') }}
                    </p>
                    <USelectMenu :model-value="opt.title" v-model:search-term="searchStates[`${index}_title`]"
                      :items="getFilteredOptions(index)" clear creatable
                      :create-item="{ when: 'always', position: 'top' }" virtualize
                      :placeholder="$t('products.option_name')" ignore-filter :loading="loadingState[index]"
                      label-key="label" value-key="label" class="w-full"
                      :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                      @update:search-term="(q) => onSearchOption(q, index)"
                      @update:model-value="(val) => onOptionChange(index, val)"
                      @create="(val: string) => onOptionCreate(index, val)">
                      <template #create-item-label="{ item }">
                        <div class="flex items-center gap-1">
                          <span class="shrink-0 text-xs opacity-50">{{ $t('common.create') }}:</span>
                          <UBadge class="shrink-0 truncate font-medium" variant="subtle" color="primary" size="sm">
                            {{ item }}
                          </UBadge>
                        </div>
                      </template>
                      <template #empty>{{ $t('common.no_data') }}</template>
                    </USelectMenu>
                  </div>

                  <!-- 1.2 Value Adder -->
                  <div class="space-y-2">
                    <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                      {{ $t('common.add_value') }}
                    </p>
                    <USelectMenu v-model="addStates[index]" :items="getOptionValues(opt)" creatable searchable clear
                      :create-item="{ when: 'always', position: 'top' }" :placeholder="$t('products.option_value')"
                      class="w-full" v-model:search-term="searchStates[`${index}_value`]"
                      :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
                      @update:model-value="(val) => onAddValue(index, val)"
                      @create="(val: string) => onCreateValue(index, val)">
                      <template #item-label="{ item }">
                        <div class="flex items-center justify-between w-full gap-4">
                          <span class="font-medium truncate text-xs">{{ item.label }}</span>
                          <UBadge v-if="item.meta" variant="subtle" size="xs" color="neutral" class="shrink-0">
                            {{ item.meta }}
                          </UBadge>
                        </div>
                      </template>
                      <template #create-item-label="{ item }">
                        <div class="flex items-center gap-2 text-xs">
                          <span class="text-xs text-gray-400">{{ $t('common.create') }}:</span>
                          <span class="font-bold underline text-primary-500 capitalize">{{ item }}</span>
                        </div>
                      </template>
                      <template #empty>{{ $t('common.no_data') }}</template>
                    </USelectMenu>
                  </div>
                </div>

                <!-- Column 2: Value List -->
                <div class="col-span-12 lg:col-span-8 flex flex-col min-w-0">
                  <div class="flex items-center justify-between mb-2.5 px-1">
                    <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest shrink-0">
                      {{ $t('products.option_values') }}
                    </span>
                    <UBadge size="sm" variant="subtle" color="primary" class="font-bold shrink-0">
                      {{ opt.values.length }}
                    </UBadge>
                  </div>

                  <div
                    class="flex-1 p-2 sm:p-3 min-h-[100px] border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-2xl bg-gray-50/20 dark:bg-gray-950/10 transition-colors overflow-hidden">
                    <div v-if="!opt.values.length"
                      class="h-full flex flex-col items-center justify-center text-gray-400 italic text-[10px] gap-2 py-6">
                      <UIcon name="i-lucide-layers" class="w-6 h-6 opacity-20" />
                      {{ $t('common.no_data') }}
                    </div>

                    <div class="flex flex-wrap gap-2 items-start content-start w-full min-w-0"
                      :ref="el => initValuesSortable(el, index)">
                      <div v-for="(val, vIdx) in opt.values" :key="val.value || `val-${index}-${vIdx}`"
                        class="flex items-center gap-1.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 px-2 sm:px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 value-tag-item group transition-all hover:bg-primary-50 dark:hover:bg-primary-950/30 hover:border-primary-200 dark:hover:border-primary-800 shadow-sm shadow-black/5 shrink-0 max-w-full">
                        <UIcon name="i-lucide-grip-vertical"
                          class="w-3 h-3 text-gray-400 cursor-grab active:cursor-grabbing value-tag-handle shrink-0" />
                        <span class="text-[11px] font-bold truncate max-w-[120px] sm:max-w-none">{{ val.label }}</span>
                        <UIcon name="i-lucide-x"
                          class="w-3 h-3 text-gray-400 hover:text-red-500 cursor-pointer transition-colors shrink-0"
                          @click.stop="removeOptionValue(index, vIdx)" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- STEP 2: VARIANTS -->
      <div v-show="currentStep === 1" class="h-full flex flex-col p-6 space-y-6 min-h-0">
        <div class="flex justify-between items-center shrink-0">
          <div>
            <h3 class="font-bold text-lg leading-tight">{{ $t('products.manage_variants') }}</h3>
            <p class="text-xs text-gray-400 mt-1">{{ $t('products.manage_variants_desc') }}</p>
          </div>
          <div class="flex gap-2">
            <!-- Unified Header Actions Menu -->
            <UDropdownMenu :items="variantHeaderActions" :popper="{ placement: 'bottom-end' }"
              :ui="{ content: 'w-72 sm:w-80 max-w-[calc(100vw-2rem)]', itemDescription: 'whitespace-normal', item: 'items-start' }">
              <UButton icon="i-lucide-settings-2" variant="soft" color="primary"
                :label="internalVariants.length > 0 ? $t('common.actions') : ''" />
            </UDropdownMenu>
          </div>
        </div>

        <div v-if="internalVariants.length === 0"
          class="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
          <p class="text-gray-500 p-8">{{ $t('products.no_variations') }}</p>
        </div>

        <div v-else class="flex-1 min-h-0">
          <LazyGridList :key="listVersion" :items="internalVariants" :columns="variantColumns" draggable item-key="sku"
            :action-options="getVariantDropdownItems" storage-key="product-variations-view-mode"
            @update:items="handleUpdateItems" @click="(item: any) => editVariant(item, internalVariants.indexOf(item))">
            <!-- Custom Slots -->
            <template #title="{ item }">
              <div class="flex items-center gap-3 truncate">
                <UAvatar v-if="item.thumbnail" :src="getImage(item.thumbnail)" :alt="getVariantName(item)" size="xs"
                  class="shrink-0 cursor-zoom-in" @click.stop="openPreviewModal(item.thumbnail)" />
                <UAvatar v-else-if="item.image" :src="getImage(item.image)" :alt="getVariantName(item)" size="xs"
                  class="shrink-0 cursor-zoom-in" @click.stop="openPreviewModal(item.image)" />
                <UIcon v-else name="i-lucide-image" class="w-4 h-4 text-gray-400 shrink-0" />
                <div class="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                  {{ getVariantName(item) }}
                </div>
              </div>
            </template>

            <template #price="{ item }">
              <div class="flex flex-col">
                <span class="font-bold text-primary text-xs">
                  {{ formatCurrency(item.salePrice || item.basePrice) }}
                </span>
                <span v-if="item.salePrice && item.salePrice < item.basePrice"
                  class="text-[10px] line-through text-gray-400 font-medium decoration-rose-500/40">
                  {{ formatCurrency(item.basePrice) }}
                </span>
              </div>
            </template>

            <template #stock="{ item }">
              <div class="flex items-center gap-1.5">
                <span class="font-bold text-primary text-xs">{{ $n(item.stock) }}</span>
                <span class="text-[10px] text-gray-500 uppercase">{{ uom }}</span>
              </div>
            </template>

            <!-- Molecular Mobile View -->
            <template #mobile-content="{ item }">
              <div class="flex items-center gap-4">
                <!-- Avatar -->
                <UAvatar :src="getImage(item.thumbnail || item.image)" size="lg" icon="i-lucide-image"
                  class="bg-linear-to-br from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-900 shrink-0 shadow-xs" />

                <div class="flex-1 min-w-0 py-0.5">
                  <!-- Name -->
                  <h4 class="font-bold text-sm text-gray-900 dark:text-gray-100 truncate mb-2">
                    {{ getVariantName(item) }}
                  </h4>

                  <div class="space-y-1.5">
                    <!-- SKU Row -->
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] text-gray-400 uppercase font-medium tracking-wider">SKU</span>
                      <UBadge v-if="item.sku" size="sm" color="neutral" variant="subtle"
                        class="font-mono text-[9px] px-1.5 h-4.5">
                        {{ item.sku }}
                      </UBadge>
                      <span v-else class="text-[10px] text-gray-300 italic">N/A</span>
                    </div>

                    <!-- Price Row -->
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] text-gray-400 uppercase font-medium tracking-wider">
                        {{ $t('common.price') }}
                      </span>
                      <div class="flex items-center gap-2">
                        <span class="font-bold text-primary text-xs">
                          {{ formatCurrency(item.salePrice || item.basePrice) }}
                        </span>
                        <span v-if="item.salePrice && item.salePrice < item.basePrice"
                          class="text-[9px] line-through text-gray-400 font-medium decoration-rose-500/40">
                          {{ formatCurrency(item.basePrice) }}
                        </span>
                      </div>
                    </div>

                    <!-- Stock Row -->
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] text-gray-400 uppercase font-medium tracking-wider">
                        {{ $t('common.stock') }}
                      </span>
                      <div class="flex items-center gap-1">
                        <span class="font-bold text-primary text-xs">
                          {{ $n(item.stock) }}
                        </span>
                        <span class="text-[9px] text-gray-500 font-bold uppercase tracking-tighter">{{ uom }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>

            <!-- Mobile Swipe Actions -->
            <template #swipe-actions="{ item, close }">
              <UButton color="primary" variant="soft" square icon="i-lucide-pencil" class="h-full rounded-none"
                @click="() => { editVariant(item, internalVariants.indexOf(item)); close() }" />
              <UButton color="error" variant="soft" square icon="i-lucide-trash" class="h-full rounded-none"
                @click="() => { removeVariant(internalVariants.indexOf(item)); close() }" />
            </template>
          </LazyGridList>
        </div>
      </div>
    </div>

    <!-- Footer Actions -->
    <div class="p-4 border-t border-gray-100 dark:border-gray-800 flex justify-between">
      <UButton v-if="currentStep > 0" variant="outline" icon="i-lucide-arrow-left" :label="$t('common.previous')"
        @click="currentStep--" />
      <div v-else></div> <!-- Spacer -->
      <UButton v-if="currentStep < 1" @click="handleNext" variant="soft" trailing-icon="i-lucide-arrow-right"
        :label="$t('products.next_variations')" />
      <UButton v-else color="primary" variant="soft" icon="i-lucide-check" :label="$t('common.done')"
        @click="handleDone" />
    </div>

    <!-- Edit Variant Modal -->
    <LazyBaseResponsiveModal v-model:open="isEditOpen" :title="$t('products.edit_variation')">
      <template #body>
        <div v-if="editingVariant" class="p-4 space-y-4">
          <!-- Top Profile Section -->
          <div
            class="flex flex-col items-center p-2 bg-linear-to-br from-primary-50/10 to-transparent dark:from-primary-950/10 rounded-3xl border border-primary-100/30 dark:border-primary-800/20">
            <div class="flex items-center justify-between w-full gap-2">
              <div class="flex flex-col items-center gap-2 shrink-0">
                <LazyMediaGallery v-model="editingVariant.thumbnail" size="139px" :multiple="false" accept="image/*"
                  :dropText="$t('common.avatar')" />
              </div>

              <div class="flex-1 space-y-4 py-2 text-left">
                <div class="flex flex-col items-start justify-start">
                  <h4 class="text-xl font-black text-gray-900 dark:text-white leading-tight">
                    {{ getVariantName(editingVariant) }}
                  </h4>
                  <div class="flex flex-col items-start gap-2 mt-2">
                    <UBadge v-if="editingVariant.sku" size="sm" color="primary" variant="subtle"
                      class="font-mono font-bold">
                      {{ editingVariant.sku }}
                    </UBadge>
                    <UBadge v-if="editingVariant.manageStock" size="sm" color="neutral" variant="subtle">
                      {{ $n(editingVariant.stock) }} {{ uom }}
                    </UBadge>
                  </div>
                </div>
                <p class="text-xs hidden md:block text-gray-500 leading-relaxed italic">
                  {{ $t('products.edit_variant_desc') }}
                </p>
              </div>
            </div>
            <p class="p-2 text-xs block md:hidden text-gray-500 leading-relaxed italic">
              {{ $t('products.edit_variant_desc') }}
            </p>
          </div>

          <!-- 1. Identity & Codes Section -->
          <div
            class="space-y-4 p-4 bg-gray-100/30 dark:bg-gray-800/20 rounded-2xl border border-gray-100 dark:border-gray-800">
            <h5 class="text-[10px] font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
              <UIcon name="i-lucide-fingerprint" class="w-3 h-3" />
              {{ $t('common.identity') }}
            </h5>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="md:col-span-2">
                <LazyProductsItemsSkuInput v-model="editingVariant.sku" required :is-edit="isEdit" :item-id="itemId"
                  :main-sku="mainSku" :attributes="editingVariant.attributes"
                  :state="{ sku: mainSku, variants: internalVariants.filter((_, i) => i !== selectedIndex) }" />
              </div>

              <div class="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Barcode -->
                <LazyInputsBarcode v-model="editingVariant.barcode" :item-id="itemId"
                  :state="{ barcode: mainBarcode, variants: internalVariants.filter((_, i) => i !== selectedIndex) }" />
                <!-- QR Code -->
                <LazyInputsQrCode v-model="editingVariant.qrCode" :item="editingVariant" />
              </div>
            </div>
          </div>

          <!-- 2. Pricing Section -->
          <div
            class="space-y-4 p-4 bg-gray-100/30 dark:bg-gray-800/20 rounded-2xl border border-gray-100 dark:border-gray-800">
            <h5 class="text-[10px] font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
              <UIcon name="i-lucide-banknote" class="w-3 h-3" />
              {{ $t('common.pricing') }}
            </h5>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <UFormField :label="$t('common.price')" required :hint="getCurrencySymbol()">
                <UInputNumber v-model="editingVariant.basePrice" :min="0" class="w-full" />
              </UFormField>

              <UFormField :label="$t('products.sale_price')" :hint="getCurrencySymbol()">
                <UInputNumber v-model="editingVariant.salePrice" :min="0" class="w-full" />
              </UFormField>

              <UFormField :label="$t('products.last_import_price')" class="md:col-span-2">
                <!-- Allow manual import price if configured -->
                <UInputNumber v-if="systemConfig?.allow_manual_import_price" v-model="editingVariant.lastImportPrice"
                  :min="0" class="w-full" />
                <!-- Otherwise lock it -->
                <UInput v-else :value="$n(editingVariant.lastImportPrice || 0)" disabled class="w-full"
                  :ui="{ base: 'disabled:bg-gray-100/50 dark:disabled:bg-gray-800/50 font-mono font-bold text-orange-500' }">
                  <template #trailing>
                    <span class="text-xs text-gray-400 font-mono pr-1">{{ getCurrencySymbol() }}</span>
                  </template>
                </UInput>
              </UFormField>
            </div>
          </div>

          <!-- 3. Stock Management Section -->
          <div
            class="space-y-4 p-4 bg-gray-100/30 dark:bg-gray-800/20 rounded-2xl border border-gray-100 dark:border-gray-800">
            <h5 class="text-[10px] font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
              <UIcon name="i-lucide-box" class="w-3 h-3" />
              {{ $t('common.stock') }}
            </h5>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <UFormField :label="$t('common.stock')"
                :class="[systemConfig?.allow_edit_stock === false ? 'col-span-2' : '']">
                <div class="flex gap-2">
                  <UInputNumber v-if="editingVariant.manageStock || systemConfig?.allow_edit_stock === false"
                    :model-value="editingVariant.stock" disabled class="flex-1"
                    :ui="{ base: 'disabled:cursor-not-allowed disabled:bg-gray-100 dark:disabled:bg-gray-800' }" />
                  <UInputNumber v-else v-model="editingVariant.stock" :min="0" class="flex-1" />

                  <UTooltip :text="$t('inventory.details')"
                    v-if="(editingVariant.manageStock || systemConfig?.allow_edit_stock === false) && editingVariant._id">
                    <UButton icon="i-lucide-warehouse" variant="soft" color="neutral"
                      @click="openVariantStockModal(editingVariant)" />
                  </UTooltip>
                </div>
              </UFormField>

              <div v-if="systemConfig?.allow_edit_stock !== false" class="flex items-center md:pt-6">
                <UCheckbox v-model="editingVariant.manageStock" :label="$t('products.manage_stock')" />
              </div>

              <div v-if="editingVariant.manageStock || systemConfig?.allow_edit_stock === false"
                class="col-span-1 md:col-span-2">
                <p
                  class="text-[10px] text-gray-400 italic bg-white/50 dark:bg-black/20 p-2 rounded-lg border border-gray-100/50 dark:border-gray-800/50">
                  <UIcon name="i-lucide-info" class="w-3 h-3 mr-1 inline" />
                  {{ $t('products.stock_readonly_help') }}
                  <span v-if="systemConfig?.allow_edit_stock === false" class="text-orange-500 ml-1">
                    {{ $t('products.manage_stock_forced', '(Enforced by system config)') }}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </template>
      <template #footer>
        <UButton variant="ghost" @click="isEditOpen = false">{{ $t('common.cancel') }}</UButton>
        <UButton variant="soft" @click="saveVariant">{{ $t('common.update') }}</UButton>
      </template>
    </LazyBaseResponsiveModal>

    <!-- Confirmation Modal -->
    <LazyBaseConfirmModal v-model="confirm.isOpen" :title="confirm.title" :description="confirm.description"
      :cancel-label="$t('common.cancel')" :confirm-label="$t('confirm.delete_action')" color="error"
      @confirm="onConfirm" :ui="{ description: 'whitespace-pre-line' }" />

    <!-- Bulk Update Modal -->
    <LazyBaseResponsiveModal v-model:open="isBulkOpen" :title="$t('products.bulk_update')">
      <template #body>
        <p class="text-xs text-gray-500 mb-4 italic">
          {{ $t('products.bulk_update_help') }}
        </p>

        <div class="grid grid-cols-2 gap-6">
          <UFormField :label="$t('common.price')">
            <UInputNumber v-model="bulkData.basePrice" :min="0" class="w-full" placeholder="0" />
            <span class="absolute right-2 top-[-12px] -translate-y-1/2 text-gray-400 font-medium font-mono">
              {{ getCurrencySymbol() }}
            </span>
            <!-- <UButton v-if="bulkData.basePrice !== undefined" icon="i-lucide-x" variant="ghost" color="neutral"
                  size="xs" class="absolute -right-8 top-1/2 -translate-y-1/2"
                  @click="bulkData.basePrice = undefined" /> -->
          </UFormField>

          <UFormField :label="$t('products.sale_price')">
            <UInputNumber v-model="bulkData.salePrice" :min="0" class="w-full" placeholder="0" />
            <span class="absolute right-2 top-[-12px] -translate-y-1/2 text-gray-400 font-medium font-mono">
              {{ getCurrencySymbol() }}
            </span>
            <!-- <UButton v-if="bulkData.salePrice !== undefined" icon="i-lucide-x" variant="ghost" color="neutral"
                  size="xs" class="absolute -right-8 top-1/2 -translate-y-1/2"
                  @click="bulkData.salePrice = undefined" /> -->
          </UFormField>

          <UFormField :label="$t('common.stock')"
            :class="[systemConfig?.allow_edit_stock === false ? 'col-span-2' : '']">
            <UInputNumber v-if="bulkData.manageStock || systemConfig?.allow_edit_stock === false"
              :model-value="bulkData.stock" disabled class="w-full"
              :ui="{ base: 'disabled:cursor-not-allowed disabled:bg-gray-100 dark:disabled:bg-gray-800' }" />
            <UInputNumber v-else v-model="bulkData.stock" :min="0" class="w-full" placeholder="0" />
            <!-- <UButton v-if="bulkData.stock !== undefined" icon="i-lucide-x" variant="ghost" color="neutral" size="xs"
                  class="absolute -right-8 top-1/2 -translate-y-1/2" @click="bulkData.stock = undefined" /> -->
          </UFormField>

          <div v-if="systemConfig?.allow_edit_stock !== false" class="col-span-1 flex flex-wrap items-center">
            <UCheckbox v-model="bulkData.manageStock" :label="$t('products.manage_stock')" />
            <p v-if="bulkData.manageStock" class="text-xs text-gray-500 italic mt-1 ml-6">
              {{ $t('products.stock_readonly_help') }}
            </p>
          </div>
        </div>
      </template>
      <template #footer>
        <UButton variant="ghost" @click="isBulkOpen = false">{{ $t('common.cancel') }}</UButton>
        <UButton variant="soft" color="primary" icon="i-lucide-check-circle" @click="applyBulkUpdate">
          {{ $t('common.update') }}
        </UButton>
      </template>
    </LazyBaseResponsiveModal>

    <!-- Variant Inventory Modal -->
    <LazyBaseResponsiveModal v-model:open="isVariantInventoryOpen" :title="$t('inventory.details')"
      :ui="{ width: 'max-w-2xl' }">
      <template #body>
        <!-- Pass both Item ID and Variant ID to ensure correct lookup -->
        <LazyInventoryStockItemDetails v-if="selectedVariantId" :item-id="currentItemId"
          :variant-id="selectedVariantId" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="isVariantInventoryOpen = false">
          {{ $t('common.close') }}
        </UButton>
      </template>
    </LazyBaseResponsiveModal>

    <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />
  </div>
</template>
