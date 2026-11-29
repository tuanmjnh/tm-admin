<script setup lang="ts">
const props = defineProps<{
  modelValue?: Models.ISource | null
  loading?: boolean
}>()

const emit = defineEmits(['update:modelValue'])

const { t } = useI18n()
const { getLocalizedValue } = useContentLocale()
const { fetchOptions } = useSystemData()

const commonSources = ref<{ name: string, url: string, license: string }[]>([])

onMounted(async () => {
  const options = await fetchOptions('content_source')
  commonSources.value = options.map((opt: any) => ({
    name: getLocalizedValue(opt.title) || opt.code,
    url: opt.meta?.url || '',
    license: opt.meta?.license || ''
  }))
})

const localData = ref<Models.ISource>(props.modelValue ? { ...props.modelValue } : { name: '', url: '', license: '' })
const tempData = ref<Models.ISource>({ name: '', url: '', license: '' })
const isOpen = ref(false)
const isConfirmOpen = ref(false)

watch(() => props.modelValue, (val) => {
  if (val) {
    localData.value = { ...val }
  } else {
    localData.value = { name: '', url: '', license: '' }
  }
}, { deep: true })

const update = () => {
  if (!localData.value.name && !localData.value.url && !localData.value.license) {
    emit('update:modelValue', null)
  } else {
    emit('update:modelValue', { ...localData.value })
  }
}

const selectCommonSource = (item: any) => {
  localData.value = { ...item }
  update()
}

const removeSource = () => {
  localData.value = { name: '', url: '', license: '' }
  isConfirmOpen.value = false
  update()
}

const openModal = () => {
  tempData.value = { ...localData.value }
  isOpen.value = true
}

const saveSource = () => {
  localData.value = { ...tempData.value }
  isOpen.value = false
  update()
}
</script>

<template>
  <div class="space-y-3 p-3 border border-gray-200 dark:border-gray-800 rounded-lg bg-gray-50/50 dark:bg-gray-900/50">
    <div class="flex items-center justify-between mb-1">
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-share-2" class="w-4 h-4 text-gray-500" />
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('common.source_info') || 'Source Information' }}
        </span>
      </div>

      <UDropdownMenu v-if="commonSources.length > 0"
        :items="[commonSources.map(s => ({ label: s.name, onSelect: () => selectCommonSource(s) }))]"
        :ui="{ content: 'w-48' }">
        <UButton color="neutral" variant="ghost" icon="i-lucide-list" size="xs">
          {{ t('common.reference') || 'Reference' }}
        </UButton>
      </UDropdownMenu>
    </div>

    <!-- UI State -->
    <div v-if="localData.name || localData.url || localData.license"
      class="p-2 border border-blue-100 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-900/10 rounded-lg flex items-center justify-between gap-3">
      <div class="flex-1 min-w-0">
        <div class="text-sm font-semibold truncate text-gray-800 dark:text-gray-200">
          {{ localData.name || t('common.source_info') }}
        </div>
        <div class="text-xs text-gray-500 truncate mt-0.5">
          {{ localData.url || localData.license || t('common.no_url') }}
        </div>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <UTooltip :text="t('common.edit')">
          <UButton color="primary" variant="ghost" icon="i-lucide-edit-2" size="sm" @click="openModal" />
        </UTooltip>
        <UTooltip :text="t('common.remove')">
          <UButton color="error" variant="ghost" icon="i-lucide-trash-2" size="sm" @click="isConfirmOpen = true" />
        </UTooltip>
      </div>
    </div>
    <div v-else class="flex justify-center">
      <UButton color="neutral" variant="soft" icon="i-lucide-plus" class="w-full justify-center" @click="openModal">
        {{ t('common.add') }} {{ t('common.source_info') || 'Source' }}
      </UButton>
    </div>

    <!-- Modal Form -->
    <LazyBaseResponsiveModal v-if="isOpen" v-model:open="isOpen" :close="false"
      :title="t('common.source_info') || 'Source Information'">
      <template #body>
        <div class="space-y-4">
          <div class="grid grid-cols-1 gap-4">
            <UFormField :label="t('common.source_name')" :hint="`${tempData.name?.length || 0}/100`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="tempData.name" :maxlength="100" autofocus
                :placeholder="t('common.source_name_placeholder') || 'e.g. VnExpress'" class="w-full" />
            </UFormField>

            <UFormField :label="t('common.url')" :hint="`${tempData.url?.length || 0}/255`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="tempData.url" :maxlength="255"
                :placeholder="t('common.source_url_placeholder') || 'https://...'" class="w-full" />
            </UFormField>

            <UFormField :label="t('common.license') || 'License'" :hint="`${tempData.license?.length || 0}/150`"
              :ui="{ hint: 'text-[9px]' }">
              <UInput v-model="tempData.license" :maxlength="150"
                :placeholder="t('common.license_placeholder') || 'e.g. CC BY 4.0'" class="w-full" />
            </UFormField>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex items-center gap-2 justify-end w-full">
          <UTooltip :text="t('common.cancel')">
            <UButton color="neutral" variant="ghost" :label="t('common.cancel')" @click="isOpen = false" />
          </UTooltip>
          <UTooltip :text="t('common.update')">
            <UButton type="button" variant="soft" :label="t('common.update')" @click="saveSource" />
          </UTooltip>
        </div>
      </template>
    </LazyBaseResponsiveModal>
    <!-- Confirm Remove Modal -->
    <LazyBaseConfirmModal v-if="isConfirmOpen" v-model="isConfirmOpen" color="error" :title="t('confirm.title')"
      :description="t('confirm.delete_desc')" :confirm-label="t('common.remove')" :cancel-label="t('common.cancel')"
      @confirm="removeSource" />
  </div>
</template>
