<script setup lang="ts">
const { currentRights } = usePermission()
const { staff, loading, canLoadMore, fetchStaff, toggleTrashStaff, deleteStaff } = useAdminStaff()
const { formatDate } = useDateTime()
const { fetchOptions, getOptionsList, getOptionTitle } = useSystemData()
const { getDropdownItems: getBaseDropdownItems } = useResourceActions({
  onEdit: (item) => openEdit(item),
  onHistory: (item) => openHistory(item._id),
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted) })

const filter = reactive({
  status: null,
  position: null,
  isDeleted: false,
  q: ''
})

const viewMode = ref<'list' | 'grid'>('list')
const itemsSelected = ref<any[]>([])

const columns = [
  { key: 'userId', label: $t('common.staff'), class: 'min-w-[250px]' },
  { key: 'positionCode', label: $t('hr.position'), class: 'w-40' },
  { key: 'workStatus', label: $t('common.status'), class: 'w-32' },
  { key: 'createdAt', label: $t('common.createdAt'), class: 'w-32' }
]

const refresh = () => {
  fetchStaff(filter, true)
}

const onLoadMore = () => {
  fetchStaff(filter)
}

const initData = () => {
  refresh()
}

onMounted(() => {
  initData()
  fetchOptions('office')
})

watch(() => ({ q: filter.q, position: filter.position, isDeleted: filter.isDeleted }), useDebounceFn(() => {
  refresh()
}, 500))

const historyId = ref('')
const showHistory = ref(false)

const openHistory = (id: string) => {
  historyId.value = id
  showHistory.value = true
}

const showConfirmModal = ref(false)
const actionType = ref<'trash' | 'restore' | 'delete'>('trash')

const confirmAction = (type: 'trash' | 'restore' | 'delete', items: any | any[]) => {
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
    if (actionType.value === 'trash') await toggleTrashStaff(ids, true)
    else if (actionType.value === 'restore') await toggleTrashStaff(ids, false)
    else if (actionType.value === 'delete') await deleteStaff(ids)
  } finally {
    itemsSelected.value = []
    showConfirmModal.value = false
    refresh()
  }
}

const positionOptions = computed(() => [
  { label: $t('common.all'), value: null },
  ...getOptionsList('office').map(opt => ({
    value: opt.code,
    label: getOptionTitle('office', opt.code)
  }))
])

const staffFormRef = ref()
const isFormLoading = ref(false)

const showForm = ref(false)
const selectedProfile = ref<any>(null)

const openCreate = () => {
  selectedProfile.value = null
  showForm.value = true
}

const openEdit = (item: any) => {
  selectedProfile.value = item
  showForm.value = true
}

const salaryFormRef = ref()
const isSalaryLoading = ref(false)
const showSalaryForm = ref(false)
const salaryUserId = ref('')
const salaryUserFullName = ref('')

const openSalary = (item: any) => {
  salaryUserId.value = item.userId?._id || item.userId
  salaryUserFullName.value = item.userId?.profile?.fullName || item.userId?.username
  showSalaryForm.value = true
}

const getDropdownItems = (item: any) => {
  const groups = getBaseDropdownItems(item)

  if (!filter.isDeleted) {
    const customActions = [
      {
        label: $t('hr.salary_config'),
        icon: 'i-lucide-banknote',
        ui: { itemLeadingIcon: 'text-primary' },
        onClick: () => openSalary(item)
      }
    ]
    // Insert into the second group (Modification group in useResourceActions)
    if (groups.length >= 2) {
      groups[1].push(...customActions)
    } else {
      groups.push(customActions)
    }
  }

  return groups
}
</script>

<template>
  <!-- Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md">
    <div class="flex items-center gap-2">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('hr.staff_management') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('hr.staff_management_desc') }}
          </div>
        </div>
      </div>
    </div>
    <div class="hidden md:flex gap-3">
      <template v-if="itemsSelected.length">
        <UChip v-if="!filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.move_trash')"
            @click="handleBulkAction('trash')" />
        </UChip>
        <UChip v-else-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning"
          size="2xl" :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
            @click="handleBulkAction('restore')" />
        </UChip>
      </template>

      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft" :disabled="loading.list"
        :label="`${$t('common.create')}`" @click="openCreate" />
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.q" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }">
      <template v-if="filter.q?.length" #trailing>
        <UTooltip :text="$t('common.clear')">
          <UButton color="neutral" variant="link" size="sm" icon="i-lucide-circle-x" aria-label="Clear input"
            @click="filter.q = ''" />
        </UTooltip>
      </template>
    </UInput>

    <UPopover :ui="{ content: 'p-6 min-w-[300px]' }">
      <UButton icon="i-lucide-filter" color="secondary" variant="soft" />
      <template #content>
        <div class="flex flex-col gap-3">
          <UFormField :label="$t('hr.position')">
            <USelect v-model="filter.position" :items="positionOptions" class="w-full" />
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active'), value: false },
              { label: $t('common.inactive'), value: true }
            ]" class="w-full" />
          </UFormField>
        </div>
      </template>
    </UPopover>

    <UFieldGroup class="hidden lg:flex shrink-0">
      <UButton icon="i-lucide-list" :color="viewMode === 'list' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'list'" />
      <UButton icon="i-lucide-layout-grid" :color="viewMode === 'grid' ? 'primary' : 'neutral'" variant="soft"
        @click="viewMode = 'grid'" />
    </UFieldGroup>
  </div>

  <div class="flex-1 flex flex-col min-h-0 relative">
    <LazyGridList :items="staff" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-hr-staff-list-view-mode"
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" :action-options="getDropdownItems"
      @click="openEdit" @load-more="onLoadMore">
      <!-- Custom Slots -->
      <template #userId="{ item }">
        <div class="flex items-center gap-3">
          <UAvatar :src="getImage(item.userId?.profile?.avatar)" :alt="item.userId?.profile?.fullName" size="md" />
          <div class="flex flex-col min-w-0">
            <span :class="['text-sm font-bold truncate', filter.isDeleted ? 'text-red-500/60' : '']">
              {{ item.userId?.profile?.fullName || item.userId?.username }}
            </span>
            <span class="text-[10px] text-gray-500 truncate">
              {{ item.userId?.profile?.phone || item.userId?.username }}
            </span>
          </div>
        </div>
      </template>

      <template #positionCode="{ item }">
        <span class="text-sm">{{ getOptionTitle('office', item.positionCode) }}</span>
      </template>

      <template #workStatus="{ item }">
        <LazySharedStatus type="work_status" :value="item.workStatus" variant="subtle" size="sm" />
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
      </template>

      <!-- Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>

      <!-- Grid Item (Desktop Card) -->
      <template #item="{ item }">
        <div
          class="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:shadow-lg transition-all duration-300 group relative flex flex-col h-full cursor-pointer"
          @click="openEdit(item)">
          <div class="flex items-start justify-between mb-4">
            <div class="flex items-center gap-3 min-w-0">
              <UAvatar :src="getImage(item.userId?.profile?.avatar)" :alt="item.userId?.profile?.fullName" size="lg"
                class="ring-2 ring-gray-50 dark:ring-gray-800 group-hover:ring-primary-100 dark:group-hover:ring-primary-900 transition-all" />
              <div class="flex flex-col min-w-0">
                <h3
                  :class="['text-sm font-bold truncate', filter.isDeleted ? 'text-red-500/60' : 'text-gray-900 dark:text-white']">
                  {{ item.userId?.profile?.fullName || item.userId?.username }}
                </h3>
                <span class="text-[10px] font-mono text-gray-500 truncate">
                  {{ item.userId?.profile?.phone || item.userId?.username }}
                </span>
              </div>
            </div>
            <LazySharedStatus type="work_status" :value="item.workStatus" hide-label variant="subtle" size="sm" />
          </div>

          <div class="flex-1 space-y-3">
            <div class="flex justify-between items-center text-xs">
              <span class="text-gray-500 uppercase tracking-tighter">{{ $t('hr.position') }}</span>
              <span class="font-bold text-primary-600">
                {{ getOptionTitle('office', item.positionCode) }}
              </span>
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-gray-50 dark:border-gray-800 mt-4">
            <span class="text-[10px] text-gray-400 capitalize">
              {{ formatDate(item.createdAt) }}
            </span>
            <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <UButton icon="i-lucide-edit-3" variant="ghost" color="neutral" size="xs" @click.stop="openEdit(item)" />
              <UButton icon="i-lucide-banknote" variant="ghost" color="primary" size="xs"
                @click.stop="openSalary(item)" />
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile Content -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3 p-1">
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-3 min-w-0">
              <UAvatar :src="getImage(item.userId?.profile?.avatar)" :alt="item.userId?.profile?.fullName" size="md" />
              <div class="flex flex-col min-w-0">
                <span class="text-sm font-bold text-primary hover:underline cursor-pointer truncate"
                  @click="openEdit(item)">
                  {{ item.userId?.profile?.fullName || item.userId?.username }}
                </span>
                <span class="text-xs text-gray-500 truncate">
                  {{ item.userId?.profile?.phone || item.userId?.email || '-' }}
                </span>
              </div>
            </div>
            <LazySharedStatus type="work_status" :value="item.workStatus" variant="subtle" size="sm" />
          </div>

          <div class="flex justify-between items-center border-t border-gray-100 dark:border-gray-800 pt-2">
            <div class="flex flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('hr.position') }}</span>
              <span class="text-sm font-medium">{{ getOptionTitle('office', item.positionCode) }}</span>
            </div>
            <div class="flex items-end flex-col">
              <span class="text-[10px] text-gray-400 uppercase">{{ $t('common.created_at') }}</span>
              <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
            </div>
          </div>
        </div>
      </template>

      <template #swipe-actions="{ item, close }">
        <UButton color="primary" variant="soft" square icon="i-lucide-edit-3" class="h-full rounded-none"
          @click="() => { openEdit(item); close() }" />
        <UButton color="primary" variant="soft" square icon="i-lucide-banknote" class="h-full rounded-none"
          @click="() => { openSalary(item); close() }" />
      </template>

      <template #last-item>
        <div class="pb-12 md:pb-8" />
      </template>
    </LazyGridList>
  </div>

  <!-- Absolute Footer (Glassmorphism) -->
  <div
    class="absolute w-full -bottom-1 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-between gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-4">
    <!-- Left: Counts & Loader -->
    <div class="flex items-center justify-start gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
      <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
      <span v-if="itemsSelected.length">/</span>
      <span>{{ staff.length || 0 }} {{ $t('common.records') }}</span>
      <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
      </div>
      <div v-else-if="!canLoadMore && staff.length > 0"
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
      </template>
      <UButton v-if="currentRights.create" icon="i-lucide-plus" variant="soft" :label="$t('common.create')"
        @click="openCreate" :disabled="loading.list" class="w-full sm:w-auto justify-center px-6" />
    </div>
  </div>

  <!-- Staff Profile Form -->
  <LazyBaseResponsiveSlideover v-model:open="showForm"
    :title="selectedProfile ? $t('common.edit') : $t('common.create')" :description="$t('hr.staff_details')">
    <template #body>
      <HrStaffForm ref="staffFormRef" :model-value="selectedProfile" @close="showForm = false" @updated="initData"
        @loading="isFormLoading = $event" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-3 w-full">
        <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showForm = false" />
        <UButton color="primary" variant="soft" :loading="isFormLoading" :label="$t('common.update')"
          @click="staffFormRef?.submit()" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <!-- Salary Config Form -->
  <LazyBaseResponsiveSlideover v-model:open="showSalaryForm" :title="$t('hr.salary_config')"
    :description="salaryUserFullName">
    <template #body>
      <HrSalaryForm ref="salaryFormRef" :user-id="salaryUserId" :full-name="salaryUserFullName"
        @close="showSalaryForm = false" @updated="showSalaryForm = false" @loading="isSalaryLoading = $event" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-3 w-full">
        <UButton color="neutral" variant="ghost" :label="$t('common.cancel')" @click="showSalaryForm = false" />
        <UButton color="primary" variant="soft" :loading="isSalaryLoading" :label="$t('common.save')"
          @click="salaryFormRef?.submit()" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <LazySharedHistoryModal v-if="historyId" v-model="showHistory" :url="`/api/v1/admin/hr/staff/${historyId}/history`" />

  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="actionType === 'restore' ? 'warning' : 'error'"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.userId?.profile?.fullName || itemsSelected[0]?.userId?.username])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />
</template>
