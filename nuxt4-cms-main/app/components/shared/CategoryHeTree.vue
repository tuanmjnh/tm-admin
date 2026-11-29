<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue?: string | string[]
  type: 'content' | 'product'
  placeholder?: string
  multiple?: boolean
  showCreate?: boolean
  showEdit?: boolean
  autoSelectParent?: boolean
  expandedIds?: string[]
}>(), {
  modelValue: undefined,
  placeholder: '',
  multiple: false,
  showCreate: false,
  showEdit: false,
  autoSelectParent: true,
  expandedIds: () => []
})

const emit = defineEmits(['update:modelValue', 'change', 'update:expandedIds'])

const { getLocalizedValue } = useContentLocale()

// Determine which composable to use
const isContent = computed(() => props.type === 'content')
const adminComposable = isContent.value ? useAdminContentCategory() : useAdminItemCategory()
const { categories, saveCategory, fetchCategories, treeCategories } = adminComposable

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
  return typeof id === 'object' ? (id?._id || id?.id || String(id)) : String(id)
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

const getChildCount = (node: any) => childCounts.value.get(normalizeId(node._id)) || 0

// Standardize modelValue to string IDs on mount/change
watch(() => props.modelValue, (newVal) => {
  if (!newVal) return

  const isArray = Array.isArray(newVal)
  const current = isArray ? newVal : [newVal]

  // Check if any item is an object
  const hasObjects = current.some(v => v !== null && typeof v === 'object')

  if (hasObjects) {
    const normalized = isArray
      ? current.map(v => normalizeId(v)).filter(Boolean)
      : normalizeId(newVal)

    // Only emit if it actually changed
    if (JSON.stringify(normalized) !== JSON.stringify(newVal)) {
      emit('update:modelValue', normalized)
    }
  }
}, { immediate: true, deep: true })

const getCategoryDepth = (id: string): number => {
  let depth = 0
  const targetId = normalizeId(id)
  let current = categories.value.find((c: any) => normalizeId(c._id) === targetId)

  while (current && current.pid) {
    depth++
    const pid = normalizeId(current.pid)
    current = categories.value.find((c: any) => normalizeId(c._id) === pid)
  }
  return depth
}

// Selection Logic
const selectedIds = computed({
  get: () => {
    const val = props.modelValue
    if (!val) return []
    if (Array.isArray(val)) {
      return val.map((v: any) => normalizeId(v)).filter(Boolean)
    }
    return [normalizeId(val)].filter(Boolean)
  },
  set: (val) => {
    let result: any = val

    if (Array.isArray(val)) {
      // Ensure all IDs are strings and clean up duplicates
      const stringIds = val.map(v => normalizeId(v)).filter(Boolean)
      const uniqueIds = [...new Set(stringIds)]

      // Sort by depth: parents first, then children
      result = uniqueIds.sort((a, b) => getCategoryDepth(a) - getCategoryDepth(b))
    }

    if (!props.multiple && Array.isArray(result)) {
      result = result[result.length - 1]
    }

    emit('update:modelValue', result)
    emit('change', result)
  }
})

const selectedLabels = computed(() => {
  return selectedIds.value.map(id => {
    const cat = categories.value.find((c: any) => normalizeId(c._id) === id)
    return cat ? getLocalizedValue(cat.title) : id
  })
})

const getParentIds = (id: string): string[] => {
  const parents: string[] = []
  let current = categories.value.find((c: any) => normalizeId(c._id) === normalizeId(id))
  while (current && current.pid) {
    const pid = normalizeId(current.pid)
    if (pid && !parents.includes(pid)) {
      parents.push(pid)
      current = categories.value.find((c: any) => normalizeId(c._id) === pid)
    } else {
      break
    }
  }
  return parents
}

const getChildrenIds = (node: any): string[] => {
  let result: string[] = []
  if (node.children?.length) {
    node.children.forEach((child: any) => {
      const childId = normalizeId(child._id)
      if (childId) {
        result.push(childId)
        result = result.concat(getChildrenIds(child))
      }
    })
  }
  return result
}

const onSelectNode = ({ node, isSelected }: { node: any, isSelected: boolean }) => {
  const id = normalizeId(node._id)
  let next = [...selectedIds.value]

  if (isSelected) {
    if (!props.multiple) {
      next = [id]
    } else {
      if (!next.includes(id)) next.push(id)

      // Auto select parents
      if (props.autoSelectParent) {
        const parents = getParentIds(id)
        parents.forEach(p => {
          if (!next.includes(p)) next.push(p)
        })
      }
    }
  } else {
    next = next.filter(i => normalizeId(i) !== id)
    // Auto deselect children if parent is deselected
    if (props.autoSelectParent && props.multiple) {
      const children = getChildrenIds(node)
      if (children.length) {
        next = next.filter(i => !children.includes(normalizeId(i)))
      }
    }
  }

  selectedIds.value = [...new Set(next)]
}

const clearSelection = () => {
  selectedIds.value = []
}

// Form Logic
const isCategoryFormOpen = ref(false)
const selectedCategory = ref<any>(null)
const isCategoryLoading = ref(false)
const formRef = ref()

const openCreateCategory = () => {
  selectedCategory.value = null
  isCategoryFormOpen.value = true
}

const openEditCategory = () => {
  const currentId = selectedIds.value[0]
  if (currentId) {
    const cat = categories.value.find((c: any) => c._id === currentId)
    if (cat) {
      selectedCategory.value = cat
      isCategoryFormOpen.value = true
    }
  }
}

const onCategorySubmit = async (data: any) => {
  isCategoryLoading.value = true
  try {
    const savedItem = await saveCategory({ ...data, _id: selectedCategory.value?._id })
    if (savedItem) {
      isCategoryFormOpen.value = false
      if (!selectedCategory.value?._id && savedItem._id) {
        onSelectNode({ node: savedItem, isSelected: true })
      }
    }
  } finally {
    isCategoryLoading.value = false
  }
}

const canEdit = computed(() => {
  if (!props.showEdit) return false
  return selectedIds.value.length === 1
})

// Ensure data is loaded
onMounted(async () => {
  await fetchCategories({ sort: 'sort' })
})
</script>

<template>
  <div class="flex items-center w-full gap-2">
    <UPopover class="flex-1"
      :ui="{ content: 'min-w-80 p-0 shadow-xl ring-1 ring-gray-200 dark:ring-gray-800 rounded-lg overflow-hidden' }">
      <UButton color="neutral" variant="outline" class="w-full justify-between overflow-hidden" :ui="{
        base: 'text-left font-normal'
      }">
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
          <span v-else class="text-gray-500 truncate">{{ placeholder || $t('common.select') }}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <UButton v-if="selectedIds.length" color="error" variant="link" size="xs" icon="i-lucide-x"
            @click.stop="clearSelection" class="p-0.5" />
          <UIcon name="i-lucide-chevron-down" class="text-gray-400" />
        </div>
      </UButton>

      <template #content>
        <div class="flex flex-col h-80 overflow-hidden p-2">
          <!-- Search in popover if needed -->
          <div class="p-2 border-b border-gray-100 dark:border-gray-800">
            <UInput v-model="search" icon="i-lucide-search" size="sm" :placeholder="$t('common.search')" class="w-full"
              @click.stop>
              <template v-if="search" #trailing>
                <UButton color="neutral" variant="link" size="sm" icon="i-lucide-x" @click.stop="search = ''" />
              </template>
            </UInput>
          </div>
          <div class="flex-1 overflow-y-auto p-1 scrollbar-thin">
            <LazySharedHeTreeMenu :model-value="filteredTree" :draggable="false" classNode="py-0.5! px-0.5!"
              :default-expand-all="!!search" :expanded-ids="expandedIds"
              :field-names="{ id: '_id', label: 'title', children: 'children' }" :selected-keys="selectedIds"
              @node:select="onSelectNode" @update:expanded-ids="ids => emit('update:expandedIds', ids)">
              <template #title="{ node }">
                <span class="flex items-center gap-1.5 min-w-0">
                  <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                    {{ getChildCount(node) }}
                  </UBadge>
                  <span class="truncate text-xs">{{ getLocalizedValue(node.title) }}</span>
                </span>
              </template>
            </LazySharedHeTreeMenu>
          </div>
        </div>
      </template>
    </UPopover>

    <UTooltip v-if="showCreate" :text="$t('common.create')">
      <UButton icon="i-lucide-plus" color="primary" size="sm" variant="soft" @click="openCreateCategory" />
    </UTooltip>

    <UTooltip v-if="canEdit" :text="$t('common.edit')">
      <UButton icon="i-lucide-edit" color="secondary" size="sm" variant="soft" @click="openEditCategory" />
    </UTooltip>

    <!-- Category Form Slideover -->
    <LazyUSlideover v-if="isCategoryFormOpen" v-model:open="isCategoryFormOpen"
      :title="selectedCategory?._id ? $t('common.edit') : $t('common.create')"
      :description="isContent ? $t('categories.content') : $t('categories.product')"
      :ui="{ body: 'flex flex-col p-0 sm:p-0', content: 'w-screen max-w-xl', footer: 'flex justify-end gap-2' }">
      <template #body>
        <LazyContentCategoriesFormBase v-if="isContent" ref="formRef" :category="selectedCategory"
          :loading="isCategoryLoading" @submit="onCategorySubmit" />
        <LazyProductsCategoriesFormBase v-else ref="formRef" :category="selectedCategory" :loading="isCategoryLoading"
          @submit="onCategorySubmit" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="isCategoryFormOpen = false">
          {{ $t('common.cancel') }}
        </UButton>
        <UButton type="button" color="primary" variant="soft" :loading="isCategoryLoading" @click="formRef?.submit()">
          {{ selectedCategory?._id ? $t('common.update') : $t('common.create') }}
        </UButton>
      </template>
    </LazyUSlideover>
  </div>
</template>
