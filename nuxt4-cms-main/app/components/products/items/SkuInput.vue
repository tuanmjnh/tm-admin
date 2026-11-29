<script setup lang="ts">
const props = defineProps<{
  modelValue?: string
  required?: boolean
  isEdit?: boolean
  itemId?: string
  state?: any
  mainSku?: string
  attributes?: { k: string, v: any }[]
}>()

const emit = defineEmits(['update:modelValue'])

const { systemConfig } = useSystemConfig()
const { validateField, generateSku } = useAdminItem()
const sku = useVModel(props, 'modelValue', emit)

const isQrOpen = ref(false)
const localError = ref<string | null>(null)

// Robust Boolean check for the config
const allowEditAfterSave = computed(() => {
  const value = systemConfig.value?.allow_sku_edit_after_save
  return String(value) === 'true'
})
const isDisabled = computed(() => Boolean(props.isEdit) && !allowEditAfterSave.value)

const onBlur = async () => {
  if (!sku.value) {
    localError.value = null
    return
  }
  // We pass itemId to exclude the current record from the check
  // We pass state to check for internal collisions (e.g. duplicating a variant SKU in the main field)
  localError.value = await validateField('sku', sku.value, { _id: props.itemId }, props.state)
}

const openModal = () => {
  if (!sku.value) return
  isQrOpen.value = true
}
</script>

<template>
  <div>
    <UFormField :label="$t('products.sku')" name="sku" :required="required" :hint="`${sku?.length || 0}/50`"
      :error="localError" :ui="{ hint: 'text-[9px]' }"
      :description="isDisabled ? $t('products.sku_readonly_help') : ''">
      <UInput v-model="sku" class="w-full font-mono" icon="i-lucide-barcode" v-format-text :ui="{ trailing: 'pe-0' }"
        :disabled="isDisabled" @blur="onBlur">
        <template #trailing>
          <div class="flex items-center gap-0.5">
            <UTooltip :text="$t('products.sku_qrcode')" v-if="sku">
              <UButton color="neutral" variant="link" icon="i-lucide-qr-code" :padded="false" @click="openModal" />
            </UTooltip>
            <UTooltip :text="$t('common.generate')">
              <UButton color="neutral" variant="link" icon="i-lucide-wand-2" :padded="false" :disabled="isDisabled"
                @click="sku = generateSku(mainSku, attributes)" />
            </UTooltip>
          </div>
        </template>
      </UInput>
    </UFormField>

    <LazyUModal v-if="isQrOpen" v-model:open="isQrOpen" :title="$t('products.sku_qrcode')">
      <template #body>
        <div class="flex flex-col items-center justify-center space-y-4">
          <div class="bg-white p-2 rounded-lg border">
            <LazyCodeQrcodeGenerator :value="sku || ''" :size="200" :options="{ quietZone: 10 }" />
          </div>
          <p class="font-mono text-xs text-gray-500 max-w-[250px] break-all text-center">{{ sku }}</p>
        </div>
      </template>
    </LazyUModal>
  </div>
</template>
