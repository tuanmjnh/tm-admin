<script setup lang="ts">
import Sortable from 'sortablejs'

const props = defineProps<{
  contentLocale: string
}>()

const address = defineModel<any[]>({ default: () => [] })
const { initLocalizedField } = useContentLocale()

const dragElAddress = ref<HTMLElement | null>(null)
const sortableAddressInstance = ref<Sortable | null>(null)

const initSortableAddress = () => {
  if (sortableAddressInstance.value || !dragElAddress.value) return

  sortableAddressInstance.value = new Sortable(dragElAddress.value, {
    handle: '.drag-handle-address',
    animation: 200,
    ghostClass: 'opacity-50',
    forceFallback: true,
    onUpdate: (evt) => {
      const { oldIndex, newIndex } = evt
      if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return

      const updated = [...address.value]
      const [movedItem] = updated.splice(oldIndex, 1)
      updated.splice(newIndex, 0, movedItem)

      // Update sort order
      updated.forEach((addr, i) => {
        addr.sort = i
      })

      address.value = updated
    }
  })
}

const destroySortableAddress = () => {
  sortableAddressInstance.value?.destroy()
  sortableAddressInstance.value = null
}

watch(dragElAddress, (newVal) => {
  if (newVal) {
    setTimeout(initSortableAddress, 100)
  } else {
    destroySortableAddress()
  }
})

watch(() => address.value.length, (newLen) => {
  if (newLen > 0) {
    setTimeout(initSortableAddress, 100)
  }
})

const isConfirmOpen = ref(false)
const indexToRemove = ref<number | null>(null)

const triggerRemove = (index: number) => {
  indexToRemove.value = index
  isConfirmOpen.value = true
}

const removeAddress = () => {
  if (indexToRemove.value === null) return
  address.value.splice(indexToRemove.value, 1)
  isConfirmOpen.value = false
  indexToRemove.value = null
}

onUnmounted(destroySortableAddress)
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between mb-2">
      <h3 class="text-sm font-bold uppercase tracking-widest text-gray-400">
        {{ $t('common.address') }}
      </h3>
      <UButton color="primary" variant="soft" icon="i-lucide-plus" size="xs"
        @click="address.push({ _id: `addr-${Date.now()}`, address: initLocalizedField(), isDefault: address.length === 0, sort: address.length })">
        {{ $t('common.add') }}
      </UButton>
    </div>
    <div ref="dragElAddress" class="space-y-3">
      <div v-for="(addr, index) in address" :key="addr._id"
        class="flex flex-col md:flex-row md:items-center gap-3 bg-gray-50 dark:bg-gray-800/50 p-3 md:p-2 rounded-lg border border-gray-100 dark:border-gray-700">
        <!-- Main Info Row -->
        <div class="flex items-center gap-3 flex-1">
          <UButton icon="i-lucide-grip-vertical" variant="ghost" color="neutral" size="xs"
            class="drag-handle-address cursor-move mt-1 shrink-0" />
          <UFormField :name="`address.${index}.${contentLocale}`" class="flex-1" label=" "
            :hint="(addr.address[contentLocale]?.length || 0) + '/255' + ' | ' + contentLocale"
            :ui="{ hint: 'text-[9px]' }">
            <UInput v-model="addr.address[contentLocale]" class="w-full" icon="i-lucide-map-pin" :maxlength="255"
              v-format-text:first />
          </UFormField>
        </div>

        <!-- Controls Row -->
        <div class="flex items-center justify-between md:justify-end gap-3 md:pt-1 pl-9 md:pl-0">
          <UCheckbox v-model="addr.isDefault" :label="$t('common.default')"
            @change="val => val && address.forEach((a, i) => i !== index && (a.isDefault = false))" />
          <UButton color="error" variant="ghost" icon="i-lucide-trash" size="xs" @click="triggerRemove(index)" />
        </div>
      </div>
      <div v-if="address.length === 0" class="text-center text-gray-400 py-8 border-2 border-dashed rounded-xl">
        {{ $t('common.no_data') }}
      </div>
    </div>

    <!-- Confirm Modal -->
    <LazyBaseConfirmModal v-model="isConfirmOpen" color="error" icon="i-lucide-trash-2"
      :title="$t('confirm.delete_title')" :description="$t('confirm.delete_desc')" :confirm-label="$t('confirm.accept')"
      :cancel-label="$t('common.cancel')" @confirm="removeAddress" />
  </div>
</template>
