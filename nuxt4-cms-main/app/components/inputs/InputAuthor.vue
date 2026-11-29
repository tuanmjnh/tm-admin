<script setup lang="ts">
const props = defineProps<{
  modelValue: any
  placeholder?: string
  loading?: boolean
  params?: any
}>()

const emit = defineEmits(['update:modelValue'])

const { user: currentUser } = useAuth()

// Local state for search
const items = ref<any[]>([])
const searchLoading = ref(false)

// Handle search
const searchUsers = async (q?: string) => {
  searchLoading.value = true
  try {
    const res = await $api<IApiResponse<Models.User[]>>('/api/v1/admin/system/users/authors', {
      method: 'POST',
      body: { q, limit: 10, ...props.params }
    })
    const users = res.data || []
    const mapped = users.map((u: any) => ({
      ...u,
      label: u.profile?.fullName || u.name || u.username,
      value: u._id,
      avatar: typeof u.profile?.avatar === 'string' ? u.profile.avatar : (u.profile?.avatar?.url || u.avatar)
    }))
    if (!q) items.value = mapped
    return mapped
  } catch (e) {
    return []
  } finally {
    searchLoading.value = false
  }
}

const autoFill = () => {
  if (props.loading) return
  if (!props.modelValue && currentUser.value) {
    const u = currentUser.value
    const avatar = typeof u.profile?.avatar === 'string' ? u.profile.avatar : (u.profile?.avatar?.url || u.avatar)
    emit('update:modelValue', {
      userId: u._id || u.id,
      name: u.profile?.fullName || u.name || u.username,
      avatar,
      url: ''
    })
  }
}

onMounted(async () => {
  // Load initial list
  await searchUsers()

  // Auto-fill if empty
  autoFill()
})

// Also watch if currentUser was null on mount or parent was loading
watch([currentUser, () => props.loading], ([user, loading]) => {
  if (user && !loading) autoFill()
})

const selected = computed({
  get: () => {
    if (!props.modelValue) return null
    // If it's an object (metadata), ensure it has a label for USelectMenu
    const val = props.modelValue
    const label = val.name || val.label || val.fullName || val.profile?.fullName || val.username
    const avatar = val.avatar?.url || val.avatar || (typeof val.profile?.avatar === 'string' ? val.profile.avatar : val.profile?.avatar?.url)

    return {
      ...val,
      label: label || 'Unknown Author',
      avatar
    }
  },
  set: (val: any) => {
    if (!val) {
      emit('update:modelValue', null)
      return
    }

    // If selected from user list (it has _id from DB)
    if ((val._id || val.id) && !val.isManual) {
      const avatar = typeof val.profile?.avatar === 'string' ? val.profile.avatar : (val.profile?.avatar?.url || val.avatar)
      emit('update:modelValue', {
        userId: val._id || val.id,
        name: val.profile?.fullName || val.name || val.username,
        avatar,
        url: ''
      })
    } else {
      // Manual input or "created" item
      const name = val.label || val.fullName || (typeof val === 'string' ? val : '')
      emit('update:modelValue', {
        userId: 'manual', // Or omit if schema allows
        name,
        avatar: null,
        url: ''
      })
    }
  }
})

const onCreate = (val: string) => {
  // Trigger set() with a manual object
  selected.value = { label: val, fullName: val, isManual: true }
}
</script>

<template>
  <USelectMenu v-model="selected" :items="items" :search="searchUsers" searchable :loading="searchLoading" creatable
    :search-input="{ placeholder: $t('common.search'), icon: 'i-lucide-search' }" clear label-key="label"
    :placeholder="placeholder || $t('common.author')" class="w-full" @create="onCreate">
    <template #leading="{ ui }">
      <UAvatar v-if="selected?.avatar" :src="getImage(selected?.avatar)" :size="(ui.leadingAvatarSize() as any)"
        :class="ui.leadingAvatar()" />
      <UIcon v-else-if="selected?.isManual" name="i-lucide-user-pen" class="w-4 h-4 text-primary" />
      <UIcon v-else name="i-lucide-user" class="w-4 h-4 text-gray-400" />
    </template>

    <template #item-leading="{ item, ui }">
      <UAvatar v-if="item.avatar" :src="getImage(item.avatar)" :size="(ui.leadingAvatarSize() as any)" />
      <UIcon v-else name="i-lucide-user" class="size-4" />
    </template>

    <template #item-label="{ item }">
      <div class="flex flex-col text-left">
        <span class="font-medium truncate">{{ item.label }}</span>
        <span v-if="item.email" class="text-xs text-gray-500 truncate">{{ item.email }}</span>
      </div>
    </template>

    <template #create-item-label="{ item }">
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-plus" class="w-4 h-4 text-primary" />
        <span>{{ $t('common.custom_author') || 'Custom Author' }}: <strong>{{ item }}</strong></span>
      </div>
    </template>

    <template #empty>{{ $t('users.no_user_found') || 'No users found' }}</template>
  </USelectMenu>
</template>
