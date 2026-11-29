<script setup lang="ts">
const localePath = useLocalePath()
const { saveUser, getInitialFormData } = useAdminUser()
const { fetchOptions: fetchRoleOptions, store: roleStore } = useAdminRole()
const { duplicateState, clearDuplicateData } = useDuplicateData()
const formRef = ref()
const loading = ref(false)
const form = ref(getInitialFormData())
const roles = ref<any[]>([])
const roleOptions = computed(() => roles.value)

const fetchData = async () => {
  try {
    await fetchRoleOptions()
    roles.value = roleStore.options || []

    // Set default role if available, respecting the current type
    if (roles.value.length > 0 && !form.value.roleId) {
      const currentType = form.value.type || 'system'
      const validRoles = roles.value.filter((r: any) =>
        !r.types || r.types.length === 0 || r.types.includes(currentType)
      )

      const targetRole = validRoles.find((r: any) => r.isDefault) || validRoles[0] || roles.value[0]
      if (targetRole) {
        form.value.roleId = targetRole._id
      }
    }
  } catch (error) {
    console.error('Error fetching data:', error)
  }
}

// Check for duplicate data (Synchronous in setup)
if (duplicateState.value) {
  const source = duplicateState.value as any
  form.value = {
    ...getInitialFormData(),
    type: source.type || 'system',
    username: '', // Unique
    email: '', // Unique
    password: '', // Required new
    roleId: typeof source.roleId === 'string' ? source.roleId : source.roleId?._id,
    warehouseId: typeof source.warehouseId === 'string' ? source.warehouseId : source.warehouseId?._id,
    supplierId: typeof source.supplierId === 'string' ? source.supplierId : source.supplierId?._id,
    profile: {
      ...getInitialFormData().profile,
      fullName: source.profile?.fullName || source.name || '',
      phone: source.profile?.phone || '',
      gender: source.profile?.gender || 'other',
      birthday: source.profile?.birthday,
      address: source.profile?.address || '',
      bio: source.profile?.bio || '',
      city: source.profile?.city || '',
      country: source.profile?.country || 'Vietnam',
      avatar: source.profile?.avatar || source.avatar
    },
    isActive: source.isActive
  }

  if (form.value.profile.fullName) {
    form.value.profile.fullName = `${form.value.profile.fullName} (Copy)`
  }
  clearDuplicateData()
}

const createUser = async () => {
  loading.value = true
  try {
    const res = await saveUser(form.value)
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
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('common.create') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ $t('users.create') }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UButton color="primary" variant="soft" :loading="loading" icon="i-lucide-cloud-check"
          :label="$t('common.create')" @click="formRef?.submit()" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <LazySystemUsersMainForm ref="formRef" v-model="form" :role-options="roleOptions" @submit="createUser" />
    </div>

    <!-- Mobile Sticky Footer (Glassmorphism) -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton icon="i-lucide-cloud-check" color="primary" variant="soft" :loading="loading"
        :label="$t('common.create')" class="flex-1 justify-center" @click="formRef?.submit()" />
    </div>
  </div>
</template>
