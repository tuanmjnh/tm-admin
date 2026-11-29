<script setup lang="ts">
const props = defineProps<{
  modelValue?: string[] | string
  excludeIds?: string[] | string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const { t } = useI18n()
const { users, loading, canLoadMore, fetchUsers } = useAdminUser()

// Selection state
const selected = ref<Models.User[]>([])

// Filter state
const search = ref('')
const searchDebounced = useDebounce(search, 500)

// Load users
const loadData = async (reset = false) => {
  await fetchUsers({
    q: search.value,
    isDeleted: false,
    sort: { createdAt: -1 }
  }, reset)
}

// Initial load
onMounted(() => {
  if (users.value.length === 0) {
    loadData(true)
  }
})

// Watch search
watch(searchDebounced, () => {
  loadData(true)
})

// Handle selection toggle
const toggleSelection = (user: Models.User) => {
  const index = selected.value.findIndex(u => u._id === user._id)
  let newSelected = [...selected.value]

  if (index === -1) {
    newSelected.push(user)
  } else {
    newSelected.splice(index, 1)
  }

  selected.value = newSelected

  // Emit formatted string (comma separated IDs)
  const ids = newSelected.map(u => u._id).join(',')
  emit('update:modelValue', ids)
}

// Sync props to internal state
watch(() => props.modelValue, (val) => {
  if (!val) {
    selected.value = []
    return
  }

  const ids = typeof val === 'string' ? val.split(',').map(s => s.trim()) : val
  // We can only show selected if they are in the loaded list OR if we fetch them.
  // Ideally, for a robust picker, we should fetch selected items specifically if missing.
  // For now, we rely on the list.
  // Optimization: If needed, we could separate "Selected" list from "Search Results".

  // Map ids to user objects from current list if available
  const newSelected: Models.User[] = []

  ids.forEach(id => {
    const found = users.value.find(u => u._id === id) || selected.value.find(u => u._id === id)
    if (found) newSelected.push(found)
  })

  selected.value = newSelected
}, { immediate: true })

const isSelected = (user: Models.User) => {
  return selected.value.some(u => u._id === user._id)
}
</script>

<template>
  <div class="flex flex-col h-full">
    <!-- Header / Filter -->
    <div class="p-4 border-b border-gray-200 dark:border-gray-800">
      <UInput v-model="search" icon="i-lucide-search" :placeholder="$t('common.search')" autofocus class="w-full" />
    </div>

    <!-- List -->
    <div class="flex-1 overflow-y-auto min-h-0 p-2 space-y-1">
      <template v-if="loading.list && users.length === 0">
        <div class="py-12 flex justify-center">
          <UIcon name="i-lucide-loader-2" class="animate-spin w-6 h-6 text-gray-400" />
        </div>
      </template>

      <template v-else-if="users.length === 0">
        <div class="py-12 text-center text-gray-500 text-sm">
          {{ $t('common.no_data') }}
        </div>
      </template>

      <div v-for="user in users" :key="user._id"
        class="flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors"
        :class="isSelected(user) ? 'bg-primary-50 dark:bg-primary-900/10' : 'hover:bg-gray-50 dark:hover:bg-gray-800'"
        @click="toggleSelection(user)">
        <UCheckbox :model-value="isSelected(user)" @update:model-value="toggleSelection(user)" />
        <UAvatar :src="getImage(user.profile?.avatar)" :alt="user.profile?.fullName || user.username" size="sm" />
        <div class="min-w-0 flex-1">
          <div class="font-medium truncate text-sm text-gray-900 dark:text-white">
            {{ user.profile?.fullName || user.username }}
          </div>
          <div class="truncate text-xs text-gray-500">
            {{ user.email }}
          </div>
        </div>
      </div>

      <!-- Load More -->
      <div v-if="canLoadMore" class="pt-2 flex justify-center">
        <UButton size="xs" variant="ghost" :loading="loading.list" @click="loadData(false)">
          {{ $t('common.load_more') }}
        </UButton>
      </div>
    </div>
  </div>
</template>
