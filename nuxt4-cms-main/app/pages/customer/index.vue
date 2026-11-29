<script setup lang="ts">
definePageMeta({ layout: 'customer' })
const loading = false
</script>

<template>
  <div class="h-full flex flex-col overflow-hidden relative">
    <LazyDashboardCustomer />
  </div>
  <!-- Absolute Footer (Glassmorphism) -->
  <LazySharedAbsoluteFooter class="flex md:hidden">
    <template #left>
      <div v-if="loading" class="flex items-center gap-1.5 text-primary-500">
        <UIcon name="i-lucide-loader-2" class="animate-spin size-3.5" />
        <span class="hidden sm:inline text-xs font-medium">{{ $t('common.loading_text') }}</span>
      </div>
    </template>
    <template #right>
      <div class="flex items-center gap-2">
        <UButton to="/customer/items" color="primary" variant="soft" icon="i-heroicons-shopping-bag"
          class="flex md:hidden h-8" :label="$t('portal.start_shopping')" />
      </div>
    </template>
  </LazySharedAbsoluteFooter>
</template>
