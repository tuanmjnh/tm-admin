<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'

// Store & Composables
const { getLocalizedValue } = useContentLocale()
const { currentRights } = usePermission()
const localePath = useLocalePath()
const { editMode } = useDashboard()
const postStore = usePostStore()
const { posts: list } = storeToRefs(postStore)
const { fetchPosts, loading, canLoadMore, toggleTrashPost, deletePost, getFormatIcon, exportData } = useAdminPost()
const { setDuplicateData } = useDuplicateData()
const { fetchCategories, categories: categories, getCategoryLabel } = useAdminContentCategory()
const { postFormatOptions } = useAdminPost()
// State
const filter = reactive({
  q: '',
  status: [],
  format: [],
  categories: [],
  isDeleted: false,
  sort: { createdAt: -1 } as Record<string, 1 | -1>,
  limit: 16
})

const showConfirmModal = ref(false)
const itemsSelected = ref<Models.Content[]>([])
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')
const viewMode = ref<'list' | 'grid'>('list')
const isPreviewOpen = ref(false)
const previewFile = ref<any>(null)
const categoryExpandedIds = ref<string[]>([])

// History State
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)

// Details Slideover
const showDetails = ref(false)
const selectedItemForDetails = ref<Models.Content | null>(null)

const openDetails = (item: Models.Content) => {
  selectedItemForDetails.value = item
  showDetails.value = true
}

// Quick Edit
const isQuickEditOpen = ref(false)
const selectedIdForQuickEdit = ref<string | null>(null)
const selectedItemForQuickEdit = ref<Models.Content | null>(null)
const quickEditFormRef = ref()

const openQuickEdit = (item: Models.Content) => {
  selectedIdForQuickEdit.value = item._id as string
  selectedItemForQuickEdit.value = item
  isQuickEditOpen.value = true
}

// Helpers
const getAuthorName = (post: any) => {
  if (!post.author) return 'Unknown'
  if (typeof post.author === 'string') return post.author
  return post.author.fullName || post.author.profile?.fullName || post.author.name || post.author.username || 'Unknown'
}

const getAuthorAvatar = (post: any) => {
  if (!post.author || typeof post.author === 'string') return undefined
  const avatar = post.author.avatar || post.author.profile?.avatar
  if (!avatar) return undefined
  return getImage(avatar)
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'published': return 'primary'
    case 'draft': return 'neutral'
    case 'scheduled': return 'secondary'
    case 'archived': return 'warning'
    default: return 'neutral'
  }
}

// Fetch Logic
const refresh = async () => {
  await fetchPosts({
    q: filter.q || undefined,
    status: filter.status?.length ? filter.status : undefined,
    format: filter.format?.length ? filter.format : undefined,
    categories: filter.categories?.length ? filter.categories : undefined,
    isDeleted: filter.isDeleted,
    sort: filter.sort,
    limit: filter.limit
  }, true)
  itemsSelected.value = []
}

const { t } = useI18n()
const getExportParams = () => ({
  q: filter.q || undefined,
  status: filter.status?.length ? filter.status : undefined,
  format: filter.format?.length ? filter.format : undefined,
  categories: filter.categories?.length ? filter.categories : undefined,
  isDeleted: filter.isDeleted
})

const handleExportCsv = () => exportData('csv', getExportParams())
const handleExportJson = () => exportData('json', getExportParams())

const dataActions = computed(() => {
  const actions: any[][] = []

  if (currentRights.value.import) {
    actions.push([
      {
        label: t('common.import'),
        icon: 'i-lucide-arrow-up-from-line',
        onSelect: () => navigateTo(localePath({ path: '/system/import', query: { target: 'posts' } }))
      }
    ])
  }

  if (currentRights.value.export) {
    actions.push([
      {
        label: t('common.export_csv'),
        icon: 'i-lucide-file-spreadsheet',
        onSelect: handleExportCsv
      },
      {
        label: t('common.export_json'),
        icon: 'i-lucide-file-json',
        onSelect: handleExportJson
      }
    ])
  }

  return actions
})

const handleSearch = useDebounceFn((search: string) => {
  filter.q = search
  refresh()
}, 500)

const handleSort = (col: any) => {
  if (!col.sortable) return
  const currentSort = filter.sort?.[col.key]
  filter.sort = { [col.key]: currentSort === 1 ? -1 : 1 }
  refresh()
}

const handleUpdateItems = async (newItems: any[]) => {
  list.value = newItems
}

// Load More
const onLoadMore = () => {
  if (!loading.value.list && canLoadMore.value) {
    fetchPosts({
      q: filter.q || undefined,
      status: filter.status?.length ? filter.status : undefined,
      format: filter.format?.length ? filter.format : undefined,
      categories: filter.categories?.length ? filter.categories : undefined,
      is_deleted: filter.isDeleted,
      sort: filter.sort,
      limit: filter.limit
    }, false)
  }
}

// Initial Load
onMounted(async () => {
  await fetchCategories({ sort: 'sort' })
  await refresh()
})

// Bulk Actions
const confirmAction = (type: 'trash' | 'restore' | 'delete', items: Models.Content | Models.Content[]) => {
  itemsSelected.value = Array.isArray(items) ? items : [items]
  actionType.value = type
  showConfirmModal.value = true
}

const handleBulkAction = (type: 'trash' | 'restore' | 'delete') => {
  if (!itemsSelected.value?.length) return
  confirmAction(type, itemsSelected.value)
}

const onExecuteAction = async () => {
  if (!itemsSelected.value.length) return
  try {
    const ids = itemsSelected.value.map(item => item._id).filter(Boolean) as string[]
    if (actionType.value === 'trash') await toggleTrashPost(ids, true)
    else if (actionType.value === 'restore') await toggleTrashPost(ids, false)
    else if (actionType.value === 'delete') await deletePost(ids)
  } catch (e: any) {
    // Error handled in store
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    actionType.value = 'trash'
    refresh()
  }
}

// Single Item Actions
const openHistory = (item: any) => {
  historyId.value = item._id || item.id
  showHistory.value = true
}

const openPreviewModal = (file: any) => {
  if (!file) return
  previewFile.value = file
  isPreviewOpen.value = true
}

const handleItemCreate = () => {
  const path = localePath(`/content/posts/create`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else navigateTo(path)
}

const handleItemEdit = async (item: any) => {
  const path = localePath(`/content/posts/${item._id}/edit`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else await navigateTo(path)
}

// Actions Dropdown
const { getDropdownItems } = useResourceActions({
  onView: (item) => window.open(localePath(`/content/posts/${item._id}`), '_blank'),
  onDetails: (item) => openDetails(item),
  onQuickEdit: (item) => openQuickEdit(item),
  onEdit: (item) => handleItemEdit(item),
  onCopy: async (item) => {
    setDuplicateData(item)
    await navigateTo(localePath('/content/posts/create'))
  },
  onHistory: (item) => openHistory(item),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted), url: 'fullPath' })

// Table Config
const columns = computed(() => {
  return [
    {
      key: 'title',
      label: $t('common.title'),
      sortable: true,
      class: 'flex-1 min-w-[200px]',
      sort: filter.sort?.title
    },
    {
      key: 'categories',
      label: $t('common.categories'),
      class: 'w-38'
    },
    {
      key: 'status',
      label: $t('common.status'),
      sortable: true,
      class: 'w-30',
      sort: filter.sort?.status
    },
    {
      key: 'author',
      label: $t('common.author'),
      sortable: true,
      class: 'w-32',
      sort: filter.sort?.author
    },
    {
      key: 'createdAt',
      label: $t('common.created_at'),
      sortable: true,
      class: 'w-22 hidden lg:block',
      sort: filter.sort?.createdAt
    },
    {
      key: 'publishedAt',
      label: $t('common.published'),
      sortable: true,
      class: 'w-33 hidden xl:block',
      sort: filter.sort?.publishedAt
    }
  ]
})

const detailsActions = computed(() => {
  if (!selectedItemForDetails.value) return []
  return [
    [
      {
        label: $t('common.view_details'),
        icon: 'i-lucide-external-link',
        to: localePath(`/content/posts/${selectedItemForDetails.value?._id}`),
        target: '_blank'
      }
    ],
    [
      {
        label: $t('common.quick_edit'),
        icon: 'i-lucide-rocket',
        onClick: () => {
          openQuickEdit(selectedItemForDetails.value as any)
          showDetails.value = false
        }
      },
      {
        label: $t('common.edit'),
        icon: 'i-lucide-pencil',
        onClick: () => {
          handleItemEdit(selectedItemForDetails.value)
          showDetails.value = false
        }
      }
    ]
  ]
})
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('content.posts_list') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('content.posts_desc') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-3">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.move_trash')"
            @click="handleBulkAction('trash')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
            @click="handleBulkAction('restore')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" :label="$t('common.permanent')"
            @click="handleBulkAction('delete')">
          </UButton>
        </UChip>
      </template>
      <UDropdownMenu v-if="dataActions.length" :items="dataActions">
        <UTooltip :text="$t('common.import_export')">
          <UButton color="secondary" variant="ghost" icon="i-lucide-database" />
        </UTooltip>
      </UDropdownMenu>
      <UButton v-if="!filter.isDeleted && currentRights.create" variant="soft" @click="() => handleItemCreate()"
        icon="i-lucide-plus" :disabled="loading.list" :label="`${$t('common.create')}`">
      </UButton>
    </div>
  </div>
  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template v-if="filter.q?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="handleSearch('')" />
        </UTooltip>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <LazySharedLanguageSelector class="w-full" />
          <UFormField :label="$t('common.categories')">
            <LazySharedCategoryUTree v-model="filter.categories" v-model:expanded-ids="categoryExpandedIds" multiple
              type="content" :auto-select-parent="true" :placeholder="$t('common.select_category')" @change="refresh" />
          </UFormField>
          <UFormField :label="$t('common.status_publish')">
            <USelectMenu v-model="filter.status" multiple :items="[
              { label: $t('common.published'), value: 'published' },
              { label: $t('common.draft'), value: 'draft' },
              { label: $t('common.scheduled'), value: 'scheduled' },
              { label: $t('common.archived'), value: 'archived' }
            ]" :placeholder="$t('common.status')" label-key="label" value-key="value"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
              @change="refresh">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
          <UFormField :label="$t('common.format')">
            <USelectMenu v-model="filter.format" multiple :items="postFormatOptions" :placeholder="$t('common.format')"
              value-key="value" label-key="label"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full"
              @change="refresh">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active'), value: false },
              { label: $t('common.inactive'), value: true }
            ]" class="w-full" @update:modelValue="refresh" />
          </UFormField>
        </div>
      </template>
    </UPopover>

    <UFieldGroup class="hidden lg:flex">
      <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="list" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-content-posts-view-mode"
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" selectable :action-options="getDropdownItems"
      @load-more="onLoadMore" @sort="handleSort" @update:items="handleUpdateItems" @click="openDetails">
      <!-- Custom Slots -->
      <template #title="{ item }">
        <div class="flex items-center gap-2 min-w-0">
          <UAvatar v-if="item.thumbnail" :src="getImage(item.thumbnail)" :alt="getLocalizedValue(item.title)" size="2xs"
            class="shrink-0 cursor-zoom-in" @click.stop="openPreviewModal(item.thumbnail)" />
          <UAvatar v-else-if="item.image" :src="getImage(item.image)" :alt="getLocalizedValue(item.title)" size="2xs"
            class="shrink-0 cursor-zoom-in" @click.stop="openPreviewModal(item.image)" />
          <UIcon v-else name="i-lucide-image" class="w-4 h-4 text-gray-400 shrink-0" />
          <div :class="['text-sm font-medium truncate flex-1 min-w-0', filter.isDeleted ? 'text-red-500/60' : '']">
            {{ getLocalizedValue(item.title) || $t('common.no_title') }}
          </div>
          <UIcon :name="getFormatIcon(item.format)" class="w-3.5 h-3.5 text-secondary shrink-0 hidden md:flex" />
          <UIcon v-if="!getLocalizedValue(item.title)" name="i-lucide-info" class="text-yellow-500 size-4" />
        </div>
      </template>

      <template #categories="{ item }">
        <div class="flex items-center gap-1">
          <UBadge v-if="item.categories?.length" variant="subtle" size="xs" color="primary" class="truncate">
            {{ getCategoryLabel(item.categories.at(-1)) }}
          </UBadge>
          <UBadge v-if="item.categories?.length > 1" variant="soft" size="xs" color="neutral" class="shrink-0">
            +{{ item.categories.length - 1 }}
          </UBadge>
          <span v-if="!item.categories?.length" class="text-xs text-gray-400 italic">
            {{ $t('common.none') }}
          </span>
        </div>
      </template>
      <template #status="{ item }">
        <UBadge :color="getStatusColor(item.status)" variant="soft" size="sm">
          {{ $t(`common.${item.status}`) }}
        </UBadge>
      </template>

      <template #author="{ item }">
        <div class="flex items-center gap-2">
          <UAvatar :src="getAuthorAvatar(item)" :alt="getAuthorName(item)" size="xs" />
          <span class="text-sm truncate">{{ getAuthorName(item) }}</span>
        </div>
      </template>

      <template #createdAt="{ item }">
        <span class="text-sm truncate">{{ item.createdAt ? $d(item.createdAt) : '' }}</span>
      </template>

      <template #publishedAt="{ item }">
        <span v-if="item.publishedAt" class="text-sm truncate">{{ $d(item.publishedAt) }}</span>
        <span v-else class="text-xs text-gray-500 truncate italic">{{ $t('common.updating') }}</span>
      </template>

      <!-- Desktop Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)" :popper="{ placement: 'bottom-end' }">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Molecular Mobile View -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3">
          <!-- Thumbnail for grid mode or mobile -->
          <div v-if="viewMode === 'grid'"
            class="aspect-video w-full overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800 cursor-zoom-in"
            @click.stop="openPreviewModal(item.thumbnail || item.image)">
            <img v-if="item.thumbnail" :src="getImage(item.thumbnail)" class="w-full h-full object-cover">
            <img v-else-if="item.image" :src="getImage(item.image)" class="w-full h-full object-cover">
            <div v-else class="w-full h-full flex items-center justify-center text-gray-400">
              <UIcon name="i-lucide-image" class="w-8 h-8" />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-2">
            <div class="text-sm font-medium truncate">
              <div class="flex items-center gap-2">
                <UAvatar v-if="viewMode === 'list' && (item.thumbnail || item.image)"
                  :src="getImage(item.thumbnail || item.image)" size="2xs" class="lg:hidden cursor-zoom-in"
                  @click.stop="openPreviewModal(item.thumbnail || item.image)" />
                <span class="truncate">{{ getLocalizedValue(item.title) || $t('common.no_title') }}</span>
              </div>
            </div>
            <div class="flex items-center justify-between text-xs text-gray-500">
              <div class="flex items-center gap-1">
                <UBadge v-if="item.categories?.length" variant="subtle" size="xs" color="primary"
                  class="shrink-0 scale-90">
                  {{ getCategoryLabel(item.categories.at(-1)) }}
                </UBadge>
                <UBadge v-if="item.categories?.length > 1" variant="soft" size="xs" color="neutral"
                  class="shrink-0 scale-90">
                  +{{ item.categories.length - 1 }}
                </UBadge>
                <UBadge :color="getStatusColor(item.status)" variant="soft" size="sm">
                  {{ $t(`common.${item.status}`) }}
                </UBadge>
                <UIcon :name="getFormatIcon(item.format)" class="w-3.5 h-3.5 text-secondary shrink-0 flex md:hidden" />
              </div>
              <div class="flex items-center gap-1 text-xs text-gray-400">
                <UIcon name="i-lucide-calendar-check" class="size-3" />
                {{ item.publishedAt ? $d(item.publishedAt) : (item.createdAt ? $d(item.createdAt) : '') }}
              </div>
            </div>
            <div class="flex justify-between items-center">
              <div class="flex items-center gap-2 text-xs text-gray-400">
                <UAvatar :src="getAuthorAvatar(item)" :alt="getAuthorName(item)" size="2xs" />
                <span>{{ getAuthorName(item) }}</span>
              </div>
              <span class="text-xs text-gray-500 truncate">
                <div class="flex items-center gap-1 text-xs text-gray-400">
                  <UIcon name="i-lucide-calendar" class="size-3" />
                  {{ item.createdAt ? $d(item.createdAt) : '' }}
                </div>
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none" @click="() => { handleItemEdit(item); close() }" />
        <UButton v-if="!filter.isDeleted && currentRights.create" color="secondary" variant="soft" square
          icon="i-lucide-copy" class="h-full rounded-none"
          @click="() => { setDuplicateData(item); navigateTo(localePath('/content/posts/create')); close() }" />
        <UButton v-if="!filter.isDeleted && currentRights.trash" color="error" variant="soft" square
          icon="i-lucide-trash" class="h-full rounded-none" @click="() => { confirmAction('trash', item); close() }" />
        <UButton v-if="filter.isDeleted && currentRights.trash" color="warning" variant="soft" square
          icon="i-lucide-rotate-ccw" class="h-full rounded-none"
          @click="() => { confirmAction('restore', item); close() }" />
      </template>
      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
    </LazyGridList>
  </div>
  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-0.5 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span>
      <span>{{ list.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMore && list.length > 0"
        class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
        <UIcon name="i-lucide-check-circle" class="size-3.5" />
        {{ $t('common.no_more_data') }}
      </div>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center justify-end gap-3 md:hidden">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" size="sm" :label="$t('common.trash')"
            @click="handleBulkAction('trash')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" size="sm" :label="$t('common.restore')"
            @click="handleBulkAction('restore')" />
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" size="sm" :label="$t('common.permanent')"
            @click="handleBulkAction('delete')" />
        </UChip>
      </template>
      <UDropdownMenu v-if="dataActions.length" :items="dataActions">
        <UButton color="secondary" variant="ghost" icon="i-lucide-database" />
      </UDropdownMenu>
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" :to="localePath('/content/posts/create')" :disabled="loading.list"
        class="w-full sm:w-auto justify-center px-6" />
    </div>
  </div>
  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [getLocalizedValue(itemsSelected[0]?.title)])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/content/posts/${historyId}/history`" />
  <LazyMediaImagePreview v-if="previewFile" v-model:open="isPreviewOpen" :file="previewFile" />

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="showDetails" :title="$t('content.posts_details')"
    :description="selectedItemForDetails ? getLocalizedValue(selectedItemForDetails.title) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyContentPostDetails v-if="selectedItemForDetails" :post-id="selectedItemForDetails._id"
        :item="selectedItemForDetails" @close="showDetails = false" />
    </template>
    <template #footer>
      <div class="flex items-center justify-end gap-2 w-full">
        <!-- Desktop Buttons -->
        <!-- <div class="hidden md:flex gap-2"> -->
        <UButton color="neutral" variant="soft" size="sm" icon="i-lucide-external-link" :label="$t('common.details')"
          :to="localePath(`/content/posts/${selectedItemForDetails?._id}`)" target="_blank"
          class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
        <UButton color="success" variant="soft" size="sm" icon="i-lucide-rocket" :label="$t('common.quick_edit')"
          @click="openQuickEdit(selectedItemForDetails as any); showDetails = false" class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
        <UButton color="primary" variant="soft" size="sm" icon="i-lucide-pencil" :label="$t('common.edit')"
          @click="handleItemEdit(selectedItemForDetails); showDetails = false" class="flex-1 sm:flex-initial" :ui="{
            base: 'flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 py-1 sm:py-2 px-2 sm:px-4',
            label: 'text-[8px] sm:text-xs font-bold truncate',
            leadingIcon: 'size-3 sm:size-4'
          }" />
        <!-- </div> -->

        <!-- Mobile Dropdown -->
        <!-- <div class="flex md:hidden w-full">
          <UDropdownMenu :items="detailsActions" :ui="{ content: 'w-48' }" class="w-full">
            <UButton block color="primary" variant="soft" icon="i-lucide-more-horizontal" :label="$t('common.actions')" />
          </UDropdownMenu>
        </div> -->
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Quick Edit Slideover -->
  <LazyBaseResponsiveSlideover v-model:open="isQuickEditOpen" :title="$t('common.quick_edit')"
    :description="selectedItemForQuickEdit ? getLocalizedValue(selectedItemForQuickEdit.title) : ''"
    :ui="{ body: 'flex flex-col', content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazyContentPostQuickEdit v-if="selectedIdForQuickEdit" ref="quickEditFormRef" :item-id="selectedIdForQuickEdit"
        :item="selectedItemForQuickEdit" @close="isQuickEditOpen = false" @success="refresh" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton :label="$t('common.cancel')" color="neutral" variant="ghost" @click="isQuickEditOpen = false" />
        <UButton color="primary" icon="i-lucide-save" variant="soft" :label="$t('common.update')"
          @click="quickEditFormRef?.submit()" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
