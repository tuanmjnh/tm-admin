<script setup lang="ts">
const { isThemeCustomizerOpen, isSettingsOpen } = useDashboard()
const { user, logout } = useAuth()

const items = computed(() => [
  // [
  //   {
  //     label: user.value?.name || 'User',
  //     avatar: { src: user.value?.avatar?.url },
  //     type: 'label',
  //     ui: { label: 'cursor-pointer' }
  //   }
  // ],
  [
    {
      label: $t('settings.profile'),
      icon: 'i-lucide-user',
      to: '/profile'
    },
    {
      label: $t('common.settings'),
      icon: 'i-lucide-settings',
      onSelect: () => { isSettingsOpen.value = true }
    },
    {
      label: $t('setting.theming'),
      icon: 'i-lucide-palette',
      onSelect: () => { isThemeCustomizerOpen.value = true }
    }
  ],
  [
    {
      label: $t('users.logout'),
      icon: 'i-lucide-log-out',
      onSelect: () => logout()
    }
  ]
])
</script>

<template>
  <UDropdownMenu :items="items" :popper="{ placement: 'right-start' }" arrow :modal="false"
    :ui="{ item: 'cursor-pointer' }">
    <UButton color="neutral" variant="ghost" class="w-full justify-start">
      <UAvatar :src="getImage(user?.profile?.avatar)" :alt="user?.profile?.fullName" size="2xs" />
      <span class="text-xs truncate text-gray-700 dark:text-gray-200 font-medium">{{ user?.profile?.fullName }}</span>
    </UButton>
  </UDropdownMenu>
</template>
