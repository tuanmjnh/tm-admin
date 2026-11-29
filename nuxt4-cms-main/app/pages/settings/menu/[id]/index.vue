<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const menuId = route.params.id as string

const { currentMenu } = useAdminMenu()
const { getLocalizedValue } = useContentLocale()

const showHistory = ref(false)
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 px-4 sm:px-6">
      <div class="flex items-center gap-2 truncate">
        <UButton :to="localePath('/settings/menu')" color="neutral" variant="ghost" icon="i-lucide-arrow-left" />
        <div class="flex flex-col min-w-0">
          <h1 class="text-base md:text-lg font-bold truncate leading-tight">{{ $t('menu.details') }}</h1>
          <div class="text-xs md:text-sm text-gray-500 font-medium truncate">
            {{ currentMenu ? getLocalizedValue(currentMenu.title) : '' }}
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UTooltip :text="$t('common.editing_log')">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            @click="showHistory = true" />
        </UTooltip>
        <UButton v-if="currentMenu" icon="i-lucide-list-tree" color="primary" variant="soft" :label="$t('menu.builder')"
          :to="localePath(`/settings/menu/${menuId}/builder`)" />
        <UButton v-if="currentMenu" icon="i-lucide-pencil" variant="soft" color="secondary" :label="$t('common.edit')"
          :to="localePath(`/settings/menu/${menuId}/edit`)" />
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <LazySystemMenuDetails :menu-id="menuId"
        @edit="(item: any) => navigateTo(localePath(`/settings/menu/${item._id}/edit`))"
        @builder="(item: any) => navigateTo(localePath(`/settings/menu/${item._id}/builder`))" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton v-if="currentMenu" icon="i-lucide-list-tree" color="primary" variant="soft"
        :to="localePath(`/settings/menu/${menuId}/builder`)" class="flex-1 justify-center" />
      <UButton v-if="currentMenu" icon="i-lucide-pencil" variant="soft" color="secondary"
        :to="localePath(`/settings/menu/${menuId}/edit`)" />
    </div>

    <LazySharedHistoryModal v-if="menuId" v-model="showHistory" :url="`/api/v1/admin/menu/${menuId}/history`" />
  </div>
</template>
