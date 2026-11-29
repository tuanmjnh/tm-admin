<script setup lang="ts">
const props = defineProps<{
  warehouseId: string
  warehouseName?: string
}>()

const emit = defineEmits(['updated', 'close'])

const { fetchWarehouseStaff, updateWarehouseStaff, loading } = useAdminWarehouse()
const { users, fetchUsers } = useAdminUser()
const { t } = useI18n()

const staffList = ref<any[]>([])
const selectedUserIds = ref<string[]>([])
const isLoading = ref(false)

const loadData = async () => {
  isLoading.value = true
  try {
    // Fetch current warehouse staff
    const currentStaff = await fetchWarehouseStaff(props.warehouseId)
    staffList.value = currentStaff
    selectedUserIds.value = currentStaff.map((s: any) => s._id)

    // Fetch all available users for selection
    await fetchUsers({ limit: 100, type: ['staff', 'hr', 'system'] })
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  loadData()
})

const availableUsers = computed(() => {
  return users.value.filter((u: any) =>
    u.type === 'staff' || u.type === 'hr' || u.type === 'system'
  )
})

// Staff that are not yet selected
const availableStaffOptions = computed(() => {
  return availableUsers.value
    .filter((u: any) => !selectedUserIds.value.includes(u._id))
    .map((u: any) => ({
      value: u._id,
      label: u.profile?.fullName || u.username,
      avatar: u.profile?.avatar,
      email: u.email,
      phone: u.profile?.phone
    }))
})

// Selected staff with full details
const selectedStaffList = computed(() => {
  return availableUsers.value.filter((u: any) => selectedUserIds.value.includes(u._id))
})

const selectedStaffToAdd = ref(null)

const handleAddStaff = (userId: string | null) => {
  if (userId && !selectedUserIds.value.includes(userId)) {
    selectedUserIds.value.push(userId)
  }
  // Reset selection
  nextTick(() => {
    selectedStaffToAdd.value = null
  })
}

const handleRemoveStaff = (userId: string) => {
  const index = selectedUserIds.value.indexOf(userId)
  if (index > -1) {
    selectedUserIds.value.splice(index, 1)
  }
}

const handleSave = async () => {
  const result = await updateWarehouseStaff(props.warehouseId, selectedUserIds.value)
  if (result) {
    emit('updated')
    emit('close')
  }
}

defineExpose({
  handleSave
})
</script>

<template>
  <div class="flex flex-col h-full">
    <div v-if="isLoading" class="flex justify-center py-8">
      <UIcon name="i-lucide-loader-2" class="animate-spin text-2xl" />
    </div>

    <template v-else>
      <!-- Search Header - Add Staff -->
      <div class="space-y-2 pb-4 border-b dark:border-gray-700">
        <label class="block text-sm font-medium">
          {{ $t('warehouses.select_staff') }}
        </label>
        <USelectMenu v-model="selectedStaffToAdd" :items="availableStaffOptions" searchable
          :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }"
          :placeholder="$t('hr.staff_select')" trailing-icon="i-lucide-user-plus" value-key="value" class="w-full"
          @update:model-value="handleAddStaff">
          <template #item-label="{ item }">
            <div class="flex items-center gap-2">
              <UAvatar v-if="item.avatar" :src="getImage(item.avatar)" :alt="item.label" size="xs" />
              <UAvatar v-else :alt="item.label" size="xs" />
              <div class="flex flex-col text-left">
                <span class="font-medium">{{ item.label }}</span>
                <span class="text-xs text-gray-500">{{ item.email }}</span>
              </div>
            </div>
          </template>
          <template #empty>{{ $t('common.no_data') }}</template>
        </USelectMenu>
      </div>

      <!-- Body - Selected Staff List -->
      <div class="flex-1 overflow-y-auto pt-4">
        <div v-if="selectedStaffList.length === 0" class="text-center py-8 text-gray-500">
          <UIcon name="i-lucide-users" class="text-4xl mb-2" />
          <p>{{ $t('warehouses.no_staff_selected') }}</p>
        </div>

        <div v-else class="space-y-3">
          <div v-for="staff in selectedStaffList" :key="staff._id"
            class="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
            <UAvatar v-if="staff.profile?.avatar" :src="getImage(staff.profile.avatar)"
              :alt="staff.profile?.fullName || staff.username" size="md" />
            <UAvatar v-else :alt="staff.profile?.fullName || staff.username" size="md" />

            <div class="flex-1 min-w-0">
              <div class="text-sm font-medium truncate">{{ staff.profile?.fullName || staff.username }}</div>
              <div class="text-xs text-gray-500 truncate">{{ staff.email }}</div>
              <div v-if="staff.profile?.phone" class="text-xs text-gray-500 truncate flex items-center gap-1 mt-1">
                <UIcon name="i-lucide-phone" class="w-3 h-3" />
                {{ staff.profile.phone }}
              </div>
            </div>

            <UTooltip :text="$t('common.remove')">
              <UButton icon="i-lucide-x" color="error" variant="ghost" size="sm"
                @click="handleRemoveStaff(staff._id)" />
            </UTooltip>
          </div>
        </div>
      </div>

      <!-- Summary Footer Info -->
      <div v-if="selectedStaffList.length > 0"
        class="pt-4 mt-4 border-t dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400">
        {{ $t('warehouses.staff_selected', { count: selectedStaffList.length }) }}
      </div>
    </template>
  </div>
</template>
