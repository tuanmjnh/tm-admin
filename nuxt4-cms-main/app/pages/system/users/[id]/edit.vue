<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const paramsId = route.params.id as string

const { fetchUser, saveUser, user } = useAdminUser()
const { fetchOptions: fetchRoleOptions, store: roleStore } = useAdminRole()

const loading = ref(false)
const showHistory = ref(false)
const formRef = ref()
const form = ref<any>({
  username: '',
  email: '',
  type: 'system',
  roleId: undefined,
  profile: {
    fullName: '',
    phone: '',
    gender: 'other',
    birthday: undefined,
    address: '',
    bio: '',
    city: '',
    country: 'Vietnam',
    avatar: undefined
  },
  isActive: true,
  isDeleted: false
})

const roles = ref<Models.Role[]>([])
const roleOptions = computed(() => roles.value)

const fetchData = async () => {
  try {
    const [userData] = await Promise.all([
      fetchUser(paramsId),
      fetchRoleOptions()
    ])
    if (userData) {
      const u = userData as any
      form.value = {
        _id: u._id,
        username: u.username,
        email: u.email,
        type: u.type || 'system',
        roleId: u.roleId?._id || u.roleId,
        profile: {
          fullName: u.profile?.fullName || '',
          phone: u.profile?.phone || '',
          gender: u.profile?.gender || 'other',
          birthday: u.profile?.birthday,
          address: u.profile?.address || '',
          bio: u.profile?.bio || '',
          city: u.profile?.city || '',
          country: u.profile?.country || 'Vietnam',
          avatar: u.profile?.avatar
        },
        isActive: u.isActive,
        isDeleted: u.isDeleted || false
      }
    }

    roles.value = roleStore.options || []
  } catch (e: any) {
    navigateTo(localePath('/system/users'))
  }
}

const updateUser = async () => {
  loading.value = true
  try {
    const res = await saveUser({ _id: paramsId, ...form.value } as any)
    if (res) navigateTo(localePath('/system/users'))
  } catch (e: any) {
    // Error handled in composable
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2 truncate">
        <UButton :to="localePath('/system/users')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <UAvatar :src="getImage(form.profile?.avatar) || undefined" :alt="form.profile?.fullName" size="sm" />
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ form.profile?.fullName }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ form.email }}
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UTooltip :text="$t('common.editing_log')" v-if="paramsId">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            @click="showHistory = true" />
        </UTooltip>
        <UTooltip :text="$t('common.details')">
          <UButton icon="i-lucide-eye" variant="soft" color="info" :label="$t('common.details')"
            :to="localePath(`/system/users/${route.params.id}`)" />
        </UTooltip>
        <UTooltip :text="$t('common.update')">
          <UButton color="primary" variant="soft" :loading="loading" icon="i-lucide-cloud-check"
            :label="$t('common.update')" @click="formRef?.submit()" />
        </UTooltip>
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <LazySystemUsersMainForm ref="formRef" v-model="form" :role-options="roleOptions" is-editing
        @submit="updateUser" />
    </div>

    <!-- Mobile Sticky Footer (Glassmorphism) -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton icon="i-lucide-eye" variant="soft" color="info" :to="localePath(`/system/users/${route.params.id}`)" />
      <UButton type="submit" color="primary" variant="soft" :loading="loading" icon="i-lucide-cloud-check"
        :label="$t('common.update')" class="flex-1 justify-center" @click="formRef?.submit()" />
    </div>
  </div>
  <LazySharedHistoryModal v-if="paramsId" v-model="showHistory"
    :url="`/api/v1/admin/system/users/${paramsId}/history`" />
</template>
