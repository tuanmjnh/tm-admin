<script setup lang="ts">
const { t } = useI18n()
const props = defineProps<{
  modelValue: any
  tags?: any[]
  isEdit?: boolean
}>()
const emit = defineEmits(['update:modelValue', 'create-tag'])
const { getLocalizedValue } = useContentLocale()
const { getCurrencySymbol } = useCurrency()
const { localeWebsiteUrl } = useWebsite()
const isOptionsOpen = ref(false)
const isShippingOpen = ref(false)
const isPricingOpen = ref(false)
const isInventoryOpen = ref(false)
const isSerialsOpen = ref(false)
const { addLocalKeyword } = useAdminKeyword()
const { systemConfig } = useSystemConfig()
const form = useVModel(props, 'modelValue', emit)

const urlPreview = computed(() => {
  const path = getLocalizedValue(form.value.fullPath) || getLocalizedValue(form.value.slug)
  return path ? localeWebsiteUrl(path) : ''
})

// Calculate profit margin
const profitMargin = computed(() => {
  if (!form.value.basePrice || !form.value.salePrice) return null
  const base = Number(form.value.basePrice)
  const sale = Number(form.value.salePrice)
  if (sale <= 0) return null
  const margin = ((sale - base) / sale) * 100
  return margin.toFixed(1) + '%'
})

const imeiInput = computed({
  get: () => Array.isArray(form.value.imeiItems) ? form.value.imeiItems.join('\n') : '',
  set: (val) => {
    form.value.imeiItems = val.split('\n').map((s: string) => s.trim()).filter((s: string) => s !== '')
  }
})
// IMEI Generator
const generateImei = () => {
  const code = form.value.sku ? form.value.sku.toUpperCase() : 'PROD'
  const date = new Date()
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = String(date.getFullYear()).slice(-2)
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()

  const imei = `${code}-${day}${month}${year}-${rand}`

  if (!Array.isArray(form.value.imeiItems)) form.value.imeiItems = []
  form.value.imeiItems.push(imei)
}

const systemData = useSystemData()
const uomList = computed(() => systemData.getOptionsList('uom'))
const displayFlagOptions = computed(() => systemData.getOptionsList('item_display_flag'))
const uomSelected = ref<Models.SystemData | null>(null)
const uomOptions = computed(() => {
  return [
    { code: undefined, label: t('common.none') },
    ...uomList.value.map(u => ({
      code: u.code,
      label: getLocalizedValue(u.title)
    }))
  ]
})

const displayFlagItems = computed(() => {
  return displayFlagOptions.value.map(opt => ({
    label: getLocalizedValue(opt.title),
    value: opt.code
  }))
})

const onUomChange = (value: string | undefined) => {
  uomSelected.value = uomList.value.find(u => u.code === value) || null
}

// Watch uomList to set initial uomSelected if form.uom exists
watch([uomList, () => form.value.uom], ([list, uomCode]) => {
  if (list.length > 0) {
    uomSelected.value = list.find(u => u.code === uomCode) || null
  }
}, { immediate: true })

onMounted(async () => {
  await Promise.all([
    systemData.fetchOptions('uom'),
    systemData.fetchOptions('item_display_flag')
  ])
})
</script>

<template>
  <div class="space-y-6">
    <UCard>
      <template #header>
        <h3 class="font-bold">{{ $t('common.general_info') }}</h3>
      </template>
      <div class="space-y-4">
        <LazySharedLanguageSelector />
        <!-- Product Type -->
        <div class="grid grid-cols-2 gap-4">
          <UFormField :label="$t('products.type')" name="type">
            <USelect v-model="form.type" :items="[
              { value: 'simple', label: $t('products.simple_product') },
              { value: 'variable', label: $t('products.variable_product') }
            ]" class="w-full" />
          </UFormField>
          <!-- UOM -->
          <UFormField :label="$t('products.uom') || 'UOM'" name="uom">
            <USelectMenu v-model="form.uom" :items="uomOptions" value-key="code" label-key="label" class="w-full"
              searchable :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
              @update:modelValue="onUomChange">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
        </div>
        <!-- <UFormField :label="$t('products.type')" name="type">
          <URadioGroup v-model="form.type" orientation="horizontal" variant="list" :items="[
            { value: 'simple', label: $t('products.simple_product') },
            { value: 'variable', label: $t('products.variable_product') }
          ]" />
        </UFormField> -->

        <!-- Status -->
        <UFormField v-if="urlPreview" :label="$t('common.preview_url') || 'Link Preview'">
          <div
            class="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700">
            <div class="text-[10px] font-mono truncate flex-1 text-gray-500 italic">
              {{ urlPreview }}
            </div>
            <UButton :to="urlPreview" target="_blank" variant="ghost" color="neutral" size="xs"
              icon="i-lucide-external-link" square />
          </div>
          <template #help v-if="!form._id">
            <span class="text-[10px] italic">{{ t('content.url_generated_on_save', 'Finalized after save.') }}</span>
          </template>
        </UFormField>

        <UFormField :label="$t('common.status')">
          <USelect v-model="form.status" :items="[
            { label: $t('status.draft'), value: 'draft' },
            { label: $t('status.published'), value: 'published' },
            { label: $t('status.scheduled'), value: 'scheduled' },
            { label: $t('status.archived'), value: 'archived' }
          ]" class="w-full" />
        </UFormField>

        <!-- Active Toggle -->
        <div
          class="flex items-center justify-between p-3 border rounded-lg border-gray-300 bg-gray-100/50 dark:bg-gray-800/50">
          <div class="text-sm font-medium">
            {{ $t('common.active') }} <span class="block text-xs font-normal text-gray-500">
              {{ $t('products.visible_desc') }}
            </span>
          </div>
          <USwitch v-model="form.isActive" />
        </div>

        <USeparator class="my-4" />

        <!-- SKU -->
        <LazyProductsItemsSkuInput v-model="form.sku" required :is-edit="isEdit" :item-id="form._id"
          :state="{ variants: form.variants }" />

        <!-- Categories -->
        <UFormField :label="$t('categories.product')" name="categories">
          <LazySharedCategoryHeTree v-model="form.categories" multiple type="product" show-create show-edit
            :placeholder="$t('categories.product')" />
        </UFormField>

        <UFormField :label="$t('tags.title')" name="tags">
          <LazyKeywordsInput v-model="form.tags" type="tag" scope="item" class="w-full"
            @create="(k: any) => addLocalKeyword(k, 'tag', 'item')" />
        </UFormField>

        <!-- <UTooltip :text="$t('attributes.description')"> -->
        <!-- Attributes -->
        <UFormField :label="$t('common.attributes')" name="attributes">
          <LazyAttributesInput v-model="form.attributes" type="item" use-slideover scrollable />
        </UFormField>
        <!-- </UTooltip> -->
        <!-- <UTooltip v-if="form.type === 'variable'" :text="$t('products.configure_options')"> -->
        <UButton v-if="form.type === 'variable'" block icon="i-lucide-settings-2" variant="outline" color="neutral"
          :label="$t('products.configure_options')" @click="isOptionsOpen = true">
          <template #trailing>
            <UBadge v-if="form.variants?.length" variant="subtle" size="sm">{{ form.variants.length }}</UBadge>
          </template>
        </UButton>
        <!-- </UTooltip> -->
        <UButton v-if="form.type === 'variable'" block icon="i-lucide-dollar-sign" variant="subtle" color="neutral"
          :label="$t('products.pricing_product')" @click="isPricingOpen = true">
          <template #trailing>
            <UBadge v-if="form.prices?.length" variant="subtle" size="sm">{{ form.prices.length }}</UBadge>
          </template>
        </UButton>
      </div>
    </UCard>

    <!-- Inventory (Only for Simple) -->
    <UCard v-if="form.type === 'simple'">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-bold">{{ $t('products.pricing_inventory') }}</h3>
          <UIcon name="i-lucide-package" />
        </div>
      </template>

      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <!-- Barcode -->
          <LazyInputsBarcode v-model="form.barcode" :item-id="form._id" :state="{ variants: form.variants }" />
          <!-- QR Code -->
          <LazyInputsQrCode v-model="form.qrCode" :item="form" />
        </div>

        <!-- IMEI / Serial -->
        <div class="space-y-2">
          <UCheckbox v-model="form.hasImei" :label="$t('products.has_imei')" :description="$t('products.imei_help')" />
          <div v-if="form.hasImei && form._id" class="pt-1">
            <UButton block size="sm" color="neutral" variant="soft" icon="i-lucide-list" @click="isSerialsOpen = true">
              {{ $t('products.view_serials', 'View Serial Numbers') }}
              <template #trailing>
                <UIcon name="i-lucide-chevron-right" class="w-4 h-4 ml-auto" />
              </template>
            </UButton>
          </div>
          <div v-else-if="form.hasImei && !form._id"
            class="text-[10px] text-gray-400 italic p-2 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
            {{ t('products.serials_after_create', 'Serial numbers can be managed after product is created.') }}
          </div>
        </div>

        <USeparator />

        <!-- Pricing -->
        <div class="grid grid-cols-2 gap-4">
          <UFormField :label="$t('products.regular_price')" name="basePrice" required :hint="getCurrencySymbol()">
            <UInputNumber v-model="form.basePrice" :min="0" class="w-full" />
            <!-- <span class="absolute right-2 top-[-12px] -translate-y-1/2 text-gray-400">{{ getCurrencySymbol() }}</span> -->
          </UFormField>

          <UFormField :label="$t('products.sale_price')" name="salePrice" :hint="getCurrencySymbol()">
            <UInputNumber v-model="form.salePrice" :min="0" class="w-full" />
            <!-- <span class="absolute right-2 top-[-12px] -translate-y-1/2 text-gray-400">{{ getCurrencySymbol() }}</span> -->
          </UFormField>

          <UFormField :label="$t('products.last_import_price')" name="lastImportPrice" class="col-span-2"
            :description="$t('products.last_import_price_help')" :hint="getCurrencySymbol()">
            <!-- Allow manual import price if configured -->
            <UInputNumber v-if="systemConfig?.allow_manual_import_price" v-model="form.lastImportPrice" :min="0"
              class="w-full" />
            <!-- <template #trailing>
                {{ getCurrencySymbol() }}
              </template> -->
            <!-- </UInputNumber> -->
            <!-- Otherwise lock it -->
            <UInputNumber v-else :value="$n(form.lastImportPrice)" disabled class="w-full"
              :ui="{ base: 'disabled:bg-gray-100/50 dark:disabled:bg-gray-800/50 font-mono font-bold text-orange-500' }" />
            <!-- <template #trailing>
                {{ getCurrencySymbol() }}
              </template> -->
            <!-- </UInput> -->
          </UFormField>
        </div>

        <!-- Additional Pricing Button -->
        <UButton block icon="i-lucide-dollar-sign" variant="subtle" color="neutral"
          :label="$t('products.pricing_product')" @click="isPricingOpen = true">
          <template #trailing>
            <UBadge v-if="form.prices?.length" variant="subtle" size="sm">{{ form.prices.length }}</UBadge>
          </template>
        </UButton>

        <div v-if="profitMargin"
          class="text-xs text-gray-500 flex items-center gap-1 bg-gray-50 dark:bg-gray-800 p-2 rounded">
          <UIcon name="i-lucide-info" class="w-4 h-4" />
          {{ $t('products.profit_margin') }}: <span class="font-bold text-green-600">{{ profitMargin }}</span>
        </div>

        <!-- Stock (Simple) -->
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <UFormField :label="$t('products.stock_quantity')" name="stock"
              :class="[systemConfig?.allow_edit_stock === false ? 'col-span-2' : '']"
              :hint="getLocalizedValue(uomSelected?.title)">
              <div class="flex gap-2">
                <UInputNumber v-if="form.manageStock || systemConfig?.allow_edit_stock === false" v-model="form.stock"
                  disabled class="flex-1"
                  :ui="{ base: 'disabled:cursor-not-allowed disabled:bg-gray-100 dark:disabled:bg-gray-800' }" />
                <UInputNumber v-else v-model="form.stock" class="flex-1" />
                <UTooltip :text="$t('inventory.details')"
                  v-if="(form.manageStock || systemConfig?.allow_edit_stock === false) && form._id">
                  <UButton icon="i-lucide-warehouse" variant="soft" color="neutral" @click="isInventoryOpen = true" />
                </UTooltip>
              </div>
            </UFormField>
            <div v-if="systemConfig?.allow_edit_stock !== false" class="mt-7">
              <UCheckbox v-model="form.manageStock" :label="$t('products.manage_stock')" />
            </div>
          </div>
          <p v-if="form.manageStock || systemConfig?.allow_edit_stock === false" class="text-xs text-gray-500 italic">
            {{ $t('products.stock_readonly_help', 'Stock is managed automatically via inventory transactions.') }}
            <span v-if="systemConfig?.allow_edit_stock === false" class="text-orange-500 ml-1">
              {{ $t('products.manage_stock_forced', '(Enforced by system config)') }}
            </span>
          </p>
        </div>

        <USeparator />

        <UButton block color="neutral" variant="subtle" icon="i-lucide-truck" @click="isShippingOpen = true">
          {{ $t('products.shipping') }}
        </UButton>
      </div>
    </UCard>

    <!-- Display Settings -->
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-bold">{{ $t('common.display_settings', 'Display') }}</h3>
          <UIcon name="i-lucide-monitor-play" />
        </div>
      </template>

      <div class="space-y-4">
        <!-- Show on Home -->
        <div
          class="flex items-center justify-between p-3 border rounded-lg border-gray-100 bg-gray-50/50 dark:bg-gray-800/30 dark:border-white/5">
          <div class="text-xs font-bold uppercase tracking-wider text-gray-400">
            {{ $t('common.show_on_home', 'Show on Home') }}
          </div>
          <USwitch v-model="form.display.showOnHome" />
        </div>

        <!-- Priority -->
        <UFormField :label="$t('common.priority')"
          :description="$t('common.priority_desc') || 'Higher = pinned to top'">
          <UInputNumber v-model="form.display.priority" :min="0" class="w-full" />
        </UFormField>

        <!-- Flags -->
        <UFormField :label="$t('common.mark')" :description="$t('common.mark_desc') || 'Select status highlights'">
          <USelectMenu v-model="form.display.flags" multiple :items="displayFlagItems"
            :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" value-key="value"
            label-key="label" :placeholder="$t('common.select')" class="w-full">
            <template #empty>{{ $t('common.no_data') }}</template>
          </USelectMenu>
        </UFormField>
      </div>
    </UCard>

    <!-- Media & SEO Actions -->
    <LazyProductsItemsFormMediaSeo v-model:thumbnail="form.thumbnail" v-model:gallery="form.gallery"
      v-model:seo="form.seo" :target="form" />

    <!-- Modals -->
    <LazyBaseResponsiveModal v-model:open="isShippingOpen" :title="$t('products.shipping')"
      :description="$t('products.shipping_desc')" :ui="{ width: 'max-w-md' }">
      <template #body>
        <div class="space-y-4" v-if="form.shipping">
          <UFormField :label="$t('common.weight')" name="weight">
            <UInput v-model="form.shipping.weight" type="number" step="0.01" class="w-full">
              <template #trailing>kg</template>
            </UInput>
          </UFormField>

          <div class="grid grid-cols-3 gap-2">
            <UFormField :label="$t('common.length')" name="length">
              <UInput v-model="form.shipping.length" type="number" step="0.1" placeholder="L" class="w-full">
                <template #trailing>cm</template>
              </UInput>
            </UFormField>
            <UFormField :label="$t('common.width')" name="width">
              <UInput v-model="form.shipping.width" type="number" step="0.1" placeholder="W" class="w-full">
                <template #trailing>cm</template>
              </UInput>
            </UFormField>
            <UFormField :label="$t('common.height')" name="height">
              <UInput v-model="form.shipping.height" type="number" step="0.1" placeholder="H" class="w-full">
                <template #trailing>cm</template>
              </UInput>
            </UFormField>
          </div>
          <!-- <p class="text-xs text-center text-gray-500">{{ $t('common.dimensions_in_cm') }}</p> -->
        </div>
      </template>
    </LazyBaseResponsiveModal>

    <!-- Pricing Slideover -->
    <LazyBaseResponsiveSlideover v-model:open="isPricingOpen" :title="$t('products.pricing_product')"
      :description="$t('products.pricing_desc')" class="z-100"
      :ui="{ body: 'flex flex-col p-4', content: 'w-screen sm:max-w-md' }">
      <template #body>
        <LazyProductsItemsInputPricing v-model="form.prices" />
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Options Slideover -->
    <LazyBaseResponsiveSlideover v-model:open="isOptionsOpen" :title="$t('products.configure_options')"
      :description="form.title ? getLocalizedValue(form.title) : ''" :ui="{
        body: 'flex flex-col p-0 sm:p-0',
        content: 'w-screen sm:max-w-5xl'
      }">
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
          :main-gallery="form.gallery" :uom="uomOptions.find(o => o.code === form.uom)?.label || form.uom"
          :is-edit="isEdit" :item-id="form._id" :main-sku="form.sku" :main-barcode="form.barcode"
          @done="isOptionsOpen = false" />
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Inventory Modal -->
    <LazyBaseResponsiveSlideover v-if="isInventoryOpen" v-model:open="isInventoryOpen"
      :title="$t('inventory.stock_by_warehouse', 'Stock by Warehouse')"
      :ui="{ content: 'w-screen sm:max-w-2xl flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
      <template #body>
        <LazyInventoryStockItemDetails v-if="form._id" :item-id="form._id" />
      </template>
    </LazyBaseResponsiveSlideover>

    <!-- Serials Slideover -->
    <LazyBaseResponsiveSlideover v-if="isSerialsOpen" v-model:open="isSerialsOpen"
      :title="t('products.imei_serial', 'IMEI / Serial Numbers')" :description="getLocalizedValue(form.title)"
      :ui="{ content: 'w-screen sm:max-w-lg flex flex-col bg-white dark:bg-gray-900 shadow-xl' }">
      <template #body>
        <LazyProductsItemsSerialList :item-id="form._id" />
      </template>
    </LazyBaseResponsiveSlideover>
  </div>
</template>
