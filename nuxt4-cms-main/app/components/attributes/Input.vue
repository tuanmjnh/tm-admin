<script setup lang="ts">
import { useSortable } from '@vueuse/integrations/useSortable'

const props = withDefaults(defineProps<{
  modelValue: { k: string, v: string, g?: string }[]
  bodyHeight?: string
  hideHeader?: boolean
  type?: string // 'content' | 'item' | 'category'
  useSlideover?: boolean
  scrollable?: boolean
  maxHeight?: string
}>(), {
  bodyHeight: 'min-h-[250px]',
  hideHeader: false,
  type: 'content',
  useSlideover: false,
  scrollable: false,
  maxHeight: 'max-h-60'
})

const isSlideoverOpen = ref(false)
const { attributes: globalAttributes, searchNames, loading, isLocalMode } = useAdminAttributes(props.type)
const emit = defineEmits(['update:modelValue'])

const attributes = computed({
  get: () => props.modelValue || [],
  set: (val) => emit('update:modelValue', val)
})

const add = () => {
  emit('update:modelValue', [...attributes.value, {
    _id: `new_${Date.now()}`,
    k: '',
    v: '',
    g: 'General'
  }])
}

const confirmDelete = ref(false)
const selected = ref<{ item: { k: string, v: string } | null, index: number }>({
  item: null,
  index: -1
})

const remove = (index: number) => {
  selected.value = {
    item: attributes.value[index] || null,
    index: index
  }
  confirmDelete.value = true
}

const onConfirmDelete = () => {
  if (selected.value.index > -1) {
    const newAttrs = [...attributes.value]
    newAttrs.splice(selected.value.index, 1)
    emit('update:modelValue', newAttrs)
  }
  confirmDelete.value = false
  selected.value = {
    item: null,
    index: -1
  }
}

// Load default options on mount (top 10 most recent/relevant)
onMounted(async () => {
  if (!isLocalMode.value) {
    await searchNames('', 10)
  }
})

// Creating a new GLOBAL attribute definition
const onAttributeCreate = (attr: any, val: string) => {
  attr.k = val
  const exists = globalAttributes.value.find((a: any) => a.title.toLowerCase() === val.toLowerCase() && a.type === props.type)
  if (!exists) {
    const newAttr = {
      _id: isLocalMode.value ? `local_${Date.now()}` : `temp_${Date.now()}`,
      title: val,
      code: toSlug(val),
      type: props.type,
      values: [],
      slug: ''
    }
    // Update global store optimistically
    const currentData = [...globalAttributes.value]
    currentData.push(newAttr as any)
    globalAttributes.value = currentData
  }
}

// Creating a new Option Value for a Global Attribute (if user wants to add to global list)
const onValueCreate = (attr: any, val: string) => {
  attr.v = val
  // Check if we should add to global definition
  const globalAttrIndex = globalAttributes.value.findIndex((a: any) => a.title.toLowerCase() === attr.k.toLowerCase() && a.type === props.type)

  if (globalAttrIndex !== -1) {
    const globalAttr = globalAttributes.value[globalAttrIndex]
    if (globalAttr && !globalAttr.values.includes(val)) {
      const newValues = [...globalAttr.values, val]
      const newGlobalAttr = { ...globalAttr, values: newValues }
      const newGlobalAttrs = [...globalAttributes.value]
      newGlobalAttrs[globalAttrIndex] = newGlobalAttr
      globalAttributes.value = newGlobalAttrs
    }
  }
}

const searchStates = reactive<Record<string, string>>({})

const availableKeys = computed(() => {
  const titles = globalAttributes.value.filter(a => a.type === props.type).map((a: any) => a.title)
  // Also include the currently selected ones so they don't disappear from the UI if not in top 10
  const selectedTitles = attributes.value.map(a => a.k).filter(Boolean)
  return [...new Set([...titles, ...selectedTitles])]
})

const loadingState = reactive<Record<number, boolean>>({})

const doSearchKeys = useDebounceFn(async (q: string, index: number) => {
  if (isLocalMode.value) return
  loadingState[index] = true
  try {
    await searchNames(q, 10)
  } finally {
    loadingState[index] = false
  }
}, 300)

const missingKeysFetchQueue = new Set<string>()

const fetchMissingKeyValues = useDebounceFn(async () => {
  if (isLocalMode.value) return
  const keysToFetch = Array.from(missingKeysFetchQueue)
  missingKeysFetchQueue.clear()
  if (!keysToFetch.length) return

  // Can optimize by fetching multiple in an advanced endpoint, but for now just run in parallel safely
  await Promise.all(keysToFetch.map(k => searchNames(k, 1)))
}, 100)

const getValues = (key: string) => {
  if (!key) return []
  const attr = globalAttributes.value.find((a: any) => a.title.toLowerCase() === key.toLowerCase() && a.type === props.type)

  if (!attr && !missingKeysFetchQueue.has(key)) {
    missingKeysFetchQueue.add(key)
    fetchMissingKeyValues()
  }

  return attr?.values || []
}

const onSearchKey = (q: string, index: number) => {
  if (!q) return
  searchStates[`${index}_k`] = q
  doSearchKeys(q, index)
}

// Drag & Drop
const el = ref<HTMLElement | null>(null)
const sortableList = ref<any[]>([]) // Dummy list for useSortable signature

useSortable(el, sortableList, {
  handle: '.cursor-move',
  animation: 300,
  ghostClass: 'sortable-ghost',
  swapThreshold: 1,
  onEnd: (evt) => {
    if (evt.oldIndex !== undefined && evt.newIndex !== undefined && evt.oldIndex !== evt.newIndex) {
      const newAttrs = [...attributes.value]
      const [removed] = newAttrs.splice(evt.oldIndex, 1)
      if (removed) {
        newAttrs.splice(evt.newIndex, 0, removed)
        emit('update:modelValue', newAttrs)
      }
    }
  }
})

defineExpose({ add })
</script>

<template>
  <div class="w-full">
    <!-- Trigger Button for Slideover Mode -->
    <UButton v-if="useSlideover" block icon="i-lucide-list" variant="outline" color="neutral"
      :label="`${$t('common.add')} / ${$t('common.edit')} ${$t('common.attributes').toLowerCase()}`"
      @click="isSlideoverOpen = true" />

    <!-- Main Content (Inline or Inside Slideover) -->
    <div v-else :class="[scrollable && maxHeight, scrollable && 'overflow-y-auto px-1 custom-scrollbar']">
      <div ref="el" class="space-y-3 py-1">
        <UButton color="primary" variant="soft" size="xs" icon="i-lucide-plus"
          :label="`${$t('common.add')} ${$t('common.attributes').toLowerCase()}`" @click="add" />

        <div v-for="(item, index) in attributes" :key="(item as any)._id || index"
          class="flex gap-2 items-center group">
          <!-- Drag Handle -->
          <div class="cursor-move text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <UIcon name="i-lucide-grip-vertical" class="w-5 h-5" />
          </div>
          <!-- Key (Title) -->
          <div class="flex-1 basis-1/2 min-w-0 space-y-1">
            <USelectMenu v-model="item.k" v-model:search-term="searchStates[`${index}_k`]" :items="availableKeys"
              creatable :create-item="{ when: 'always', position: 'top' }" clear virtualize searchable
              :placeholder="$t('attributes.title_placeholder')" :ignore-filter="!isLocalMode"
              :loading="loading.options || loadingState[index]" by="title"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
              @update:search-term="(q) => onSearchKey(q, index)"
              @create="(val: string) => onAttributeCreate(item, val)">
              <template #create-item-label="{ item }">
                <div class="flex items-center gap-1">
                  <span class="shrink-0">{{ $t('common.create') }}:</span>
                  <UBadge class="shrink-0 truncate font-medium" variant="subtle" color="primary" size="sm">
                    {{ item }}
                  </UBadge>
                </div>
              </template>
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </div>

          <!-- Value -->
          <div class="flex-1 basis-1/2 min-w-0 space-y-1">
            <USelectMenu v-model="item.v" :items="getValues(item.k)" creatable searchable
              :create-item="{ when: 'always', position: 'top' }" clear
              :placeholder="$t('attributes.values_placeholder')"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
              @create="(val: string) => onValueCreate(item, val)">
              <template #create-item-label="{ item }">
                <div class="flex items-center gap-1">
                  <span class="shrink-0">{{ $t('common.create') }}:</span>
                  <UBadge class="shrink-0 truncate font-medium" variant="subtle" color="primary" size="sm">
                    {{ item }}
                  </UBadge>
                </div>
              </template>
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </div>

          <!-- Delete Action -->
          <UTooltip :text="$t('common.delete')">
            <UButton icon="i-lucide-trash" color="error" variant="ghost" size="sm" class="mt-0.5"
              @click="remove(index)" />
          </UTooltip>
        </div>

        <div v-if="attributes.length === 0"
          class="text-center py-6 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-lg text-gray-400 text-sm">
          {{ $t('common.no_data') }}
        </div>
      </div>
    </div>

    <!-- Responsive Slideover Version -->
    <LazyBaseResponsiveSlideover v-if="useSlideover" v-model:open="isSlideoverOpen" :title="$t('common.attributes')"
      :description="$t('attributes.description')" :ui="{ wrapper: 'z-[60]', content: 'w-screen sm:max-w-xl' }">
      <template #body>
        <div class="space-y-4">
          <div ref="el" class="space-y-3">
            <div v-for="(item, index) in attributes" :key="(item as any)._id || index"
              class="flex gap-2 items-center group bg-gray-50 dark:bg-gray-800/50 p-2 rounded-lg border border-gray-100 dark:border-gray-800">
              <!-- Drag Handle -->
              <div class="cursor-move text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 pr-1">
                <UIcon name="i-lucide-grip-vertical" class="w-5 h-5" />
              </div>

              <!-- Key -->
              <div class="flex-1 basis-1/2 min-w-0">
                <USelectMenu v-model="item.k" v-model:search-term="searchStates[`${index}_k`]" :items="availableKeys"
                  creatable :create-item="{ when: 'always', position: 'top' }" clear virtualize searchable
                  :placeholder="$t('attributes.title_placeholder')" :ignore-filter="!isLocalMode"
                  :loading="loading.options || loadingState[index]"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
                  @update:search-term="(q) => onSearchKey(q, index)"
                  @create="(val: string) => onAttributeCreate(item, val)">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </div>

              <!-- Value -->
              <div class="flex-1 basis-1/2 min-w-0">
                <USelectMenu v-model="item.v" :items="getValues(item.k)" creatable searchable
                  :create-item="{ when: 'always', position: 'top' }" clear
                  :placeholder="$t('attributes.values_placeholder')"
                  :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
                  @create="(val: string) => onValueCreate(item, val)">
                  <template #empty>{{ $t('common.no_data') }}</template>
                </USelectMenu>
              </div>

              <!-- Delete -->
              <UButton icon="i-lucide-trash" color="error" variant="ghost" size="sm" @click="remove(index)" />
            </div>

            <div v-if="attributes.length === 0"
              class="text-center py-10 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-lg text-gray-400">
              {{ $t('common.no_data') }}
            </div>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-between w-full">
          <UTooltip :text="$t('attributes.add')">
            <UButton color="secondary" variant="soft" icon="i-lucide-plus" :label="$t('attributes.add')" @click="add" />
          </UTooltip>
          <UTooltip :text="$t('common.update')">
            <UButton color="primary" variant="soft" :label="$t('common.update')" @click="isSlideoverOpen = false" />
          </UTooltip>
        </div>
      </template>
    </LazyBaseResponsiveSlideover>

    <LazyBaseConfirmModal v-if="confirmDelete" v-model="confirmDelete" :title="$t('confirm.delete_title')"
      :confirm-label="$t(`confirm.delete_action`)" :cancel-label="$t('common.cancel')" color="error"
      @confirm="onConfirmDelete" :description="$t('confirm.delete_desc_name', [selected.item?.k || 'Attribute'])" />
  </div>
</template>
