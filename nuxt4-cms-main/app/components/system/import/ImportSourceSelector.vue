<script setup lang="ts">
const props = defineProps<{
  isLoading?: boolean
  localPreviewData?: any[]
}>()

const importType = defineModel<'google' | 'paste' | 'csv' | 'json'>({ default: 'paste' })
const googleSheetUrl = defineModel<string>('googleSheetUrl', { default: '' })
const pastedText = defineModel<string>('pastedText', { default: '' })
const jsonData = defineModel<any[]>('jsonData', { default: () => [] })
const file = defineModel<File | null>('file', { default: null })

const emit = defineEmits<{
  (e: 'process-csv', file: File): void
  (e: 'process-json', data: any): void
}>()

const { t } = useI18n()
const fileInputRef = ref<HTMLInputElement | null>(null)
const jsonInputRef = ref<HTMLInputElement | null>(null)
const dragActive = ref(false)

const onFileChange = (e: Event) => {
  const input = e.target as HTMLInputElement
  if (input.files && input.files[0]) {
    emit('process-csv', input.files[0])
  }
}

const onJsonFileChange = async (e: Event) => {
  const input = e.target as HTMLInputElement
  if (input.files?.[0]) {
    try {
      const f = input.files[0]
      const text = await f.text()
      const data = JSON.parse(text)
      emit('process-json', data)
    } catch (error: any) {
      // Error handling should probably be in parent, but we can emit or use toast
    }
  }
}

const onDrop = (e: DragEvent) => {
  dragActive.value = false
  if (e.dataTransfer?.files && e.dataTransfer.files[0]) {
    emit('process-csv', e.dataTransfer.files[0])
  }
}

defineExpose({
  triggerCsvUpload: () => fileInputRef.value?.click(),
  triggerJsonUpload: () => jsonInputRef.value?.click()
})
</script>

<template>
  <div v-if="!localPreviewData?.length && !isLoading" class="flex-1 min-h-0 flex flex-col w-full">
    <!-- Hidden Inputs -->
    <input type="file" ref="fileInputRef" accept=".csv" class="hidden" @change="onFileChange">
    <input type="file" ref="jsonInputRef" accept=".json" class="hidden" @change="onJsonFileChange">

    <UTabs v-model="importType" :items="[
      { label: t('common.google_sheet'), value: 'google', icon: 'i-simple-icons-google' },
      { label: t('common.paste_data'), value: 'paste', icon: 'i-lucide-clipboard' },
      { label: t('common.csv_upload'), value: 'csv', icon: 'i-lucide-file-spreadsheet' },
      { label: t('common.json'), value: 'json', icon: 'i-lucide-file-json' }
    ]"
      :ui="{ list: 'px-4 sm:px-6 flex-nowrap overflow-x-auto scrollbar-hide shrink-0', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 overflow-hidden py-4 sm:py-6 px-4 sm:px-6 pb-12' }"
      class="flex-1 min-h-0 flex flex-col w-full">
      <template #content="{ item }">
        <div v-if="item.value === 'csv'" class="mt-4">
          <div v-if="!file"
            class="border-2 border-dashed rounded-xl p-10 text-center cursor-pointer border-gray-300 dark:border-gray-700 hover:border-primary-500 bg-gray-50/30 dark:bg-gray-800/10 transition-colors"
            @dragenter.prevent="dragActive = true" @dragleave.prevent="dragActive = false"
            @dragover.prevent="dragActive = true" @drop.prevent="onDrop" @click="() => fileInputRef?.click()">
            <div class="flex flex-col items-center gap-4">
              <div class="w-16 h-16 rounded-full bg-white dark:bg-gray-800 shadow-sm flex items-center justify-center">
                <UIcon name="i-lucide-upload-cloud" class="w-8 h-8 text-primary-500" />
              </div>
              <div>
                <p class="font-semibold text-lg">{{ t('common.click_to_upload') }}</p>
                <p class="text-xs text-gray-500 mt-1">{{ t('common.csv_upload_hint') || 'Support .csv files' }}</p>
              </div>
            </div>
          </div>
          <div v-else class="flex justify-end">
            <UAlert color="info" variant="soft" icon="i-lucide-file-check" class="max-w-md" :title="file.name">
              <template #description>
                <div class="flex items-center gap-4 mt-1">
                  <span class="text-xs opacity-70">{{ (file.size / 1024).toFixed(1) }} KB</span>
                </div>
              </template>
            </UAlert>
          </div>
        </div>

        <div v-else-if="item.value === 'google'" class="mt-4">
          <UInput v-model="googleSheetUrl" :placeholder="t('common.paste_sheet_url')" class="w-full" size="lg" />
        </div>

        <div v-else-if="item.value === 'paste'" class="mt-4 space-y-4">
          <UTextarea v-model="pastedText" :placeholder="t('common.paste_data_placeholder')" :rows="10" class="w-full" />
        </div>

        <div v-else-if="item.value === 'json'" class="flex-1 min-h-0 flex flex-col mt-4">
          <div class="flex items-center gap-3 mb-4 shrink-0">
            <UButton color="neutral" variant="soft" icon="i-lucide-upload" :label="t('common.click_to_upload')"
              @click="jsonInputRef?.click()" />
            <span class="text-xs text-gray-400 italic">
              ({{ t('common.or') }} {{ t('common.paste_json_data') }})
            </span>
          </div>
          <LazyInputsJsonEditor v-model="jsonData" mode="text" class="flex-1 min-h-0" />
        </div>
      </template>
    </UTabs>
  </div>
</template>
