<script setup lang="ts">
import { z } from 'zod'
const props = defineProps<{
  config?: any
}>()

const emit = defineEmits<{
  (e: 'success'): void
  (e: 'cancel'): void
}>()

/* Store */
const formRef = ref()
const { createItem, updateItem, loading, fetchOptions } = useSystemData()
const { contentLocale, initLocalizedField, autoFillLocalizedField, buildLocalizedSchema, getLocalizedValue } = useContentLocale()
const { configType, statusDefault } = useAdminPricing()

/* Options */
const { searchOptions } = useAdminOption()
const attributeOptions = ref<any[]>([])
const priceTypeOptions = ref<any[]>([])

const fetchAttributeOptions = async () => {
  const opts = await searchOptions('', 100)
  attributeOptions.value = opts.map(o => ({
    label: o.label,
    value: o.code
  }))
}

const fetchPriceTypes = async () => {
  const types = await fetchOptions('price_type')
  priceTypeOptions.value = types.map((i: any) => ({
    label: getLocalizedValue(i.title),
    value: i.code
  }))
}

onMounted(() => {
  fetchAttributeOptions()
  fetchPriceTypes()
})

/* Local State */
const state = reactive({
  title: initLocalizedField(),
  code: '',
  group: 'default' as 'default' | 'prices',
  basicFields: ['basePrice', 'salePrice'] as string[],
  optionFields: [] as string[],
  priceColumns: [] as string[],
  status: statusDefault
})

/* Basic Fields Options */
const basicFieldsOptions = computed(() => {
  const isVariant = state.optionFields.length > 0
  // const suffix = isVariant ? ` (${$t('products.variation')})` : ` (${$t('products.simple_product')})`

  return [
    // { value: 'sku', label: $t('products.sku') },
    { value: 'barcode', label: $t('products.barcode') },
    { value: 'basePrice', label: $t('products.price') },
    { value: 'salePrice', label: $t('products.sale_price') },
    { value: 'lastImportPrice', label: $t('products.last_import_price') },
    { value: 'stock', label: $t('products.stock') },
    { value: 'status', label: $t('common.status') },
    { value: 'type', label: $t('common.type') },
    { value: 'isActive', label: $t('common.active') },
    { value: 'views', label: $t('common.views') },
    { value: 'sales', label: $t('products.sales') },
    { value: 'createdAt', label: $t('common.created_at') }
  ]
})

/* Schema */
const schema = computed(() => z.object({
  title: buildLocalizedSchema(true),
  code: z.string().min(1, $t('error.required')),
  group: z.enum(['default', 'prices']),
  basicFields: z.array(z.string()),
  optionFields: z.array(z.string()),
  priceColumns: z.array(z.string()),
  status: z.array(z.string())
}))

/* Populate for Edit */
watch(() => props.config, (config) => {
  if (config) {
    state.title = { ...initLocalizedField(), ...(config.title || {}) }
    state.code = config.code || generateCode()
    state.group = (config.group as 'default' | 'prices') || 'default'

    // Generic Columns
    const columns = config.meta?.columns || []
    const basicKeys = ['barcode', 'basePrice', 'salePrice', 'lastImportPrice', 'stock', 'status', 'type', 'isActive', 'views', 'sales', 'createdAt']
    const sanitizedColumns = columns.map((c: any) => {
      if (typeof c === 'object' && c !== null) return c.value || c.code || c.id || ''
      return c
    }).filter(Boolean)

    state.basicFields = sanitizedColumns.filter((c: string) => basicKeys.includes(c) && c !== 'sku')
    state.optionFields = sanitizedColumns.filter((c: string) => !basicKeys.includes(c) && c !== 'sku')

    // Price Columns
    state.priceColumns = config.meta?.price_columns || []
    state.status = config.meta?.status || statusDefault
  } else {
    // Reset
    state.title = initLocalizedField()
    state.code = generateCode()
    state.group = 'default'
    state.basicFields = ['basePrice', 'salePrice']
    state.optionFields = []
    state.priceColumns = []
    state.status = statusDefault
  }
}, { immediate: true })

const onSubmit = async () => {
  state.title = autoFillLocalizedField(state.title)

  const columns = [...state.basicFields, ...state.optionFields]
  const payload = {
    title: state.title,
    code: state.code,
    type: configType,
    group: state.group,
    meta: {
      columns,
      price_columns: state.group === 'prices' ? state.priceColumns : [],
      status: state.status
    }
  }

  let success = false
  if (props.config?._id) {
    success = await updateItem(props.config._id, payload)
  } else {
    success = await createItem(payload)
  }

  if (success) {
    if (!props.config) {
      state.title = initLocalizedField()
      state.code = generateCode()
      state.group = 'default'
      state.basicFields = ['basePrice', 'salePrice']
      state.optionFields = []
      state.priceColumns = []
      state.status = statusDefault
    }
    emit('success')
  }
}

const onFormError = (event: any) => {
  if (!event.errors) return
}

defineExpose({
  submit: () => formRef.value?.submit()
})
</script>

<template>
  <UForm ref="formRef" :schema="schema" :state="state" @submit="onSubmit" @error="onFormError"
    class="flex flex-col h-full overflow-hidden gap-y-3">
    <!-- Title I18n -->
    <UFormField :label="$t('common.title')" required :name="`title.${contentLocale}`"
      :hint="`${state.title[contentLocale]?.length || 0}/100 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
      <UInput v-model="state.title[contentLocale]" class="w-full" :maxlength="100" v-format-text:first>
        <template #trailing>
          <LazySharedLanguageSelector variant="icon" />
        </template>
      </UInput>
    </UFormField>

    <!-- Mode Selector -->
    <UFormField :label="$t('common.display_mode')" name="group">
      <URadioGroup orientation="horizontal" v-model="state.group" :items="[
        { value: 'default', label: $t('pricing.mode_default') },
        { value: 'prices', label: $t('pricing.mode_prices') }
      ]" />
    </UFormField>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <!-- Status Filter -->
      <UFormField :label="$t('common.status')" name="status">
        <USelectMenu v-model="state.status" :items="[
          { label: $t('common.draft'), value: 'draft' },
          { label: $t('common.published'), value: 'published' },
          { label: $t('common.scheduled'), value: 'scheduled' },
          { label: $t('common.archived'), value: 'archived' }
        ]" value-key="value" multiple class="w-full" :placeholder="$t('common.status')"
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </UFormField>

      <!-- Price Fields (Only Prices Mode) -->
      <UFormField v-if="state.group === 'prices'" :label="$t('pricing.mode_prices')" name="priceColumns">
        <USelectMenu v-model="state.priceColumns" :items="priceTypeOptions" value-key="value" multiple searchable
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
          :placeholder="$t('pricing.select_price_types')">
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </UFormField>
    </div>
    <!-- Basic Fields (Always visible or conditional?) User said 'Default -> Basic'. 'Prices -> Types' -->
    <!-- Showing Basic Fields always is safer for usability (need SKU/Name), but logic implies separation. -->
    <!-- I will make Basic Fields Visible ALWAYS because we likely always want SKU/Price/Stock visibility control. -->

    <!-- <div class="grid grid-cols-1 sm:grid-cols-2 gap-5"> -->
    <UFormField :label="$t('pricing.basic_fields')" name="basicFields">
      <UCheckboxGroup v-model="state.basicFields" :items="basicFieldsOptions" />
    </UFormField>

    <!-- Option Fields (Only Default Mode) -->
    <!-- <UFormField v-if="state.group === 'default'" :label="$t('pricing.dynamic_attributes')" name="optionFields">
      <USelectMenu v-model="state.optionFields" :items="attributeOptions" value-key="value" multiple searchable
        :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
        :placeholder="$t('pricing.select_attributes')">
        <template #empty>{{ $t('common.no_data') }}</template>
      </USelectMenu>
    </UFormField> -->
    <!-- </div> -->
  </UForm>
</template>
