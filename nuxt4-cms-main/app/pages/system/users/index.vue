<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
const { formatDate } = useDateTime()
const localePath = useLocalePath()
const { editMode } = useDashboard()
const { users, canLoadMore, loading, fetchUsers, toggleTrashUser, deleteUser, resetPassword, toggleActive, saveUser } = useAdminUser()
const { currentRights } = usePermission('/system/users')
const { setDuplicateData } = useDuplicateData()
import { formatPhoneNumber } from '~/../shared/utils/helper'
const { fetchOptions, getOptionsList } = useSystemData()
const { getLocalizedValue } = useContentLocale()

const filter = reactive({
  search: '',
  roles: [],
  type: 'staff',
  isDeleted: false
})
const { fetchOptions: fetchRoleOptions, store: roleStore } = useAdminRole()
await fetchRoleOptions()
const roles = computed(() => roleStore.options || [])
const sorting = ref([{ id: 'createdAt', desc: true }])
const userTypeOptions = computed(() => {
  const items = getOptionsList('user_type')
  return items.map((i: any) => ({
    label: getLocalizedValue(i.title),
    value: i.code,
    description: i.code.toUpperCase(),
    icon: i.meta?.icon
  }))
})
const showConfirmModal = ref(false)
const itemsSelected = ref<any[]>([])
const actionType = ref<'trash' | 'restore' | 'delete' | 'lock' | 'unlock'>('trash')
const showHistory = ref(false)
const historyId = ref<string | undefined>(undefined)
const showSessions = ref(false)
const sessionsUser = ref<any>(null)
const showChangePassword = ref(false)
const showResetPassword = ref(false)
const passwordUser = ref<any>(null)
const viewMode = ref<'list' | 'grid'>('list')
const showStaffInfo = ref(false)
const staffInfoUser = ref<any>(null)

// Fetching
const fetchParams = computed(() => ({
  q: filter.search,
  roles: filter.roles?.length ? filter.roles : undefined,
  type: filter.type,
  isDeleted: filter.isDeleted,
  sort: sorting.value?.[0] ? { [sorting.value[0].id]: sorting.value[0].desc ? -1 : 1 } : undefined
}))

const initData = () => {
  fetchUsers(fetchParams.value, true)
}

const onLoadMore = () => {
  if (canLoadMore.value && !loading.value.list) {
    fetchUsers(fetchParams.value)
  }
}

// Watchers
watch([() => filter.roles, () => filter.type, () => filter.isDeleted, sorting], () => {
  initData()
}, { deep: true })

const handleSearch = useDebounceFn((search: string) => {
  filter.search = search
  initData()
}, 500)

onMounted(() => {
  initData()
  fetchOptions('user_type')
})

const handleSort = (col: any) => {
  if (!col.sortable) return
  const currentSort = sorting.value.find(s => s.id === col.key)
  if (currentSort) {
    sorting.value = [{ id: col.key, desc: !currentSort.desc }]
  } else {
    sorting.value = [{ id: col.key, desc: true }]
  }
  // Data re-fetch triggered by watcher on sorting
}

// Columns
const columns = computed(() => [
  {
    key: 'username',
    label: $t('users.username'),
    sortable: true,
    class: 'min-w-[200px]'
  },
  {
    key: 'email',
    label: $t('users.contacts'),
    sortable: true,
    class: 'min-w-[200px]'
  },
  {
    key: 'gender',
    label: $t('users.gender'),
    sortable: true,
    class: 'w-26 justify-start'
  },
  {
    key: 'roles',
    label: $t('users.role'),
    sortable: false,
    class: 'w-40'
  },
  {
    key: 'status',
    label: $t('common.status'),
    sortable: true,
    class: 'w-30'
  },
  {
    key: 'lastLoginAt',
    label: $t('users.login'),
    sortable: true,
    class: 'w-30 hidden xl:block'
  },
  {
    key: 'createdAt',
    label: $t('common.created_at'),
    sortable: true,
    class: 'w-22 hidden lg:block'
  }
])

// Actions
// Details Slideover
const showDetails = ref(false)
const selectedItemForDetails = ref<any>(null)

const openDetails = (item: any) => {
  selectedItemForDetails.value = item
  showDetails.value = true
}

const handleItemCreate = () => {
  const path = localePath(`/system/users/create`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else navigateTo(path)
}

const onEdit = (user: any) => {
  const path = localePath(`/system/users/${user._id}/edit`)
  if (editMode.value === 'new-tab') window.open(path, '_blank')
  else navigateTo(path)
}

const openHistory = (user: any) => {
  historyId.value = user._id
  showHistory.value = true
}
const openSessions = (user: any) => {
  sessionsUser.value = user
  showSessions.value = true
}
const confirmAction = (type: 'trash' | 'restore' | 'delete' | 'lock' | 'unlock', items: any | any[]) => {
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
    const ids = itemsSelected.value.map(i => i._id)
    if (actionType.value === 'trash') await toggleTrashUser(ids, true)
    else if (actionType.value === 'restore') await toggleTrashUser(ids, false)
    else if (actionType.value === 'delete') await deleteUser(ids)
    else if (actionType.value === 'lock') await toggleActive(ids, false)
    else if (actionType.value === 'unlock') await toggleActive(ids, true)
    itemsSelected.value = []
  } catch (e: any) {
    // Error handled in store
  } finally {
    showConfirmModal.value = false
  }
}

const onSaveStaffInfo = async () => {
  if (!staffInfoUser.value) return
  try {
    await saveUser(staffInfoUser.value)
    showStaffInfo.value = false
    staffInfoUser.value = null
  } catch (e) {
    // Handled
  }
}

const { getDropdownItems: getBaseDropdownItems } = useResourceActions({
  onDetails: (item) => openDetails(item),
  onEdit: (item) => onEdit(item),
  onCopy: (item) => {
    setDuplicateData(item)
    navigateTo(localePath('/system/users/create'))
  },
  onHistory: (item) => openHistory(item),
  onResetPassword: (item) => {
    passwordUser.value = item
    showResetPassword.value = true
  },
  onChangePassword: (item) => {
    passwordUser.value = item
    showChangePassword.value = true
  },
  onTrash: (item) => confirmAction('trash', item),
  onRestore: (item) => confirmAction('restore', item),
  onDelete: (item) => confirmAction('delete', item)
}, { isDeleted: computed(() => filter.isDeleted) })

// Extended actions for lock/unlock/sessions
const getExtendedDropdownItems = (item: any) => {
  const items = [...getBaseDropdownItems(item)] // Clone to avoid mutation issues if any

  if (!filter.isDeleted) {
    const securityGroup = []
    if (currentRights.value.edit) {
      securityGroup.push({
        label: $t('users.change_password'),
        icon: 'i-lucide-key',
        onClick: () => {
          passwordUser.value = item
          showChangePassword.value = true
        }
      })
      securityGroup.push({
        label: $t('users.reset_password'),
        icon: 'i-lucide-refresh-ccw',
        color: 'error',
        onClick: () => {
          passwordUser.value = item
          showResetPassword.value = true
        }
      })
      securityGroup.push({
        label: item.isActive ? $t('common.lock') : $t('common.unlock'),
        icon: item.isActive ? 'i-lucide-lock' : 'i-lucide-unlock',
        color: item.isActive ? 'warning' : 'success',
        onClick: () => {
          confirmAction(item.isActive ? 'lock' : 'unlock', item)
        }
      })
      // Insert before destroy group (usually last)
      if (items.length > 0) {
        items.splice(items.length - 1, 0, securityGroup)
      } else {
        items.push(securityGroup)
      }
    }

    if ((currentRights.value as any)?.sessions) {
      const sessionsGroup = [{
        label: $t('common.active_sessions'),
        icon: 'i-lucide-monitor',
        ui: { itemLeadingIcon: 'text-info' },
        onClick: () => openSessions(item)
      }]
      items.splice(1, 0, sessionsGroup)
    }

    if (currentRights.value.edit && item.type !== 'customer' && item.type !== 'supplier') {
      const staffGroup = [{
        label: $t('users.professional_info'),
        icon: 'i-lucide-briefcase',
        onClick: () => {
          staffInfoUser.value = JSON.parse(JSON.stringify(item))
          showStaffInfo.value = true
        }
      }]
      items.splice(1, 0, staffGroup)
    }
  } else if (filter.isDeleted && (currentRights.value as any)?.sessions) {
    items.splice(1, 0, [{
      label: $t('common.active_sessions'),
      icon: 'i-lucide-monitor',
      ui: { itemLeadingIcon: 'text-info' },
      onClick: () => openSessions(item)
    }])
  }
  return items
}
</script>

<template>
  <!-- Sticky Header -->
  <div
    class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2 truncate">
      <div class="flex flex-col min-w-0 text-primary">
        <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
          {{ $t('users.manage') }}
        </h1>
        <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
          {{ $t('users.description') }}
        </div>
      </div>
    </div>
    <div class="hidden md:flex items-center gap-2">
      <template v-if="itemsSelected.length">
        <UChip v-if="currentRights.trash && !filter.isDeleted" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-trash" :label="$t('common.move_trash')"
            :ui="{ label: 'hidden md:block' }" @click="handleBulkAction('trash')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.trash" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-rotate-ccw" :label="$t('common.restore')"
            :ui="{ label: 'hidden md:block' }" @click="handleBulkAction('restore')">
          </UButton>
        </UChip>
        <UChip v-if="filter.isDeleted && currentRights.delete" :text="itemsSelected.length" color="error" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="error" variant="soft" icon="i-lucide-x" :label="$t('common.permanent')"
            :ui="{ label: 'hidden md:block' }" @click="handleBulkAction('delete')">
          </UButton>
        </UChip>
        <UChip v-if="!filter.isDeleted && currentRights.edit" :text="itemsSelected.length" color="warning" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="warning" variant="soft" icon="i-lucide-lock" :label="$t('common.lock')"
            :ui="{ label: 'hidden md:block' }" @click="confirmAction('lock', itemsSelected)">
          </UButton>
        </UChip>
        <UChip v-if="!filter.isDeleted && currentRights.edit" :text="itemsSelected.length" color="success" size="2xl"
          :ui="{ base: 'text-white w-4 h-4' }">
          <UButton color="success" variant="soft" icon="i-lucide-unlock" :label="$t('common.unlock')"
            :ui="{ label: 'hidden md:block' }" @click="confirmAction('unlock', itemsSelected)">
          </UButton>
        </UChip>
      </template>
      <UTooltip :text="$t('common.create')">
        <UButton v-if="!filter.isDeleted && currentRights.create" @click="() => handleItemCreate()" icon="i-lucide-plus"
          :label="`${$t('common.create')}`" variant="soft" class="hidden md:flex" />
      </UTooltip>
    </div>
  </div>

  <!-- Filters -->
  <div class="flex items-center gap-2">
    <UInput v-model="filter.search" icon="i-lucide-search" :placeholder="$t('common.search')" class="flex-1"
      :ui="{ trailing: 'pe-1' }" @update:modelValue="handleSearch">
      <template v-if="filter.search?.length" #trailing>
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
          <UFormField :label="$t('users.type')">
            <USelectMenu v-model="filter.type" :items="userTypeOptions" value-key="value"
              :placeholder="$t('users.type')"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full">
              <template v-if="filter.type" #leading>
                <UIcon :name="userTypeOptions.find(t => t.value === filter.type)?.icon || 'i-lucide-user'"
                  class="w-4 h-4 text-primary" />
              </template>
              <template #trailing>
                <UButton v-if="filter.type" color="neutral" variant="link" size="sm" icon="i-lucide-x"
                  @click.stop="filter.type = undefined" />
              </template>
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
          <UFormField :label="$t('users.role')">
            <USelectMenu v-model="filter.roles" :items="roles" value-key="_id" label-key="title" multiple
              :placeholder="$t('users.role')"
              :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" class="w-full">
              <template #empty>{{ $t('common.no_data') }}</template>
            </USelectMenu>
          </UFormField>
          <UFormField :label="$t('common.status')">
            <USelect v-model="filter.isDeleted" :items="[
              { label: $t('common.active') || 'Active', value: false },
              { label: $t('common.inactive') || 'Inactive', value: true }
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
    <LazyGridList :items="users" :columns="columns" :loading="loading.list" v-model:selected="itemsSelected"
      v-model:view-mode="viewMode" storage-key="admin-system-users-view-mode"
      grid-cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" selectable
      :action-options="getExtendedDropdownItems" @load-more="onLoadMore" @sort="handleSort" @click="openDetails">
      <template #username="{ item }">
        <div class="flex items-center gap-3">
          <UAvatar :src="getImage(item.profile?.avatar) || undefined" :alt="item.profile?.fullName" size="md"
            class="ring-1 ring-gray-100 dark:ring-gray-800" />
          <div class="flex flex-col min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-sm font-semibold truncate">{{ item.profile?.fullName }}</span>
              <UBadge v-if="item.type === 'customer'" color="success" variant="soft" size="xs">
                {{ $t('users.types.customer') }}
              </UBadge>
              <UBadge v-else-if="item.type === 'supplier'" color="warning" variant="soft" size="xs">
                {{ $t('users.types.supplier') }}
              </UBadge>
              <UBadge v-else-if="item.type === 'staff'" color="info" variant="soft" size="xs">
                {{ $t('users.types.staff') }}
              </UBadge>
              <UBadge v-else-if="item.type === 'hr'" color="secondary" variant="soft" size="xs">
                {{ $t('users.types.hr') }}
              </UBadge>
            </div>
            <span class="text-[11px] text-gray-400">@{{ item.username }}</span>
          </div>
        </div>
      </template>

      <template #email="{ item }">
        <div class="flex flex-col gap-0.5 text-sm">
          <div class="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
            <UIcon name="i-lucide-mail" class="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span class="text-xs truncate">{{ item.email }}</span>
          </div>
          <div v-if="item.profile?.phone" class="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
            <UIcon name="i-lucide-phone" class="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span class="text-xs truncate font-medium">{{ formatPhoneNumber(item.profile?.phone) }}</span>
          </div>
        </div>
      </template>

      <template #gender="{ item }">
        <span class="text-sm text-gray-400 capitalize">
          {{ $t(`common.${item.profile?.gender}`, '-') }}
        </span>
      </template>

      <template #roles="{ item }">
        <UBadge v-if="item.roleId" color="primary" variant="subtle" size="sm" class="capitalize">
          {{ typeof item.roleId === 'object' ? (item.roleId.title || item.roleId.name) : item.roleId }}
        </UBadge>
      </template>

      <template #status="{ item }">
        <LazySharedStatus type="common_status" :value="item.isActive ? 'active' : 'inactive'" variant="none" with-dot
          :with-ping="item.isActive" />
      </template>

      <template #createdAt="{ item }">
        <span class="text-xs text-gray-500">{{ formatDate(item.createdAt) }}</span>
      </template>

      <template #lastLoginAt="{ item }">
        <div class="flex flex-col">
          <span class="text-xs text-gray-500 italic">
            {{ item.lastLoginAt ? formatDate(item.lastLoginAt) : $t('users.not_login') }}
          </span>
          <span v-if="item.lastLoginIp" class="text-[10px] text-gray-400 font-mono">
            {{ item.lastLoginIp }}
          </span>
        </div>
      </template>

      <!-- Actions -->
      <template #actions="{ item }">
        <UDropdownMenu :items="getExtendedDropdownItems(item)">
          <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="xs" />
        </UDropdownMenu>
      </template>
      <!-- Grid Item Slot (Desktop Card) -->
      <template #item="{ item }">
        <div @click="openDetails(item)"
          class="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-4 hover:shadow-lg transition-all duration-300 group relative flex flex-col h-full cursor-pointer">
          <div class="flex items-start justify-between mb-4">
            <UAvatar :src="getImage(item?.profile?.avatar) || undefined" :alt="item?.profile?.fullName" size="xl"
              class="ring-2 ring-gray-50 dark:ring-gray-800 group-hover:ring-primary-100 dark:group-hover:ring-primary-900 transition-all shadow-sm" />
            <div class="flex flex-col items-end gap-2">
              <LazySharedStatus type="common_status" :value="item.isActive ? 'active' : 'inactive'" variant="none"
                with-dot :with-ping="item.isActive" hide-label />
              <UBadge v-if="item.type === 'customer'" color="success" variant="soft" size="xs">
                {{ $t('users.types.customer') }}
              </UBadge>
              <UBadge v-else-if="item.type === 'supplier'" color="warning" variant="soft" size="xs">
                {{ $t('users.types.supplier') }}
              </UBadge>
              <UBadge v-else-if="item.type === 'staff'" color="info" variant="soft" size="xs">
                {{ $t('users.types.staff') }}
              </UBadge>
              <UBadge v-else-if="item.type === 'hr'" color="secondary" variant="soft" size="xs">
                {{ $t('users.types.hr') }}
              </UBadge>
              <UBadge v-else color="info" variant="soft" size="xs">
                {{ $t('users.types.system') }}
              </UBadge>
            </div>
          </div>

          <div class="mb-4 min-w-0">
            <h3 class="text-base font-bold text-gray-900 dark:text-white truncate mb-0.5">
              {{ item?.profile?.fullName }}
            </h3>
            <span class="text-xs text-gray-400">@{{ item.username }}</span>
          </div>

          <div v-if="item.roleId" class="flex flex-wrap gap-1 mb-4">
            <UBadge color="primary" variant="subtle" size="xs" class="capitalize">
              {{ typeof item.roleId === 'object' ? (item.roleId.title || item.roleId.name) : item.roleId }}
            </UBadge>
          </div>

          <div class="space-y-2 mb-4">
            <div class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 group/item cursor-default">
              <div
                class="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 group-hover/item:bg-primary-50 dark:group-hover/item:bg-primary-900 group-hover/item:text-primary-600 transition-colors">
                <UIcon name="i-lucide-mail" class="w-3.5 h-3.5" />
              </div>
              <span class="truncate">{{ item.email }}</span>
            </div>
            <div v-if="item.profile?.phone"
              class="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 group/item cursor-default">
              <div
                class="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 group-hover/item:bg-primary-50 dark:group-hover/item:bg-primary-900 group-hover/item:text-primary-600 transition-colors">
                <UIcon name="i-lucide-phone" class="w-3.5 h-3.5" />
              </div>
              <span>{{ item.profile?.phone }}</span>
            </div>
          </div>

          <div class="mt-auto pt-3 border-t border-gray-50 dark:border-gray-800 flex items-center justify-between">
            <span class="text-[10px] text-gray-400 flex items-center gap-1">
              <UIcon name="i-lucide-calendar" class="w-3 h-3" />
              {{ formatDate(item.createdAt) }}
            </span>
            <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <UButton icon="i-lucide-pencil" variant="ghost" color="neutral" size="xs" @click.stop="onEdit(item)" />
              <UButton v-if="(currentRights as any)?.sessions" icon="i-lucide-monitor" variant="ghost" color="info"
                size="xs" @click.stop="openSessions(item)" />
            </div>
          </div>
        </div>
      </template>

      <!-- Mobile Content -->
      <template #mobile-content="{ item }">
        <div class="flex flex-col gap-3 p-1">
          <!-- Top Info: Avatar, Name, Status, Type -->
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-3 min-w-0">
              <UAvatar :src="getImage(item?.profile?.avatar) || undefined" :alt="item?.profile?.fullName" size="lg"
                class="ring-2 ring-primary-50 dark:ring-primary-950" />
              <div class="flex flex-col min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-sm font-bold text-gray-900 dark:text-white truncate">
                    {{ item?.profile?.fullName }}
                  </span>
                  <UBadge v-if="item.type === 'customer'" color="success" variant="soft" size="xs">
                    {{ $t('users.types.customer') }}
                  </UBadge>
                  <UBadge v-else-if="item.type === 'supplier'" color="warning" variant="soft" size="xs">
                    {{ $t('users.types.supplier') }}
                  </UBadge>
                  <UBadge v-else-if="item.type === 'staff'" color="info" variant="soft" size="xs">
                    {{ $t('users.types.staff') }}
                  </UBadge>
                  <UBadge v-else-if="item.type === 'hr'" color="secondary" variant="soft" size="xs">
                    {{ $t('users.types.hr') }}
                  </UBadge>
                  <UBadge v-else color="info" variant="soft" size="xs">
                    {{ $t('users.types.system') }}
                  </UBadge>
                </div>
                <div class="flex items-center gap-2">
                  <span class="text-[10px] text-gray-400">@{{ item.username }}</span>
                  <span v-if="item.profile?.gender"
                    class="text-[10px] text-gray-400 capitalize bg-gray-100 dark:bg-gray-800 px-1.5 rounded-full">
                    {{ $t(`common.${item.profile?.gender}`) }}
                  </span>
                </div>
              </div>
            </div>
            <LazySharedStatus type="common_status" :value="item.isActive ? 'active' : 'inactive'" variant="none"
              with-dot :with-ping="item.isActive" hide-label class="pt-1 shrink-0" />
          </div>

          <!-- Role -->
          <div v-if="item.roleId" class="flex flex-wrap gap-1.5 min-h-[24px]">
            <UBadge color="primary" variant="subtle" size="xs" class="capitalize">
              {{ typeof item.roleId === 'object' ? (item.roleId.title || item.roleId.name) : item.roleId }}
            </UBadge>
          </div>

          <USeparator class="opacity-50" />

          <!-- Bottom Info: Contact & Dates -->
          <div class="grid grid-cols-2 gap-y-3 gap-x-2">
            <!-- Left col: Contacts -->
            <div class="flex flex-col gap-2 min-w-0">
              <div class="flex items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                <UIcon name="i-lucide-mail" class="w-3.5 h-3.5 shrink-0 text-primary-500" />
                <span class="truncate">{{ item.email }}</span>
              </div>
              <div v-if="item.profile?.phone"
                class="flex items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                <UIcon name="i-lucide-phone" class="w-3.5 h-3.5 shrink-0 text-info-500" />
                <span class="truncate">{{ formatPhoneNumber(item.profile?.phone) }}</span>
              </div>
            </div>

            <!-- Right col: Dates -->
            <div class="flex flex-col gap-2 min-w-0 items-end">
              <div class="flex items-center gap-2 text-[11px] text-gray-400">
                <span>{{ formatDate(item.createdAt) }}</span>
                <UIcon name="i-lucide-calendar" class="w-3.5 h-3.5" />
              </div>
              <div class="flex items-center gap-2 text-[11px] text-gray-400 italic">
                <span>{{ item.lastLoginAt ? formatDate(item.lastLoginAt) : $t('users.not_login') }}</span>
                <UIcon name="i-lucide-log-in" class="w-3.5 h-3.5" />
                <!-- <span v-if="item.lastLoginIp" class="text-[10px] text-gray-400 font-mono">
                  {{ item.lastLoginIp }}
                </span> -->
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Swipe Actions -->
      <template #swipe-actions="{ item, close }">
        <UButton v-if="!filter.isDeleted && currentRights.edit" color="primary" variant="soft" square
          icon="i-lucide-pencil" class="h-full rounded-none" @click="() => { onEdit(item); close() }" />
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
  <LazySharedAbsoluteFooter>
    <template #left>
      <div class="flex items-center gap-0.5 text-[11px] sm:text-xs text-gray-500 font-medium px-1">
        <span v-if="itemsSelected.length" class="text-primary-500">{{ itemsSelected.length }}</span>
        <span v-if="itemsSelected.length">/</span>
        <span>{{ users.length || 0 }} {{ $t('common.records') }}</span>
        <div v-if="loading.list" class="flex items-center gap-1.5 text-primary-500 pl-2">
          <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
          <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading') }}</span>
        </div>
        <div v-else-if="!canLoadMore && users.length > 0"
          class="hidden sm:flex items-center gap-1.5 text-gray-400 font-medium italic text-[11px] sm:text-xs pl-2">
          <UIcon name="i-lucide-check-circle" class="size-3.5" />
          {{ $t('common.no_more_data') }}
        </div>
      </div>
    </template>

    <template #right>
      <UButton v-if="!filter.isDeleted && currentRights.create" icon="i-lucide-plus" variant="soft"
        :label="$t('common.create')" to="/system/users/create" :disabled="loading.list"
        class="w-full sm:w-auto justify-center px-6 md:hidden" />
    </template>
  </LazySharedAbsoluteFooter>

  <!-- Confirmation Modal -->
  <LazyBaseConfirmModal v-if="showConfirmModal" v-model="showConfirmModal" :title="$t(`confirm.${actionType}_title`)"
    :confirm-label="$t(`confirm.${actionType}_action`)" :cancel-label="$t('common.cancel')"
    :color="({ restore: 'warning', lock: 'warning', unlock: 'success', trash: 'error', delete: 'error' } as const)[actionType]"
    :description="itemsSelected?.length > 1 ? $t(`confirm.${actionType}_desc_count`, [itemsSelected?.length]) : $t(`confirm.${actionType}_desc_name`, [itemsSelected[0]?.profile?.fullName || itemsSelected[0]?.username])"
    @confirm="onExecuteAction" @cancel="itemsSelected = []" />

  <LazyBaseConfirmModal v-if="showResetPassword" v-model="showResetPassword" :title="$t('users.reset_password')"
    :confirm-label="$t('common.confirm')" :cancel-label="$t('common.cancel')" color="error"
    :description="$t('users.reset_password_desc', [passwordUser?.name || passwordUser?.username])" @confirm="async () => {
      const newPass = await resetPassword(passwordUser._id, passwordUser?.username)
      if (newPass) showResetPassword = false
    }" />

  <LazySystemUsersChangePasswordModal v-if="passwordUser" v-model="showChangePassword" :user="passwordUser" />
  <LazySharedHistoryModal v-if="historyId" v-model="showHistory"
    :url="`/api/v1/admin/system/users/${historyId}/history`" />
  <LazySystemUsersSessionModal v-if="sessionsUser" v-model="showSessions" :user="sessionsUser" />

  <!-- Details Slideover -->
  <LazyBaseResponsiveSlideover v-model="showDetails" :title="$t('users.details')"
    :description="selectedItemForDetails ? (selectedItemForDetails.profile?.fullName || selectedItemForDetails.username) : ''"
    :ui="{ content: 'w-screen sm:max-w-4xl' }">
    <template #body>
      <LazySystemUsersUserDetails v-if="selectedItemForDetails" :user-id="selectedItemForDetails._id"
        :item="selectedItemForDetails" @close="showDetails = false" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton color="neutral" variant="ghost" icon="i-lucide-external-link" :label="$t('common.view_details')"
          :to="localePath(`/system/users/${selectedItemForDetails?._id}`)" target="_blank" />
        <UButton color="primary" variant="soft" icon="i-lucide-pencil" :label="$t('common.edit')"
          @click="onEdit(selectedItemForDetails); showDetails = false" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>

  <LazyBaseResponsiveSlideover v-if="staffInfoUser" v-model="showStaffInfo" :title="$t('users.professional_info')">
    <template #body>
      <SystemUsersStaffForm v-model="staffInfoUser" />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 p-4">
        <UButton :label="$t('common.update')" color="primary" variant="soft" :loading="loading.action"
          @click="onSaveStaffInfo" />
      </div>
    </template>
  </LazyBaseResponsiveSlideover>
</template>
