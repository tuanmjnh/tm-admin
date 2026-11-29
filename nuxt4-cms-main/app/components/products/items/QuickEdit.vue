<script setup lang="ts">
const props = defineProps<{
  itemId: string
  item?: Models.Item | null
}>()

const emit = defineEmits(['close', 'success'])

const { t } = useI18n()
const { getCurrencySymbol } = useCurrency()
const { getLocalizedValue, contentLocale, autoFillLocalizedField, initLocalizedField } = useContentLocale()
const { categories } = useAdminItemCategory()
const { updateItem, fetchItem, loading: adminLoading } = useAdminItem()
const formRef = ref()
const form = ref<any>(null)
const isFetching = ref(false)
const isPricingOpen = ref(false)
const isOptionsOpen = ref(false)
const isGalleryOpen = ref(false)
const isSeoOpen = ref(false)

const uomList = ref<Models.SystemData[]>([])
const uomOptions = computed(() => {
  return [
    { code: undefined, label: t('common.none') },
    ...uomList.value.map(u => ({
      code: u.code,
      label: getLocalizedValue(u.title)
    }))
  ]
})

const initForm = async () => {
  // Use props.item as initial temporary data if available for better UX
  if (props.item) {
    const data = JSON.parse(JSON.stringify(props.item))
    data.title = (data.title && typeof data.title === 'object') ? data.title : initLocalizedField(data.title)
    data.shortDesc = (data.shortDesc && typeof data.shortDesc === 'object') ? data.shortDesc : initLocalizedField(data.shortDesc)
    data.attributes = data.attributes || []
    data.tags = data.tags || []
    data.categories = data.categories || []
    data.variants = data.variants || []
    data.options = data.options || []
    data.prices = data.prices || []
    data.gallery = data.gallery || []
    data.seo = data.seo || {}
    form.value = data
  }

  // Always fetch full fresh data from API to ensure we have all fields (like shortDesc, variants, prices, etc.)
  isFetching.value = !form.value // Only show skeleton if we don't have initial data
  try {
    const res = await fetchItem(props.itemId)
    if (res) {
      const data = JSON.parse(JSON.stringify(res))
      data.title = (data.title && typeof data.title === 'object') ? data.title : initLocalizedField(data.title)
      data.shortDesc = (data.shortDesc && typeof data.shortDesc === 'object') ? data.shortDesc : initLocalizedField(data.shortDesc)
      data.attributes = data.attributes || []
      data.tags = data.tags || []
      data.categories = data.categories || []
      data.variants = data.variants || []
      data.options = data.options || []
      data.prices = data.prices || []
      data.gallery = data.gallery || []
      data.seo = data.seo || {}
      form.value = data
    }
  } finally {
    isFetching.value = false
  }
}

onMounted(async () => {
  const systemData = useSystemData()
  uomList.value = await systemData.fetchOptions('uom')
  initTree() // Fetch categories once
  initForm()
})

const initTree = async () => {
  if (!categories.value.length) {
    await useAdminItemCategory().fetchCategories({ sort: 'sort' })
  }
}

const handleSubmit = async () => {
  if (!form.value) return

  // Autofill localized fields before submitting
  if (form.value.title) form.value.title = autoFillLocalizedField(form.value.title)
  if (form.value.shortDesc) form.value.shortDesc = autoFillLocalizedField(form.value.shortDesc)

  const success = await updateItem(props.itemId, form.value)
  if (success) {
    emit('success')
    emit('close')
  }
}

defineExpose({
  submit: () => formRef.value?.submit()
})

const statusOptions = [
  { label: t('status.draft'), value: 'draft' },
  { label: t('status.published'), value: 'published' },
  { label: t('status.scheduled'), value: 'scheduled' },
  { label: t('status.archived'), value: 'archived' }
]

const { addLocalKeyword } = useAdminKeyword()
</script>

<template>
  <div v-if="isFetching || !form" class="space-y-4">
    <USkeleton class="h-10 w-full" />
    <USkeleton class="h-24 w-full" />
    <div class="grid grid-cols-2 gap-4">
      <USkeleton class="h-10 w-full" />
      <USkeleton class="h-10 w-full" />
    </div>
    <USkeleton class="h-10 w-full" />
  </div>

  <UForm v-else ref="formRef" :state="form" class="space-y-6" @submit="handleSubmit">
    <!-- Header Bar: Language, Type, Active -->
    <div
      class="flex flex-col sm:flex-row items-center justify-between gap-4 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
      <LazySharedLanguageSelector hide-title class="w-full sm:w-auto min-w-[300px]" />
      <div class="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
        <UBadge :color="form.type === 'variable' ? 'primary' : 'neutral'" variant="subtle" size="sm"
          class="uppercase font-bold tracking-wider">
          {{ form.type === 'variable' ? $t('products.variable_product') : $t('products.simple_product') }}
        </UBadge>

        <USeparator orientation="vertical" class="h-4 hidden sm:block" />

        <div class="flex items-center gap-2">
          <span class="text-[10px] font-bold uppercase text-gray-400">{{ $t('common.active') }}</span>
          <USwitch v-model="form.isActive" size="sm" />
        </div>
      </div>
    </div>

    <!-- Section 1: Media & Core Info -->
    <div class="grid grid-cols-1 md:grid-cols-12 gap-6">
      <!-- Thumbnail -->
      <div class="md:col-span-4 flex flex-col gap-2">
        <div class="relative group">
          <LazyMediaGallery v-model="form.thumbnail" size="100%x226" :multiple="false" accept="image/*"
            :drop-text="$t('common.avatar')" />
          <div class="absolute top-3 left-3 flex items-center transition-opacity">
            <LazySharedQuickSync :source="form.thumbnail" :target="form" />
          </div>
        </div>
      </div>

      <!-- Basic Text Info -->
      <div class="md:col-span-8 flex flex-col gap-4">
        <UFormField :label="$t('products.name')" :name="`title.${contentLocale}`" required
          :hint="`${form.title[contentLocale]?.length || 0}/200 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="form.title[contentLocale]" class="w-full" :maxlength="200" :placeholder="$t('products.name')"
            v-format-text:first />
        </UFormField>

        <UFormField :label="$t('common.excerpt')" :name="`shortDesc.${contentLocale}`"
          :hint="`${form.shortDesc[contentLocale]?.length || 0}/500 | ${contentLocale}`" :ui="{ hint: 'text-[9px]' }">
          <UTextarea v-model="form.shortDesc[contentLocale]" class="w-full" :rows="4" autoresize :maxlength="500"
            :placeholder="$t('common.excerpt_placeholder')" />
        </UFormField>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <UButton block color="neutral" variant="subtle" icon="i-lucide-images" size="sm"
            @click="isGalleryOpen = true">
            {{ $t('common.gallery') }}
            <span v-if="form.gallery?.length"
              class="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-gray-200 dark:bg-gray-700">
              {{ form.gallery.length }}
            </span>
          </UButton>
          <UButton block color="neutral" variant="subtle" icon="i-lucide-search" size="sm" @click="isSeoOpen = true">
            {{ $t('common.seo_info') }}
          </UButton>
        </div>
      </div>
    </div>

    <!-- Section 2: Organization & Classification -->
    <UCard :ui="{ body: 'p-4 space-y-6' }">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UFormField :label="$t('common.status')" name="status">
          <USelect v-model="form.status" :items="statusOptions" class="w-full" />
        </UFormField>

        <UFormField :label="$t('categories.product')" name="categories">
          <LazySharedCategoryHeTree v-model="form.categories" multiple type="product" show-create show-edit
            :placeholder="$t('categories.product')" />
        </UFormField>

        <!-- SKU -->
        <LazyProductsItemsSkuInput v-model="form.sku" required is-edit :item-id="itemId"
          :state="{ variants: form.variants }" />

        <UFormField :label="$t('products.uom') || 'UOM'" name="uom">
          <USelectMenu v-model="form.uom" :items="uomOptions" value-key="code" label-key="label" class="w-full"
            searchable :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }">
            <template #empty>{{ $t('common.no_data') }}</template>
          </USelectMenu>
        </UFormField>

        <UFormField :label="$t('tags.title')" name="tags" class="col-span-full">
          <LazyKeywordsInput v-model="form.tags" type="tag" scope="item" class="w-full"
            @create="(k: any) => addLocalKeyword(k, 'tag', 'item')" />
        </UFormField>
      </div>
    </UCard>

    <!-- Section 3: Pricing & Attributes -->
    <UCard>
      <template #header>
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <h4 class="text-xs font-bold uppercase tracking-wider text-gray-400">
            {{ $t('products.pricing_attributes') }}
          </h4>
          <div v-if="form.type === 'variable'" class="text-[10px] text-orange-500 italic">
            * {{ $t('products.variable_price_warning') }}
          </div>
        </div>
      </template>

      <div class="space-y-4">
        <!-- Options Trigger (For Variable) -->
        <div v-if="form.type === 'variable'" class="grid grid-cols-1 gap-4">
          <UButton block icon="i-lucide-settings-2" variant="outline" color="neutral"
            :label="$t('products.configure_options')" @click="isOptionsOpen = true">
            <template #trailing>
              <UBadge v-if="form.variants?.length" variant="subtle" size="sm">{{ form.variants.length }}</UBadge>
            </template>
          </UButton>
        </div>

        <!-- Price Inputs (Only for Simple) -->
        <div v-if="form.type === 'simple'" class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <UFormField :label="$t('products.regular_price')" name="basePrice" required :hint="getCurrencySymbol()">
            <UInputNumber v-model="form.basePrice" class="w-full" :min="0" />
          </UFormField>

          <UFormField :label="$t('products.sale_price')" name="salePrice" :hint="getCurrencySymbol()">
            <UInputNumber v-model="form.salePrice" class="w-full" :min="0" />
          </UFormField>
        </div>

        <!-- Additional Pricing Trigger -->
        <UButton block icon="i-lucide-dollar-sign" variant="subtle" color="neutral"
          :label="$t('products.pricing_product')" @click="isPricingOpen = true">
          <template #trailing>
            <UBadge v-if="form.prices?.length" variant="subtle" size="sm">{{ form.prices.length }}</UBadge>
          </template>
        </UButton>

        <!-- Attributes (Slideover internal trigger) -->
        <LazyAttributesInput v-model="form.attributes" type="item" use-slideover scrollable />
      </div>
    </UCard>

    <!-- Nested Options/Variations Slideover -->
    <LazyBaseResponsiveSlideover v-model:open="isOptionsOpen" :title="$t('products.configure_options')"
      :description="form?.title ? getLocalizedValue(form.title) : ''"
      :ui="{ wrapper: 'z-[60]', body: 'flex flex-col p-0 sm:p-0', content: 'w-screen sm:max-w-4xl' }">
      <template #header-right>
        <UPopover>
          <UButton color="warning" variant="ghost" icon="i-lucide-info" size="xs" />
          <template #content>
            <div class="p-4 max-w-xs text-xs text-gray-500 leading-relaxed whitespace-normal">
              {{ $t('products.configure_options_help') }}
            </div>
          </template>
        </UPopover>
      </template>
      <template #body>
        <LazyProductsItemsVariations v-model:options="form.options" v-model:variants="form.variants"
          :base-price="form.basePrice" :sale-price="form.salePrice" :main-avatar="form.thumbnail"
          :main-gallery="form.gallery" :uom="uomOptions.find(o => o.code === form.uom)?.label || form.uom" is-edit
          :item-id="itemId" :main-sku="form.sku" :main-barcode="form.barcode" @done="isOptionsOpen = false" />
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Nested Pricing Slideover -->
    <LazyBaseResponsiveSlideover v-model:open="isPricingOpen" :title="$t('products.pricing_product')"
      :description="$t('products.pricing_desc')"
      :ui="{ wrapper: 'z-[60]', body: 'flex flex-col p-4', content: 'w-screen sm:max-w-md' }">
      <template #body>
        <LazyProductsItemsInputPricing v-model="form.prices" />
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Modals -->
    <LazyBaseResponsiveModal v-if="isGalleryOpen" v-model:open="isGalleryOpen" :title="$t('common.gallery')"
      :ui="{ wrapper: 'z-[60]', base: 'sm:h-[80vh]', content: 'md:min-w-4xl', body: 'flex flex-col min-h-0 overflow-hidden !p-0' }">
      <template #body>
        <LazyProductsItemsGalleryFormat v-model="form.gallery" :content-locale="contentLocale" />
      </template>
      <template #footer>
        <UButton color="primary" variant="soft" :label="$t('common.update')" @click="isGalleryOpen = false" />
      </template>
    </LazyBaseResponsiveModal>

    <LazyBaseResponsiveModal v-if="isSeoOpen" v-model:open="isSeoOpen" :title="$t('common.seo_info')"
      :ui="{ wrapper: 'z-[60]', width: 'max-w-3xl' }">
      <template #body>
        <LazySharedSeoForm v-model="form.seo" />
      </template>
      <template #footer>
        <UButton color="primary" variant="soft" :label="$t('common.update')" @click="isSeoOpen = false" />
      </template>
    </LazyBaseResponsiveModal>
  </UForm>
</template>
