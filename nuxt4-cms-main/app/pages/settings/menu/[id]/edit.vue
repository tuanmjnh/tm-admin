<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const paramsId = route.params.id as string

const { fetchMenu, saveMenu, currentMenu } = useAdminMenu()
const { getLocalizedValue } = useContentLocale()

const loading = ref(false)
const showHistory = ref(false)
const formRef = ref()
const form = ref<any>({
  title: {},
  slug: {},
  position: 'header',
  isActive: true
})

const fetchData = async () => {
  try {
    await fetchMenu(paramsId)
    if (currentMenu.value) {
      const m = currentMenu.value as any
      form.value = {
        _id: m._id,
        title: m.title || {},
        slug: m.slug || {},
        position: m.position || 'header',
        isActive: m.isActive ?? true
      }
    }
  } catch (e: any) {
    navigateTo(localePath('/settings/menu'))
  }
}

const updateMenu = async () => {
  loading.value = true
  try {
    const res = await saveMenu({ _id: paramsId, ...form.value } as any)
    if (res) navigateTo(localePath(`/settings/menu/${paramsId}`))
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
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 px-4 sm:px-6">
      <div class="flex items-center gap-2 truncate">
        <UButton :to="localePath(`/settings/menu/${paramsId}`)" color="neutral" variant="ghost"
          icon="i-lucide-arrow-left" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1
              class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary leading-tight">
              {{ $t('common.edit') }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-medium truncate">
              {{ currentMenu ? getLocalizedValue(currentMenu.title) : '' }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UTooltip :text="$t('common.editing_log')" v-if="paramsId">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            @click="showHistory = true" />
        </UTooltip>
        <UTooltip :text="$t('menu.builder')">
          <UButton icon="i-lucide-list-tree" variant="soft" color="info" :label="$t('menu.builder')"
            :to="localePath(`/settings/menu/${paramsId}/builder`)" />
        </UTooltip>
        <UTooltip :text="$t('common.update')">
          <UButton color="primary" variant="soft" :loading="loading" icon="i-lucide-cloud-check"
            :label="$t('common.update')" @click="formRef?.submit()" />
        </UTooltip>
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-4 sm:p-6 pb-20">
      <LazySystemMenuMainForm ref="formRef" v-model="form" @submit="updateMenu" />
    </div>

    <!-- Mobile Sticky Footer (Glassmorphism) -->
    <div
      class="md:hidden fixed -bottom-1 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl border-t border-gray-200 dark:border-gray-800">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton icon="i-lucide-list-tree" variant="soft" color="info"
        :to="localePath(`/settings/menu/${paramsId}/builder`)" />
      <UButton type="submit" color="primary" variant="soft" :loading="loading" icon="i-lucide-cloud-check"
        :label="$t('common.update')" class="flex-1 justify-center" @click="formRef?.submit()" />
    </div>
  </div>

  <LazySharedHistoryModal v-if="paramsId" v-model="showHistory" :url="`/api/v1/admin/menu/${paramsId}/history`" />
</template>
