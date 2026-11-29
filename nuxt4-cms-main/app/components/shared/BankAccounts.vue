<script setup lang="ts">
import Sortable from 'sortablejs'
const appConfig = useAppConfig()
const props = defineProps<{
  modelValue?: Common.IBankAccount[]
}>()
const toast = useToast()
const { t } = useI18n()
const emit = defineEmits<{
  (e: 'update:modelValue', value: Common.IBankAccount[]): void
}>()

const bankAccounts = computed({
  get: () => [...(props.modelValue || [])].sort((a, b) => (a.sort || 0) - (b.sort || 0)),
  set: (value) => emit('update:modelValue', value)
})

const dragEl = ref<HTMLElement | null>(null)
const sortableInstance = ref<Sortable | null>(null)

const initSortable = () => {
  if (sortableInstance.value || !dragEl.value) return

  sortableInstance.value = new Sortable(dragEl.value, {
    handle: '.drag-handle',
    animation: 200,
    ghostClass: 'opacity-50',
    forceFallback: true,
    onUpdate: (evt) => {
      const { oldIndex, newIndex } = evt
      if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return

      const updated = [...bankAccounts.value]
      const [movedItem] = updated.splice(oldIndex, 1)
      updated.splice(newIndex, 0, movedItem)

      // Update sort order
      updated.forEach((bank, i) => {
        bank.sort = i
      })

      emit('update:modelValue', updated)
    }
  })
}

const destroySortable = () => {
  sortableInstance.value?.destroy()
  sortableInstance.value = null
}

watch(dragEl, (newVal) => {
  if (newVal) {
    setTimeout(initSortable, 100)
  } else {
    destroySortable()
  }
})

// Also watch length to re-init if items are added to an empty list
watch(() => bankAccounts.value.length, (newLen) => {
  if (newLen > 0) {
    setTimeout(initSortable, 100)
  }
})

onUnmounted(destroySortable)

// Modal & Form State
const isModalOpen = ref(false)
const isConfirmOpen = ref(false)
const indexToRemove = ref<number | null>(null)
const editingIndex = ref(-1)
const initialBankState: Common.IBankAccount = {
  bankName: '',
  number: '',
  owner: '',
  qrCode: undefined,
  isActive: true,
  isDefault: false,
  sort: 0
}
const currentBank = reactive<Common.IBankAccount>({ ...initialBankState })
const previewFile = ref<Cloudinary.IFileAttach | null>(null)
const isPreviewOpen = ref(false)
const onPreview = (file: any) => {
  if (!file) return
  // If it's a string, wrap it in an object for the preview component
  previewFile.value = typeof file === 'string' ? { url: file } : file
  isPreviewOpen.value = true
}
const onUpdateQrCode = (file: any) => {
  if (!file) {
    currentBank.qrCode = undefined
    return
  }

  const isStringMode = appConfig.system?.image_storage_mode === 'string'
  const url = getImage(file)

  if (isStringMode) {
    currentBank.qrCode = url
  } else {
    // If it's already an object and we are in object mode, keep it or update it
    currentBank.qrCode = typeof file === 'object' ? {
      display_name: file.display_name || file.filename || '',
      public_id: file.public_id,
      format: file.format,
      url: url
    } : { url } // Fallback for string input in object mode
  }
}
const onShare = async (bank: Common.IBankAccount) => {
  const text = `${t('company.bank_name')}: ${bank.bankName}\n${t('company.bank_number')}: ${bank.number}\n${t('company.bank_owner')}: ${bank.owner}`

  if (navigator.share) {
    try {
      const shareData: ShareData = {
        title: t('common.bank_account'),
        text: text
      }

      // Try to include QR Code if exists
      const qrUrl = getQrUrl(bank.qrCode)
      if (qrUrl) {
        try {
          const response = await fetch(qrUrl)
          const blob = await response.blob()
          const file = new File([blob], 'bank_qr.png', { type: blob.type })

          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            shareData.files = [file]
          } else {
            // Fallback: Add link to text if file share not supported
            shareData.text += `\nQR Link: ${qrUrl}`
          }
        } catch (imageErr) {
          console.error('Failed to fetch/process QR image for sharing', imageErr)
          shareData.text += `\nQR Link: ${qrUrl}`
        }
      }

      await navigator.share(shareData)
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.error(err)
        copyToClipboard(text)
      }
    }
  } else {
    copyToClipboard(text)
  }
}
const copyToClipboard = (text: string) => {
  if (!text) return
  navigator.clipboard.writeText(text)
  toast.add({ title: t('common.success'), description: t('common.copied') || 'Copied', color: 'success' })
}
const onAdd = () => {
  editingIndex.value = -1
  // Reset state with defaults
  Object.assign(currentBank, JSON.parse(JSON.stringify(initialBankState)))
  isModalOpen.value = true
}
const onEdit = (index: number) => {
  editingIndex.value = index
  const existingData = bankAccounts.value[index]
  Object.assign(currentBank, JSON.parse(JSON.stringify(initialBankState)))
  Object.assign(currentBank, JSON.parse(JSON.stringify(existingData)))
  isModalOpen.value = true
}
const onSave = () => {
  if (!currentBank.bankName || !currentBank.number || !currentBank.owner) {
    toast.add({ title: t('common.error'), description: t('error.required') || 'Please fill all fields', color: 'error' })
    return
  }

  // Ensure QR code is normalized one last time before saving
  if (currentBank.qrCode) {
    onUpdateQrCode(currentBank.qrCode)
  }

  let updated = [...bankAccounts.value]
  const newBankData = JSON.parse(JSON.stringify(currentBank))

  // Handle isDefault logic: only one can be default
  if (newBankData.isDefault) {
    updated = updated.map(bank => ({ ...bank, isDefault: false }))
  }

  if (editingIndex.value > -1) {
    updated[editingIndex.value] = newBankData
  } else {
    // If it's the first bank account, or none is default, make it default if selected or if none exists
    if (!updated.some(b => b.isDefault) && updated.length === 0) {
      newBankData.isDefault = true
    }
    // Set sort for new item
    newBankData.sort = updated.length
    updated.push(newBankData)
  }
  emit('update:modelValue', updated)
  isModalOpen.value = false
}
const onShowRemoveModal = (index: number) => {
  indexToRemove.value = index
  isConfirmOpen.value = true
}
const getQrUrl = (qrCode: any) => getImage(qrCode)

const removeBankAccount = () => {
  if (indexToRemove.value === null) return
  const index = indexToRemove.value
  const updated = [...bankAccounts.value]
  updated.splice(index, 1)
  emit('update:modelValue', updated)
  isConfirmOpen.value = false
  indexToRemove.value = null
}
</script>

<template>
  <UCard class="space-y-2" :ui="{ body: 'p-3 sm:p-3' }">
    <template #header>
      <div class="flex justify-between items-center">
        <h3 class="text-lg font-semibold">{{ $t('common.bank_account') }}</h3>
        <UButton icon="i-lucide-plus" variant="soft" @click="onAdd">
          {{ $t('common.add_new') }}
        </UButton>
      </div>
    </template>
    <UEmpty v-if="bankAccounts.length === 0" icon="i-lucide-credit-card" :title="$t('common.no_data')"
      :description="$t('common.no_bank_accounts')" :ui="{ root: 'ring-0 p-2 sm:p-3 lg:p-3' }" :actions="[
        {
          icon: 'i-lucide-refresh-cw',
          label: $t('common.refresh'),
          color: 'neutral',
          variant: 'subtle'
        }
      ]" />
    <UScrollArea class="max-h-80 w-full pr-2" v-if="bankAccounts.length > 0">
      <div ref="dragEl" class="space-y-3 p-1">
        <UCard v-for="(bank, index) in bankAccounts" :key="`${bank.bankName}-${bank.number}`"
          :ui="{ body: 'flex items-start gap-3 p-3 sm:items-center sm:gap-4 sm:p-2' }">
          <UButton icon="i-lucide-grip-vertical" variant="ghost" color="neutral"
            class="drag-handle cursor-move -ml-1" />
          <!-- QR Preview -->
          <div v-if="getQrUrl(bank.qrCode)" class="shrink-0 cursor-pointer" @click="onPreview(bank.qrCode)">
            <NuxtImg :src="getQrUrl(bank.qrCode)" width="128" height="128"
              class="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-md border border-gray-100 dark:border-gray-800" />
          </div>
          <div v-else
            class="shrink-0 w-14 h-14 sm:w-16 sm:h-16 bg-gray-50 dark:bg-gray-800/50 rounded-md flex items-center justify-center text-gray-400 border border-dashed border-gray-200 dark:border-gray-700">
            <UIcon name="i-lucide-qr-code" class="w-6 h-6 sm:w-8 sm:h-8" />
          </div>

          <!-- Info -->
          <div class="flex-1 min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="font-bold text-gray-900 dark:text-white truncate max-w-[150px] sm:max-w-none">
                {{ bank.bankName }}
              </span>
              <div class="flex gap-1 shrink-0">
                <UBadge v-if="bank.isDefault" size="xs" variant="subtle" color="primary">
                  {{ $t('common.default') }}
                </UBadge>
                <UBadge v-if="!bank.isActive" size="xs" variant="subtle" color="neutral">
                  {{ $t('common.inactive') }}
                </UBadge>
              </div>
            </div>

            <div class="flex flex-col gap-0.5 sm:gap-1">
              <div class="text-xs sm:text-sm flex items-center gap-2 text-gray-600 dark:text-gray-400 group">
                <UIcon name="i-lucide-credit-card" class="w-3.5 h-3.5 shrink-0" />
                <span class="font-mono font-medium truncate select-all">{{ bank.number }}</span>
                <UButton color="neutral" variant="link" icon="i-lucide-copy" size="xs"
                  class="p-0 h-auto opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline-flex"
                  @click="copyToClipboard(bank.number)" />
              </div>
              <div class="text-xs sm:text-sm flex items-center gap-2 text-gray-500 dark:text-gray-400 group">
                <UIcon name="i-lucide-user" class="w-3.5 h-3.5 shrink-0" />
                <span class="truncate uppercase text-[10px] sm:text-xs font-semibold">{{ bank.owner }}</span>
                <UButton color="neutral" variant="link" icon="i-lucide-copy" size="xs"
                  class="p-0 h-auto opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline-flex"
                  @click="copyToClipboard(bank.owner)" />
              </div>
            </div>
          </div>

          <!-- Actions -->
          <UDropdownMenu :items="[[
            { label: $t('common.share'), icon: 'i-lucide-share-2', onSelect: () => onShare(bank) },
            { label: $t('common.edit'), icon: 'i-lucide-edit-2', onSelect: () => onEdit(index) },
            { label: $t('common.remove'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => onShowRemoveModal(index) }
          ]]" :ui="{ content: 'w-32' }">
            <UButton color="neutral" variant="ghost" icon="i-lucide-more-vertical" size="sm" />
          </UDropdownMenu>
        </UCard>
      </div>
    </UScrollArea>
  </UCard>
  <!-- Edit/Create Modal -->
  <LazyBaseResponsiveModal v-if="isModalOpen" v-model:open="isModalOpen" :close="false"
    :title="editingIndex > -1 ? $t('common.edit') : $t('common.add_new')">
    <template #body>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 p-4">
        <!-- Left Column: QR Code -->
        <MediaGallery :model-value="currentBank.qrCode" folder="bank-qr" size="200" :multiple="false" accept="image/*"
          @update:model-value="onUpdateQrCode" :descriptionText="$t('common.qr_code')" />
        <!-- Right Column: Info -->
        <div class="md:col-span-1 space-y-4">
          <UFormField :label="$t('company.bank_name')" required :hint="`${currentBank.bankName?.length || 0}/100`"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="currentBank.bankName" class="w-full" :maxlength="100" aria-describedby="character-count"
              :ui="{ trailing: 'pointer-events-none' }" v-format-text:first />
          </UFormField>
          <UFormField :label="$t('company.bank_number')" required :hint="`${currentBank.number?.length || 0}/50`"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="currentBank.number" class="w-full" :maxlength="50" aria-describedby="character-count"
              :ui="{ trailing: 'pointer-events-none' }" v-format-text />
          </UFormField>
          <UFormField :label="$t('company.bank_owner')" required :hint="`${currentBank.owner?.length || 0}/100`"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="currentBank.owner" class="w-full" :maxlength="100" aria-describedby="character-count"
              :ui="{ trailing: 'pointer-events-none' }" v-format-text:words />
          </UFormField>
          <div class="flex flex-col gap-4 mt-2">
            <div class="flex items-center justify-between">
              <span class="text-sm font-medium">{{ $t('common.active') }}</span>
              <USwitch v-model="currentBank.isActive" />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-sm font-medium">{{ $t('common.default') }}</span>
              <USwitch v-model="currentBank.isDefault" />
            </div>
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="ghost" @click="isModalOpen = false">{{ $t('common.cancel') }}</UButton>
      <UButton color="primary" variant="soft" @click="onSave">
        {{ editingIndex > -1 ? $t('common.update') : $t('common.create') }}
      </UButton>
    </template>
  </LazyBaseResponsiveModal>
  <!-- Image Preview -->
  <LazyMediaImagePreview v-if="previewFile" :file="previewFile" v-model:open="isPreviewOpen" />
  <LazyBaseConfirmModal v-model="isConfirmOpen" :title="$t('confirm.delete_title')"
    :description="$t('confirm.delete_desc')" color="error" icon="i-lucide-trash-2" :confirm-label="$t('confirm.accept')"
    :cancel-label="$t('common.cancel')" @confirm="removeBankAccount" />
</template>
