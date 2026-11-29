<script setup lang="ts">
const { user } = useAuth()
const localePath = useLocalePath()

// Redirect based on user type
watchEffect(() => {
  if (user.value?.type === 'customer') {
    navigateTo(localePath('/customer'))
  } else if (user.value?.type === 'supplier') {
    navigateTo(localePath('/supplier'))
  }
})
</script>

<template>
  <div v-if="!user" class="h-full flex items-center justify-center min-h-[50vh]">
    <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin text-primary-500" />
    <span class="ml-2 text-gray-500">{{ $t('common.loading') }}...</span>
  </div>
  <div v-else-if="user?.type !== 'customer' && user?.type !== 'supplier'" class="h-full flex flex-col overflow-hidden">
    <LazyDashboardAdmin />
  </div>
  <div v-else class="flex items-center justify-center min-h-[50vh]">
    <UIcon name="i-lucide-loader-2" class="w-8 h-8 animate-spin" />
  </div>
</template>
