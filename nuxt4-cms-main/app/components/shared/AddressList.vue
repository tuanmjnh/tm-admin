<script setup lang="ts">
import { type AddressSchemaInput, createAddressSchema } from '~~/shared/schemas/common'
import type { FormSubmitEvent } from '@nuxt/ui'
import Sortable from 'sortablejs'
const props = defineProps<{
  modelValue?: Common.IAddress[],
  titles?: { label: string, value: string }[],
  class?: string
}>()

const defaultTitles = computed(() => [
  { label: t('label.home'), value: 'home' },
  { label: t('label.office'), value: 'office' },
  { label: t('label.other'), value: 'other' }
])

const addressTitles = computed(() => props.titles || defaultTitles.value)

const getAddressLabel = (value: string) => {
  return addressTitles.value.find(t => t.value === value)?.label || value
}
const emit = defineEmits(['update:modelValue'])
const formRef = ref()
const isOpen = ref(false)
const selectedIndex = ref<number>(-1)
const showRemoveModal = ref(false)
const editingIndex = ref<number | null>(null)

const addresses = computed({
  get: () => [...(props.modelValue || [])].sort((a, b) => (a.sort || 0) - (b.sort || 0)),
  set: (val) => emit('update:modelValue', val)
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

      const updated = [...addresses.value]
      const [movedItem] = updated.splice(oldIndex, 1)
      updated.splice(newIndex, 0, movedItem)

      // Update sort order
      updated.forEach((addr, i) => {
        addr.sort = i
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

// Also watch address length to re-init if items are added to an empty list
watch(() => addresses.value.length, (newLen) => {
  if (newLen > 0) {
    setTimeout(initSortable, 100)
  }
})

onUnmounted(destroySortable)
const toast = useToast()
const { t } = useI18n()
const addressSchema = createAddressSchema(t)
const state = reactive<AddressSchemaInput>({
  title: '',
  recipientName: '',
  phone: '',
  street: '',
  ward: '',
  // district: '',
  city: '',
  country: 'Vietnam',
  isDefault: false,
  sort: 0
})
const resetState = () => {
  state.title = ''
  state.recipientName = ''
  state.phone = ''
  state.street = ''
  state.ward = ''
  // state.district = ''
  state.city = ''
  state.country = 'Vietnam'
  state.isDefault = false
  state.sort = 0
}
const openModal = (index: number = -1) => {
  editingIndex.value = index
  if (index > -1 && addresses.value[index]) {
    const addr = addresses.value[index]
    state.title = addr.title || ''
    state.recipientName = addr.recipientName || ''
    state.phone = addr.phone || ''
    state.street = addr.street || ''
    state.ward = addr.ward || ''
    // state.district = addr.district || ''
    state.city = addr.city || ''
    state.country = addr.country || 'Vietnam'
    state.isDefault = addr.isDefault || false
    state.sort = addr.sort || 0
  } else {
    resetState()
  }
  isOpen.value = true
}
const onSubmit = (event: FormSubmitEvent<AddressSchemaInput>) => {
  const newAddress = { ...event.data }
  const updatedAddresses = [...addresses.value]
  // If set to default, unset others
  if (newAddress.isDefault) {
    updatedAddresses.forEach(a => a.isDefault = false)
  }
  if (editingIndex.value !== null && editingIndex.value > -1) {
    updatedAddresses[editingIndex.value] = newAddress
  } else {
    // If it's the first address, make it default automatically if not specified
    if (updatedAddresses.length === 0) newAddress.isDefault = true
    newAddress.sort = updatedAddresses.length
    updatedAddresses.push(newAddress)
  }
  addresses.value = updatedAddresses
  isOpen.value = false
  // toast.add({ title: $t('common.success'), description: $t('settings.address_saved'), color: 'success' })
}
const onShowRemoveModal = (index: number) => {
  selectedIndex.value = index
  showRemoveModal.value = true
}
const removeAddress = () => {
  if (selectedIndex.value < 0) return
  const updatedAddresses = [...addresses.value]
  updatedAddresses.splice(selectedIndex.value, 1)
  // If we deleted the default address, make the first one default
  if (updatedAddresses.length > 0 && !updatedAddresses.some(a => a.isDefault)) {
    const first = updatedAddresses[0]
    if (first) first.isDefault = true
  }
  addresses.value = updatedAddresses
  showRemoveModal.value = false
  selectedIndex.value = -1
}

const getFullAddress = (addr: Common.IAddress) => {
  return [
    addr.street,
    addr.ward,
    // addr.district,
    addr.city,
    addr.country
  ].filter(Boolean).join(', ')
}
const copyToClipboard = (text: string) => {
  if (!text) return
  navigator.clipboard.writeText(text)
  toast.add({ title: t('common.success'), description: t('common.copied') || 'Copied', color: 'success' })
}
const onShare = async (addr: Common.IAddress) => {
  const fullAddr = getFullAddress(addr)
  const text = `${t('profile.full_name')}: ${addr.recipientName}\n${t('common.phone')}: ${addr.phone}\n${t('common.address')}: ${fullAddr}`
  if (navigator.share) {
    try {
      await navigator.share({
        title: t('common.address'),
        text: text
      })
    } catch (err) {
      // ignore
    }
  } else {
    copyToClipboard(text)
  }
}
</script>

<template>
  <UCard class="space-y-2" :class="class" :ui="{ body: 'p-3 sm:p-3' }">
    <template #header>
      <div class="flex justify-between items-center">
        <h3 class="text-lg font-semibold">{{ $t('common.addresses') }}</h3>
        <UButton icon="i-lucide-plus" variant="soft" @click="openModal(-1)">
          {{ $t('common.add_new') }}
        </UButton>
      </div>
    </template>
    <UEmpty v-if="addresses.length === 0" icon="i-lucide-bell" :title="$t('common.no_data')"
      :description="$t('common.no_data_desc')" :ui="{ root: 'ring-0 p-2 sm:p-3 lg:p-3' }" :actions="[
        {
          icon: 'i-lucide-refresh-cw',
          label: $t('common.refresh'),
          color: 'neutral',
          variant: 'soft'
        }
      ]" />
    <UScrollArea class="max-h-80 w-full pr-2" v-if="addresses.length > 0">
      <div ref="dragEl" class="grid grid-cols-1 gap-4 p-1">
        <UCard v-for="(addr, index) in addresses" :key="addr._id || `${addr.recipientName}-${addr.phone}`"
          :ui="{ body: 'p-2 sm:p-2' }">
          <div class="flex items-start gap-1 md:gap-2">
            <UButton icon="i-lucide-grip-vertical" variant="ghost" color="neutral" size="sm"
              class="drag-handle cursor-move -ml-2 sm:-ml-1 mt-1 shrink-0" />
            <div class="flex-1 min-w-0">
              <div class="flex justify-between gap-2 md:gap-4 overflow-hidden">
                <div class="space-y-1 flex-1 min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="font-medium icon-text">
                      <UIcon name="i-lucide-house" class="w-4 h-4 text-gray-500" />
                      {{ getAddressLabel(addr.title) }}
                    </span>
                    <UBadge v-if="addr.isDefault" size="sm" color="primary" variant="subtle">
                      {{ $t('common.default') }}
                    </UBadge>
                  </div>
                  <div class="flex flex-wrap text-sm font-medium gap-x-3 md:gap-x-5 gap-y-1 items-center">
                    <div class="flex items-center gap-1 group">
                      <UIcon name="i-lucide-user" class="w-3 h-3 text-gray-400" />
                      <span>{{ addr.recipientName }}</span>
                      <UTooltip :text="$t('common.copy') || 'Copy'">
                        <UButton color="neutral" variant="ghost" icon="i-lucide-copy" size="xs"
                          class="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity p-0.5"
                          @click="copyToClipboard(addr.recipientName)" />
                      </UTooltip>
                    </div>
                    <!-- <span class="text-gray-300 hidden lg:block">|</span> -->
                    <div class="flex items-center gap-1 group">
                      <UIcon name="i-lucide-phone" class="w-3 h-3 text-gray-400" />
                      <span>{{ addr.phone }}</span>
                      <UTooltip :text="$t('common.copy') || 'Copy'">
                        <UButton color="neutral" variant="ghost" icon="i-lucide-copy" size="xs"
                          class="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity p-0.5"
                          @click="copyToClipboard(addr.phone)" />
                      </UTooltip>
                    </div>
                  </div>
                </div>
                <UDropdownMenu :items="[[
                  { label: $t('common.share'), icon: 'i-lucide-share-2', onSelect: () => onShare(addr) },
                  { label: $t('common.edit'), icon: 'i-lucide-edit-2', onSelect: () => openModal(index) },
                  { label: $t('common.remove'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => onShowRemoveModal(index) }
                ]]" :ui="{ content: 'w-32' }">
                  <UButton color="neutral" variant="ghost" icon="i-lucide-more-vertical" size="sm" />
                </UDropdownMenu>
              </div>
              <div class="text-sm text-gray-500 flex items-start gap-1 group mt-1">
                <UIcon name="i-lucide-map-pin" class="w-4 h-4 text-gray-500" />
                <p class="line-clamp-2">{{ getFullAddress(addr) }}</p>
                <UTooltip :text="$t('common.copy') || 'Copy'">
                  <UButton color="neutral" variant="ghost" icon="i-lucide-copy" size="xs"
                    class="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity p-0.5 mt-0.5 shrink-0"
                    @click="copyToClipboard(getFullAddress(addr))" />
                </UTooltip>
              </div>
            </div>
          </div>
        </UCard>
      </div>
    </UScrollArea>
  </UCard>
  <!-- Modal Form -->
  <LazyBaseResponsiveModal v-if="isOpen" v-model:open="isOpen" :close="false"
    :title="editingIndex !== null && editingIndex > -1 ? $t('settings.edit_address') : $t('settings.add_address')">
    <template #body>
      <UForm ref="formRef" :schema="addressSchema" :state="state"
        class="grid grid-cols-1 md:grid-cols-2 gap-3 space-y-3" @submit="onSubmit">
        <UFormField :label="$t('common.label')" name="title" required class="col-span-full">
          <USelect v-model="state.title" :items="addressTitles" :placeholder="$t('label.title')" class="w-full" />
        </UFormField>
        <UFormField :label="$t('profile.full_name')" name="recipientName" required
          :hint="`${state.recipientName?.length || 0}/100`" :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="state.recipientName" class="w-full" :maxlength="100" v-format-text:words />
        </UFormField>
        <UFormField :label="$t('common.phone')" name="phone" required :hint="`${state.phone?.length || 0}/20`"
          :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="state.phone" class="w-full" :maxlength="20" v-format-text />
        </UFormField>
        <UFormField :label="$t('common.country')" name="country">
          <LazyInputsSelectCountry v-model="state.country" class="w-full" />
        </UFormField>
        <UFormField :label="$t('common.city')" name="city" required>
          <LazyInputsSelectCity v-model="state.city" class="w-full" />
        </UFormField>
        <!-- <UFormField :label="$t('common.district')" name="district" :hint="`${state.district?.length || 0}/100`"
          :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="state.district" class="w-full" :maxlength="100" aria-describedby="character-count"
            :ui="{ trailing: 'pointer-events-none' }" v-format-text:first />
        </UFormField> -->
        <UFormField :label="$t('common.ward')" name="ward" :hint="`${state.ward?.length || 0}/100`"
          class="col-span-full" :ui="{ hint: 'text-[9px]' }">
          <UInput v-model="state.ward" class="w-full" :maxlength="100" v-format-text:first />
        </UFormField>
        <UFormField :label="$t('common.street')" name="street" required class="col-span-full"
          :hint="`${state.street?.length || 0}/255`" :ui="{ hint: 'text-[9px]' }">
          <UTextarea v-model="state.street" :rows="2" class="w-full" :maxlength="255" v-format-text:first />
        </UFormField>
        <!-- <div class="col-span-full">
          <UCheckbox v-model="state.isDefault" :label="$t('settings.set_as_default')" />
        </div> -->
      </UForm>
    </template>
    <template #footer>
      <div class="flex items-center gap-2 justify-between w-full">
        <UCheckbox v-model="state.isDefault" :label="$t('settings.set_as_default')" />
        <div class="flex items-center gap-2">
          <UButton color="neutral" variant="ghost" :disabled="formRef?.isPending" @click="isOpen = false">
            {{ $t('common.cancel') }}
          </UButton>
          <UButton type="submit" variant="soft" :disabled="formRef?.isPending" @click="formRef?.submit()">
            {{ editingIndex !== null && editingIndex > -1 ? $t('common.update') : $t('common.create') }}
          </UButton>
        </div>
      </div>
    </template>
  </LazyBaseResponsiveModal>
  <LazyBaseConfirmModal v-model="showRemoveModal" :title="$t('confirm.delete_title')"
    :description="$t('confirm.delete_desc')" color="error" icon="i-lucide-trash-2" :confirm-label="$t('confirm.accept')"
    :cancel-label="$t('common.cancel')" @confirm="removeAddress" />
</template>

<style scoped>
.icon-text {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
</style>
