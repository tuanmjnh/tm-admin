<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const { fetchUser, loading } = useAdminUser()

const userId = route.params.id as string
const userData = ref<any>(null)
const showHistory = ref(false)

onMounted(async () => {
  const data = await fetchUser(userId)
  if (data) userData.value = data
})
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 px-[15px]">
      <div class="flex items-center gap-2 truncate">
        <UButton :to="localePath('/system/users')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('users.details') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ userData ? (userData.profile?.fullName || userData.username) : '' }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UTooltip :text="$t('common.editing_log')">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            @click="showHistory = true" />
        </UTooltip>
        <UButton v-if="userData" icon="i-lucide-pencil" variant="soft" :label="$t('common.edit')"
          :to="localePath(`/system/users/${userData._id}/edit`)" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <div v-if="loading.item && !userData" class="space-y-4">
        <USkeleton class="h-8 w-1/3" />
        <USkeleton class="h-64 w-full" />
      </div>
      <LazySystemUsersUserDetails v-else-if="userData" :user-id="userData._id" :item="userData" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton v-if="userData" icon="i-lucide-pencil" variant="soft" :label="$t('common.edit')"
        :to="localePath(`/system/users/${userData._id}/edit`)" class="flex-1 justify-center" />
    </div>
    <LazySharedHistoryModal v-if="userId" v-model="showHistory" :url="`/api/v1/admin/system/users/${userId}/history`" />
  </div>
</template>
