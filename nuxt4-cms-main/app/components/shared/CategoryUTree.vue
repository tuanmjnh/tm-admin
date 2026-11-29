<script setup lang="ts">
import type { TreeItemSelectEvent } from 'reka-ui'

const props = withDefaults(defineProps<{
  modelValue?: string | string[]
  type: 'content' | 'product'
  placeholder?: string
  multiple?: boolean
  autoSelectParent?: boolean
  expandedIds?: string[]
  expandedIcon?: string
  collapsedIcon?: string
  mode?: 'modal' | 'popover'
}>(), {
  modelValue: undefined,
  placeholder: '',
  multiple: true,
  autoSelectParent: true,
  expandedIds: () => [],
  expandedIcon: 'i-lucide-chevron-down',
  collapsedIcon: 'i-lucide-chevron-right',
  mode: 'modal'
})

const emit = defineEmits(['update:modelValue', 'change', 'update:expandedIds'])

const { getLocalizedValue } = useContentLocale()

const isOpen = ref(false)

// Determine which composable to use
const isContent = computed(() => props.type === 'content')
const adminCategory = useAdminContentCategory()
const itemCategory = useAdminItemCategory()

const categories = computed(() => isContent.value ? adminCategory.categories.value : itemCategory.categories.value)
const fetchCategories = isContent.value ? adminCategory.fetchCategories : itemCategory.fetchCategories
const treeCategories = computed(() => isContent.value ? adminCategory.treeCategories.value : itemCategory.treeCategories.value)

// Search Logic
const search = ref('')
const filteredTree = computed(() => {
  if (!search.value) return treeCategories.value

  const q = search.value.toLowerCase()

  const filterNodes = (nodes: any[]): any[] => {
    return nodes.reduce((acc: any[], node: any) => {
      const title = getLocalizedValue(node.title)?.toLowerCase() || ''
      const children = node.children ? filterNodes(node.children) : []

      if (title.includes(q) || children.length > 0) {
        acc.push({
          ...node,
          children
        })
      }
      return acc
    }, [])
  }

  return filterNodes(treeCategories.value)
})

const normalizeId = (id: any): string => {
  if (!id) return ''
  if (id && typeof id === 'object') {
    if (id.$oid) return String(id.$oid)
    return String(id._id || id.id || JSON.stringify(id))
  }
  return String(id)
}

const childCounts = computed(() => {
  const counts = new Map<string, number>()
  const walk = (nodes: any[]) => {
    nodes.forEach((node) => {
      counts.set(normalizeId(node._id), node.children?.length || 0)
      if (node.children?.length) walk(node.children)
    })
  }
  walk(treeCategories.value)
  return counts
})

// UTree items mapping
const treeItems = computed(() => {
  const mapNodes = (nodes: any[]): any[] => {
    return nodes.map(node => ({
      ...node,
      id: normalizeId(node._id),
      label: getLocalizedValue(node.title),
      childCount: childCounts.value.get(normalizeId(node._id)) || 0,
      children: node.children ? mapNodes(node.children) : []
    }))
  }
  return mapNodes(filteredTree.value)
})

// Management of selected items using IDs
const selectedIds = computed({
  get: () => {
    const val = props.modelValue
    if (!val) return []
    if (Array.isArray(val)) {
      return val.map((v: any) => normalizeId(v)).filter(Boolean)
    }
    return [normalizeId(val)].filter(Boolean)
  },
  set: (val: any[]) => {
    const ids = val.map(item => normalizeId(item._id || item.id || item))
    const uniqueIds = [...new Set(ids)]

    if (search.value && props.multiple) {
      const visibleIds = new Set<string>()
      const walk = (nodes: any[]) => {
        nodes.forEach((node) => {
          visibleIds.add(node.id)
          if (node.children?.length) walk(node.children)
        })
      }
      walk(treeItems.value)
      selectedIds.value.forEach((id) => {
        if (!visibleIds.has(id)) uniqueIds.push(id)
      })
    }

    let result: any = [...new Set(uniqueIds)]
    if (!props.multiple && uniqueIds.length > 0) {
      result = uniqueIds[uniqueIds.length - 1]
    }

    emit('update:modelValue', result)
    emit('change', result)
  }
})

// Conversion for UTree modelValue (holds objects from treeItems)
const treeSelection = computed({
  get: () => {
    const ids = selectedIds.value
    const findItems = (nodes: any[]): any[] => {
      let result: any[] = []
      for (const node of nodes) {
        if (ids.includes(node.id)) result.push(node)
        if (node.children?.length) {
          result = [...result, ...findItems(node.children)]
        }
      }
      return result
    }
    return findItems(treeItems.value)
  },
  set: (val: any[]) => {
    selectedIds.value = val
  }
})

const selectedLabels = computed(() => {
  return selectedIds.value.map(id => {
    const cat = categories.value.find((c: any) => normalizeId(c._id) === id)
    return cat ? getLocalizedValue(cat.title) : id
  })
})

// Expansion state management logic synchronized with props.expandedIds
const expanded = ref<string[]>(props.expandedIds || [])
watch(() => props.expandedIds, (newVal) => {
  if (JSON.stringify(newVal) !== JSON.stringify(expanded.value)) {
    expanded.value = newVal || []
  }
}, { deep: true, immediate: true })

watch(expanded, (newVal) => {
  emit('update:expandedIds', newVal)
}, { deep: true })

const searchExpandedIds = computed(() => {
  const ids: string[] = []
  const walk = (nodes: any[]) => {
    nodes.forEach((node) => {
      if (node.children?.length) {
        ids.push(node.id)
        walk(node.children)
      }
    })
  }
  walk(treeItems.value)
  return ids
})

const visibleExpanded = computed({
  get: () => search.value ? searchExpandedIds.value : expanded.value,
  set: (val: string[]) => {
    if (search.value) return
    expanded.value = val
  }
})

function onSelect(e: TreeItemSelectEvent<any>) {
  if (e.detail.originalEvent.type === 'click') {
    e.preventDefault()
  }
}

const clearSelection = () => {
  selectedIds.value = []
}

onMounted(async () => {
  await fetchCategories({ sort: 'sort' })
})
</script>

<template>
  <div class="category-tree-check w-full">
    <!-- Popover Case -->
    <UPopover v-if="mode === 'popover'" class="w-full"
      :ui="{ content: 'min-w-80 p-0 shadow-xl ring-1 ring-gray-200 dark:ring-gray-800 rounded-lg overflow-hidden' }">
      <UButton color="neutral" variant="outline" class="w-full justify-between"
        :ui="{ base: 'text-left font-normal truncate shrink-0' }">
        <div class="flex gap-1 overflow-hidden truncate items-center">
          <UIcon name="i-lucide-folder-tree" class="shrink-0 text-gray-400" />
          <template v-if="selectedLabels.length">
            <span v-if="!multiple" class="truncate">{{ selectedLabels[0] }}</span>
            <div v-else class="flex gap-1 overflow-hidden">
              <UBadge v-for="label in selectedLabels.slice(0, 2)" :key="label" size="sm" variant="subtle"
                class="max-w-[100px] truncate">
                {{ label }}
              </UBadge>
              <UBadge v-if="selectedLabels.length > 2" size="sm" variant="subtle">
                +{{ selectedLabels.length - 2 }}
              </UBadge>
            </div>
          </template>
          <span v-else class="text-gray-400 truncate">{{ placeholder || $t('common.select') }}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0 ml-1">
          <UButton v-if="selectedIds.length" color="error" variant="link" size="xs" icon="i-lucide-x"
            @click.stop="clearSelection" class="p-1" />
          <UIcon name="i-lucide-chevron-down" class="text-gray-400" />
        </div>
      </UButton>

      <template #content>
        <div class="flex flex-col w-80 max-h-96 overflow-hidden bg-white dark:bg-gray-900 shadow-2xl">
          <div class="p-2 border-b border-gray-100 dark:border-gray-800">
            <UInput v-model="search" icon="i-lucide-search" size="sm" :placeholder="$t('common.search')" class="w-full"
              :autofocus="false" @click.stop>
              <template v-if="search" #trailing>
                <UButton color="neutral" variant="link" size="sm" icon="i-lucide-x" @click="search = ''" />
              </template>
            </UInput>
          </div>
          <div class="flex-1 overflow-y-auto p-2 scrollbar-thin">
            <!-- Tree content (repeated for stability) -->
            <UTree v-model="treeSelection" :items="treeItems" :multiple="multiple" :propagate-select="autoSelectParent"
              bubble-select :as="{ link: 'div' }" :get-key="(item) => normalizeId(item.id || item._id)"
              v-model:expanded="visibleExpanded" class="w-full" @select="onSelect">
              <template
                #item-leading="{ selected, indeterminate, handleSelect, handleToggle, expanded: isExpanded, item }">
                <div class="flex items-center gap-2">
                  <div @click.stop>
                    <UCheckbox :model-value="indeterminate ? 'indeterminate' : selected" @change="handleSelect" />
                  </div>
                </div>
              </template>
              <template #item-label="{ item }">
                <span class="flex items-center gap-1.5 text-sm font-medium py-1">
                  <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                    {{ item.childCount }}
                  </UBadge>
                  <span class="truncate">{{ getLocalizedValue(item.title) }}</span>
                </span>
              </template>
            </UTree>
          </div>
        </div>
      </template>
    </UPopover>

    <!-- Modal Case -->
    <template v-else>
      <UButton color="neutral" variant="outline" class="w-full justify-between"
        :ui="{ base: 'text-left font-normal truncate shrink-0' }" @click="isOpen = true">
        <div class="flex gap-1 overflow-hidden truncate items-center">
          <UIcon name="i-lucide-folder-tree" class="shrink-0 text-gray-400" />
          <template v-if="selectedLabels.length">
            <span v-if="!multiple" class="truncate">{{ selectedLabels[0] }}</span>
            <div v-else class="flex gap-1 overflow-hidden">
              <UBadge v-for="label in selectedLabels.slice(0, 2)" :key="label" size="sm" variant="subtle"
                class="max-w-[100px] truncate">
                {{ label }}
              </UBadge>
              <UBadge v-if="selectedLabels.length > 2" size="sm" variant="subtle">
                +{{ selectedLabels.length - 2 }}
              </UBadge>
            </div>
          </template>
          <span v-else class="text-gray-400 truncate">{{ placeholder || $t('common.select') }}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0 ml-1">
          <UButton v-if="selectedIds.length" color="error" variant="link" size="xs" icon="i-lucide-x"
            @click.stop="clearSelection" class="p-1" />
          <UIcon name="i-lucide-chevron-right" class="text-gray-400" />
        </div>
      </UButton>

      <UModal v-model:open="isOpen" :title="placeholder || $t('common.select')"
        :description="$t('common.select_category')"
        :close-button="{ variant: 'ghost', color: 'neutral', icon: 'i-lucide-x' }"
        :ui="{ footer: 'flex justify-end gap-2' }" @open-auto-focus.prevent>
        <template #body>
          <div class="flex flex-col h-[60vh] min-h-[400px] max-h-[80vh] overflow-hidden">
            <UInput v-model="search" icon="i-lucide-search" size="sm" :placeholder="$t('common.search')" class="w-full"
              :autofocus="false">
              <template v-if="search" #trailing>
                <UButton color="neutral" variant="link" size="sm" icon="i-lucide-x" @click="search = ''" />
              </template>
            </UInput>

            <div class="flex-1 overflow-y-auto pt-3 scrollbar-thin text-xs sm:text-sm">
              <UTree v-model="treeSelection" :items="treeItems" :multiple="multiple"
                :propagate-select="autoSelectParent" bubble-select :as="{ link: 'div' }"
                :get-key="(item) => normalizeId(item.id || item._id)" v-model:expanded="visibleExpanded" class="w-full"
                @select="onSelect">
                <template
                  #item-leading="{ selected, indeterminate, handleSelect, handleToggle, expanded: isExpanded, item }">
                  <div class="flex items-center gap-2">
                    <div @click.stop>
                      <UCheckbox :model-value="indeterminate ? 'indeterminate' : selected" @change="handleSelect" />
                    </div>
                  </div>
                </template>
                <template #item-label="{ item }">
                  <span class="flex items-center gap-1.5 text-sm font-medium py-1">
                    <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                      {{ item.childCount }}
                    </UBadge>
                    <span class="truncate">{{ getLocalizedValue(item.title) }}</span>
                  </span>
                </template>
              </UTree>
            </div>
          </div>
        </template>
        <template #footer>
          <!-- <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="isOpen = false" /> -->
          <UButton color="primary" variant="soft" :label="$t('common.confirm')" @click="isOpen = false" />
        </template>
      </UModal>
    </template>
  </div>
</template>

<style scoped>
.category-tree-check :deep(.u-tree-item) {
  border-radius: 0.375rem;
  transition-property: all;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}
</style>
