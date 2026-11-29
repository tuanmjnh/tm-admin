<script setup lang="ts">
import { useDebounceFn, useInfiniteScroll } from '@vueuse/core'

const props = withDefaults(defineProps<{
  type?: string
  items?: any[]
  loading?: boolean
  total?: number
  nextCursor?: string | number | null
  mode?: 'multiple' | 'single'
}>(), {
  mode: 'multiple',
  items: () => []
})

const emit = defineEmits(['select', 'add-items', 'add-all', 'change-type', 'search', 'load-more'])
const { getLocalizedValue } = useContentLocale()
const localePath = useLocalePath()
const filter = reactive({
  type: props.type || 'url',
  search: '',
  limit: 20,
  nextCursor: props.nextCursor
})

watch(() => props.nextCursor, (val) => {
  filter.nextCursor = val
})

watch(() => props.type, (newVal) => {
  if (newVal && newVal !== filter.type) {
    filter.type = newVal
  }
})

const debouncedSearch = useDebounceFn((q: string) => {
  filter.search = q
  emit('search', filter.search)
}, 500)

watch(() => filter.type, (val) => {
  filter.search = ''
  emit('change-type', val)
})

onMounted(() => {
  // Initial emit to trigger load
  if (filter.type !== 'url') {
    emit('change-type', filter.type)
  }
})

const selectItem = (item: any) => {
  // Map to standard format
  const mapped = {
    type: filter.type,
    refId: item._id,
    url: item.slug,
    title: item.title
  }
  emit('select', mapped)
}

const selectedIds = ref<string[]>([])

const allSelected = computed({
  get: () => props.items?.length ? props.items.every(i => selectedIds.value.includes(i._id)) : false,
  set: (val) => toggleSelectAll(val)
})

watch(() => props.items, () => {
  selectedIds.value = []
}, { deep: true })

const toggleSelectAll = (val: boolean) => {
  if (val) {
    selectedIds.value = props.items?.map(i => i._id) || []
  } else {
    selectedIds.value = []
  }
}

const addSelectedItems = () => {
  if (!selectedIds.value.length) return

  // Get selected raw items
  const itemsToAdd = props.items?.filter(i => {
    const id = (typeof i._id === 'object' && i._id?._id) ? i._id._id : i._id
    return selectedIds.value.includes(id)
  }) || []

  // Map to a structure including original ID and PID for tree building
  const mappedNodes = itemsToAdd.map(item => ({
    type: filter.type,
    refId: item._id,
    url: item.slug,
    title: item.title,
    _id: (typeof item._id === 'object' && item._id?._id) ? item._id._id : item._id,
    pid: (typeof item.pid === 'object' && item.pid?._id) ? item.pid._id : item.pid,
    children: [] as any[]
  }))

  // Create a map for quick lookup
  const nodeMap: Record<string, any> = {}
  mappedNodes.forEach(node => {
    nodeMap[node._id] = node
  })

  // Build the tree for selection
  const selectionTree: any[] = []
  mappedNodes.forEach(node => {
    if (node.pid && nodeMap[node.pid]) {
      nodeMap[node.pid].children.push(node)
    } else {
      selectionTree.push(node)
    }
  })

  emit('add-items', selectionTree)
  selectedIds.value = []
}

const selectCustom = () => {
  emit('select', { type: 'url', title: 'Custom Link', url: '#' })
}

// Helper to handle localized or string
const getKeyByValue = (obj: any, key: string) => {
  if (!obj) return ''
  return getLocalizedValue(obj[key])
}

const scrollEl = ref<HTMLElement | null>(null)
useInfiniteScroll(scrollEl, () => {
  const hasMore = filter.nextCursor || props.items?.length < props.total
  if (!props.loading && hasMore && !isCategoryTree.value) {
    emit('load-more')
  }
}, { distance: 10 })

const isCategoryTree = computed(() => {
  const type = filter.type || ''
  return (type.includes('category') || type.includes('tags')) && !filter.search
})

const defaultIcon = computed(() => {
  if (filter.type?.includes('category')) return 'i-lucide-folder-tree'
  if (filter.type?.includes('tags')) return 'i-lucide-hash'
  return 'i-lucide-file-text'
})

const treeItems = computed(() => {
  if (!isCategoryTree.value || !props.items?.length) return []
  const map: Record<string, any> = {}
  const tree: any[] = []

  // Helper to get raw ID safely
  const getRawId = (id: any) => {
    if (typeof id === 'object' && id?._id) return String(id._id)
    return id ? String(id) : null
  }

  // First pass: Index all nodes and clone
  props.items.forEach(item => {
    const id = getRawId(item._id)
    if (id) {
      map[id] = { ...item, _id: id, children: [] }
    }
  })

  // Second pass: Connect children to parents
  props.items.forEach(item => {
    const id = getRawId(item._id)
    const pid = getRawId(item.pid)
    const node = map[id]

    if (node) {
      if (pid && map[pid] && pid !== id) {
        map[pid].children.push(node)
      } else {
        tree.push(node)
      }
    }
  })

  return tree
})
const onView = (item: any) => {
  const typeMap: Record<string, string> = {
    post: 'posts',
    page: 'pages',
    product: 'products',
    post_category: 'categories',
    page_category: 'categories',
    product_category: 'categories',
    tags: 'tags'
  }
  const resource = typeMap[filter.type]
  if (resource && item._id) {
    window.open(localePath(`/content/${resource}/${item._id}`), '_blank')
  }
}
</script>

<template>
  <div class="flex flex-col h-full border border-gray-200 dark:border-gray-800 rounded">
    <div class="p-3 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50">
      <!-- <h3 class="font-semibold mb-2">{{ $t('menu.link_type') }}</h3> -->
      <LazySystemMenuLinkTypeSelect v-model="filter.type" class="w-full" />
      <div v-if="filter.type !== 'url'" class="mt-2">
        <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="w-full"
          @update:model-value="debouncedSearch">
          <template v-if="filter.search?.length" #trailing>
            <UTooltip :text="$t('common.clear')">
              <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
                @click="debouncedSearch('')" />
            </UTooltip>
          </template>
        </UInput>
      </div>
    </div>
    <div ref="scrollEl" class="flex-1 overflow-y-auto p-2">
      <div v-if="loading && !items?.length" class="space-y-2">
        <USkeleton v-for="i in 5" :key="i" class="h-8 w-full" />
      </div>
      <div v-else-if="filter.type === 'url'" class="p-4 text-center text-sm text-gray-500">
        <p class="mb-2">{{ $t('menu.custom_link_desc') }}</p>
        <UButton variant="soft" @click="selectCustom" class="w-full justify-center">
          {{ $t('menu.add_custom_link') }}
        </UButton>
      </div>
      <div v-else-if="isCategoryTree && treeItems.length" class="p-1">
        <LazySharedHeTreeMenu :model-value="treeItems" :draggable="false"
          :field-names="{ id: '_id', label: 'title', children: 'children' }" :selected-keys="selectedIds"
          :default-icon="defaultIcon" @node:click="selectItem"
          @node:select="({ node, isSelected }) => isSelected ? selectedIds.push(node._id) : selectedIds = selectedIds.filter(id => id !== node._id)">
          <template #title="{ node }">
            <div class="flex items-center gap-2 truncate">
              <!-- <UIcon v-if="filter.type?.includes('category') || node.type?.includes('category')"
                name="i-lucide-folder-tree" class="w-4 h-4 text-gray-400 shrink-0" />
              <UIcon v-else-if="filter.type?.includes('tags') || node.type?.includes('tags')" name="i-lucide-hash"
                class="w-4 h-4 text-gray-400 shrink-0" /> -->
              <span class="text-sm font-medium truncate flex-1">
                {{ getKeyByValue(node, 'title') || getKeyByValue(node, 'name') }}
              </span>
              <UBadge v-if="node.itemsCount || node.count" color="neutral" variant="subtle" size="sm" class="shrink-0">
                {{ node.itemsCount || node.count }}
              </UBadge>
            </div>
          </template>
          <template #description="{ node }">
            <!-- <div v-if="node.slug" class="text-[10px] text-gray-400 font-mono italic opacity-60">
              {{ getLocalizedValue(node.slug) }}
            </div> -->
            <div v-if="node.slug" class="flex items-center gap-1 text-xs text-gray-500 truncate mt-0.5 opacity-80">
              <UIcon name="i-lucide-link" class="size-3" />
              <span>/{{ getLocalizedValue(node.slug) || '-' }}</span>
            </div>
          </template>
          <template #actions="{ node }">
            <div class="flex items-center gap-1">
              <UButton v-if="filter.type !== 'url'" icon="i-lucide-eye" variant="ghost" color="info" size="xs"
                @click.stop="onView(node)" />
              <UButton icon="i-lucide-plus" variant="ghost" color="primary" size="xs" @click.stop="selectItem(node)" />
            </div>
          </template>
        </LazySharedHeTreeMenu>
      </div>
      <div v-else class="space-y-1">
        <div v-for="item in items" :key="item._id"
          class="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer flex justify-between items-center group"
          @click="selectItem(item)">
          <div class="flex items-center gap-2 overflow-hidden">
            <UCheckbox v-if="mode === 'multiple'" :model-value="selectedIds.includes(item._id)"
              @update:model-value="(v) => v ? selectedIds.push(item._id) : selectedIds = selectedIds.filter(id => id !== item._id)"
              @click.stop />
            <div class="truncate text-sm flex items-center gap-1"
              :style="{ paddingLeft: (item.level && item.level > 0) ? (item.level * 16) + 'px' : '0' }">
              <span v-if="item.level && item.level > 0" class="text-gray-400 opacity-60 shrink-0">↳</span>
              <UIcon v-if="filter.type?.includes('category') || item.type?.includes('category')"
                name="i-lucide-folder-tree" class="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span class="truncate flex-1">{{ getKeyByValue(item, 'title') || getKeyByValue(item, 'name') }}</span>
              <UBadge v-if="item.itemsCount || item.count" color="neutral" variant="subtle" size="xs" class="shrink-0">
                {{ item.itemsCount || item.count }}
              </UBadge>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <UButton v-if="filter.type !== 'url'" icon="i-lucide-eye" variant="ghost" color="info" size="xs"
              class="opacity-0 group-hover:opacity-100 transition-opacity" @click.stop="onView(item)" />
            <UButton icon="i-lucide-plus" variant="ghost" color="primary" size="xs"
              class="opacity-0 group-hover:opacity-100 transition-opacity" @click.stop="selectItem(item)" />
          </div>
        </div>

        <!-- Pagination / Load More Status -->
        <div v-if="filter.type !== 'url' && items?.length" class="py-2 flex justify-center">
          <div v-if="loading" class="flex items-center gap-2 text-xs text-primary-500">
            <UIcon name="i-lucide-loader-2" class="animate-spin w-3 h-3" />
            <span>{{ $t('common.loading') }}</span>
          </div>
          <div v-else-if="items.length >= total && items.length > 0" class="text-xs text-gray-400 italic">
            {{ $t('common.no_more_data') }}
          </div>
        </div>

        <UEmpty v-if="!items?.length && !loading" icon="i-lucide-tags" :title="$t('common.no_data')"
          :description="$t('common.no_data_desc')" :actions="[{
            label: $t('common.refresh'),
            variant: 'soft',
            loading: loading
          }]" :ui="{ root: 'ring-0' }" />
      </div>
    </div>
    <!-- Bulk Actions Footer -->
    <div v-if="mode === 'multiple' && filter.type !== 'url' && items?.length"
      class="p-2 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <UCheckbox v-model="allSelected" :label="$t('common.select_all')" />
      </div>
      <div class="flex items-center gap-2">
        <UButton v-if="selectedIds.length > 0" color="primary" variant="soft" icon="i-lucide-plus"
          @click="addSelectedItems" :loading="loading">
          {{ $t('common.add') }} ({{ selectedIds.length }})
        </UButton>
        <div v-else class="flex items-center gap-1">
          <UButton variant="link" color="neutral" icon="i-lucide-list" :label="`${items.length}`" />
          <!-- <span class="text-xs text-gray-500 font-mono font-semibold">{{ items.length }}</span>
          <UIcon name="i-lucide-list" /> -->
        </div>
        <!-- <UButton v-if="total && items?.length && !selectedIds.length" color="primary" variant="soft"
          icon="i-lucide-list-plus" @click="$emit('add-all')" :loading="loading" :disabled="loading">
          {{ $t('common.add_all') }} ({{ total }})
        </UButton> -->
      </div>
    </div>
    <div v-else-if="mode === 'single' && filter.type !== 'url' && items?.length"
      class="p-2 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 flex items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <span class="text-xs text-gray-400 italic">{{ items.length }} {{ $t('common.found') }}</span>
      </div>
    </div>
  </div>
</template>
