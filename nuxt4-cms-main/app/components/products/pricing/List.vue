<script setup lang="ts">
import Sortable from 'sortablejs'
/* Store */
const {
  activeConfigId,
  setActiveConfig,
  configType
} = useAdminPricing()

const {
  items: configs,
  fetchList,
  toggleTrashSystemData,
  deleteSystemData,
  sortSystemData
} = useSystemData()

const pricingConfigs = computed(() => configs.value.filter((c: any) => c.type === configType))

const { getLocalizedValue } = useContentLocale()
const { currentRights } = usePermission('/system/data')
const { formatDuplicateTitle } = useDuplicateData()

const emit = defineEmits<{
  (e: 'create'): void
  (e: 'edit', item: any): void
  (e: 'close'): void // If we want to close list
}>()

onMounted(() => {
  if (pricingConfigs.value.length === 0) {
    fetchList({ type: configType }, true)
  }
})

const onSelect = (id: string) => {
  setActiveConfig(id)
  emit('close')
}

/* Actions Logic */
const showConfirmModal = ref(false)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const itemToAct = ref<any>(null)
const showHistory = ref(false)
const historyId = ref('')

const confirmAction = (type: 'trash' | 'restore' | 'delete', item: any) => {
  actionType.value = type
  itemToAct.value = item
  showConfirmModal.value = true
}

const onExecuteAction = async () => {
  if (!itemToAct.value?._id) return
  const id = itemToAct.value._id
  try {
    if (actionType.value === 'trash') await toggleTrashSystemData([id], true)
    else if (actionType.value === 'restore') await toggleTrashSystemData([id], false)
    else if (actionType.value === 'delete') await deleteSystemData([id])

    // If active config was deleted/trashed, reset selection
    if (activeConfigId.value === id) {
      setActiveConfig(null)
    }

    // Update local list (for UI consistency, mostly handled by reactive store or backend refresh)
    configs.value = configs.value.filter((c: any) => c._id !== id)
  } catch (e) {
    console.error(e)
  } finally {
    showConfirmModal.value = false
    itemToAct.value = null
  }
}

const onCopy = (item: any) => {
  const copyData = {
    ...JSON.parse(JSON.stringify(item)),
    title: formatDuplicateTitle(item.title),
    _id: undefined
  }
  emit('edit', copyData)
}

const { getDropdownItems } = useResourceActions({
  onEdit: (item) => emit('edit', item),
  onCopy,
  onHistory: (item) => { historyId.value = item._id; showHistory.value = true },
  onTrash: (item) => confirmAction('trash', item),
  onDelete: (item) => confirmAction('delete', item)
}, {
  isDeleted: computed(() => false),
  permissionResource: '/system/data'
}) // Assuming list shows active only for now? Or depends on useSystemData/fetchList defaults.

/* Context Menu Logic */
const contextMenu = ref({
  isOpen: false,
  x: 0,
  y: 0,
  items: [] as any[]
})

const onContextMenu = (e: MouseEvent, config: any) => {
  contextMenu.value = {
    isOpen: true,
    x: e.clientX,
    y: e.clientY,
    items: getDropdownItems(config)
  }
}

// For mobile long-press support (using standard contextmenu event which most mobiles trigger on long-press,
// but we can also add a simple timer-based long press if needed.
// For now, @contextmenu.prevent is the most compatible way.)

const dragEl = ref<HTMLElement | null>(null)
const sortableInstance = ref<Sortable | null>(null)

const initSortable = () => {
  if (sortableInstance.value) return
  if (!dragEl.value) return

  sortableInstance.value = new Sortable(dragEl.value, {
    handle: '.drag-handle',
    animation: 200,
    ghostClass: 'opacity-50',
    onUpdate: async (evt) => {
      const newIndex = evt.newIndex
      const oldIndex = evt.oldIndex

      if (newIndex === undefined || oldIndex === undefined || newIndex === oldIndex) return

      // To sort, we update the main configs list
      // Since pricingConfigs are a subset, we need to map old/new index back to the main array if we were sorting it.
      // But since sortSystemData just takes an array of items and sends their current _ids in order,
      // we can just reorder our local pricingConfigs list temporarily and pass it.
      const newPricingConfigs = [...pricingConfigs.value]
      const movedItem = newPricingConfigs.splice(oldIndex, 1)[0]
      newPricingConfigs.splice(newIndex, 0, movedItem)

      // Use Composable
      await sortSystemData(newPricingConfigs)
    }
  })
}

const destroySortable = () => {
  sortableInstance.value?.destroy()
  sortableInstance.value = null
}

watch(() => pricingConfigs.value.length, () => {
  if (pricingConfigs.value.length > 0) {
    // Wait for DOM
    setTimeout(() => initSortable(), 100)
  } else {
    destroySortable()
  }
}, { immediate: true })

onUnmounted(() => {
  destroySortable()
})
</script>

<template>
  <div class="space-y-4">
    <!-- List -->
    <div v-if="pricingConfigs.length > 0" ref="dragEl" class="space-y-2">
      <div v-for="config in pricingConfigs" :key="config._id"
        class="flex items-center justify-between p-3 rounded-lg border border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-default"
        :class="{ 'ring-2 ring-primary-500': activeConfigId === config._id }"
        @contextmenu.prevent="onContextMenu($event, config)">
        <div class="flex items-center gap-3">
          <UButton icon="i-lucide-grip-vertical" variant="ghost" color="neutral" class="drag-handle cursor-move" />
          <UButton v-if="activeConfigId === config._id" icon="i-lucide-circle-check-big" variant="ghost" color="primary"
            class="cursor-pointer" @click.stop="onSelect(config._id)" />
          <UButton v-else icon="i-lucide-circle" variant="ghost" color="neutral" class="cursor-pointer"
            @click.stop="onSelect(config._id)" />
          <div>
            <div class="font-medium">{{ getLocalizedValue(config.title) }}</div>
            <div class="text-xs text-gray-500">
              {{ config.meta?.columns?.length || 0 }} {{ $t('common.columns') }}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <UDropdownMenu :items="getDropdownItems(config)" @click.stop>
            <UButton icon="i-lucide-ellipsis-vertical" size="xs" color="neutral" variant="ghost" />
          </UDropdownMenu>
        </div>
      </div>
    </div>
    <div v-else class="text-center text-gray-500 py-8">
      {{ $t('pricing.no_data') }}
    </div>

    <!-- Modals -->
    <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
      :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
      :color="actionType === 'restore' ? 'warning' : 'error'"
      :description="$t(`confirm.${actionType}_desc_name`, [getLocalizedValue(itemToAct?.title)])"
      @confirm="onExecuteAction" />

    <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
      :url="`/api/v1/admin/system/data/${historyId}/history`" />

    <!-- Context Menu (Teleport to Body as in GridList) -->
    <Teleport to="body">
      <div v-if="contextMenu.isOpen" class="fixed w-1 h-1 z-9999 pointer-events-none"
        :style="{ top: `${contextMenu.y}px`, left: `${contextMenu.x}px` }">
        <UDropdownMenu :items="contextMenu.items" :open="true" :popper="{ placement: 'bottom-start' }"
          @update:open="(val) => !val && (contextMenu.isOpen = false)" class="pointer-events-auto">
          <div />
        </UDropdownMenu>
      </div>
    </Teleport>
  </div>
</template>
