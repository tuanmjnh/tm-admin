<script setup lang="ts">
const { user, fetchUser, updateProfile } = useAuth()
const router = useRouter()
const route = useRoute()
onMounted(() => {
  fetchUser()
})
const socialLinks = computed(() => user.value?.profile?.social || [])
const onUpdateSocial = async (val: any[]) => {
  await updateProfile({ social: val })
}

const items = computed(() => {
  const tabs = [
    { label: $t('profile.overview'), slot: 'overview', icon: 'i-lucide-user' },
    { label: $t('profile.personal_info'), slot: 'info', icon: 'i-lucide-file-text' }
  ]

  if (user.value?.type === 'customer') {
    tabs.push({ label: $t('profile.addresses'), slot: 'addresses', icon: 'i-lucide-map-pin' })
  }

  tabs.push(
    { label: $t('common.social_links'), slot: 'social', icon: 'i-lucide-share-2' },
    { label: $t('profile.security'), slot: 'security', icon: 'i-lucide-shield-check' },
    { label: $t('common.active_sessions'), slot: 'active_sessions', icon: 'i-lucide-shield-ellipsis' },
    { label: $t('common.notifications'), slot: 'notifications', icon: 'i-lucide-bell' }
  )

  return tabs
})

const tab = computed({
  get: () => {
    const t = route.query.tab as string
    const index = items.value.findIndex(item => item.slot === t)
    return String(index !== -1 ? index : 0)
  },
  set: (val: number) => {
    router.replace({
      query: {
        ...route.query,
        tab: items.value[val]?.slot
      }
    })
  }
})
</script>

<template>
  <div class="flex flex-col h-full min-h-0 relative overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 shrink-0 h-16 sm:h-20 px-4 sm:px-6">
      <div class="flex items-center gap-2 truncate">
        <div class="flex flex-col min-w-0 text-primary">
          <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
            {{ $t('settings.profile_title') }}
          </h1>
          <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
            {{ $t('settings.profile_desc') }}
          </div>
        </div>
      </div>
    </div>

    <div class="flex-1 flex flex-col min-h-0">
      <!-- Vertical Tabs Layout -->
      <UTabs v-model="tab" :items="items" class="flex-1 flex flex-col min-h-0"
        :ui="{ list: 'px-4 sm:px-6 flex-nowrap overflow-x-auto scrollbar-hide shrink-0', trigger: 'flex-shrink-0', content: 'flex-1 min-h-0 overflow-y-auto custom-scrollbar py-4 sm:py-6 px-4 sm:px-6 pb-24' }">
        <template #overview>
          <div class="flex-1 min-w-0">
            <LazyProfileOverview v-if="user" :user="user" />
          </div>
        </template>
        <template #info>
          <div class="flex-1 min-w-0">
            <LazyProfilePersonalInfo v-if="user" :user="user" @update="fetchUser" />
          </div>
        </template>
        <template #addresses>
          <div class="flex-1 min-w-0">
            <LazyProfileAddressBook v-if="user" :addresses="user.customer?.addresses || []" @update="fetchUser" />
          </div>
        </template>
        <template #social>
          <div class="flex-1 min-w-0">
            <LazySharedSocialLinks :model-value="socialLinks" @update:model-value="onUpdateSocial" />
          </div>
        </template>
        <template #security>
          <div class="flex-1 min-w-0 space-y-6">
            <LazyProfileSecurityPassword v-if="user" :user="user" />
            <LazyProfileSecurityPasskeys v-if="user" :user="user" />
            <LazyProfileSecurityTwoFactor v-if="user" :user="user" @update="fetchUser" />
          </div>
        </template>
        <template #active_sessions>
          <div class="flex-1 min-w-0">
            <LazyProfileSecuritySessions v-if="user" :user="user" />
          </div>
        </template>
        <template #notifications>
          <div class="flex-1 min-w-0">
            <LazyNotificationPushSettings />
          </div>
        </template>
      </UTabs>
    </div>
  </div>
  <!-- Absolute Footer (Glassmorphism) -->
  <!-- <div
    class="absolute w-full -bottom-0.5 left-0 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md flex items-center justify-end gap-3 shadow-[0_-10px_20px_-5px_rgba(0,0,0,0.05)] border-t border-gray-200 dark:border-gray-800 py-3 px-[15px]">
    <div class="flex w-full items-center justify-between gap-2 text-[11px] sm:text-xs text-gray-500 font-medium">
      <span>{{ user?.profile?.fullName }}</span>
      <span>@{{ user?.username }}</span>
    </div>
  </div> -->
</template>
