<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const { getLocalizedValue } = useContentLocale()
const { getInitialFormData, getPostFormData, savePost, fetchPost, loading: storeLoading } = useAdminPost()
const showHistory = ref(false)
const form = ref<Models.Content>(getInitialFormData())
const formComponent = ref()
const paramsId = route.params.id as string

// Fetch Post Data
const data = await fetchPost(paramsId)
if (!data) {
  await navigateTo(localePath('/content/posts'))
} else {
  form.value = getPostFormData(data)
}

const handleUpdate = async () => {
  // loading.value = true // Handled by storeLoading if using composable fully, but we are mixing `savePost` with local loading ref?
  // savePost handles store loading. Let's use that.

  const success = await savePost(form.value)
  if (success) await navigateTo(localePath('/content/posts'))
}
</script>

<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Sticky Header -->
    <div
      class="sticky top-0 z-20 py-3 sm:py-5 bg-white/10 dark:bg-gray-900/10 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2 min-w-0">
        <UButton :to="localePath('/content/posts')" color="neutral" variant="ghost" icon="i-lucide-arrow-left"
          class="shrink-0" />
        <div class="flex items-center gap-2 truncate">
          <div class="flex flex-col min-w-0 text-primary">
            <h1 class="text-lg md:text-xl font-bold truncate tracking-tight uppercase italic text-primary">
              {{ $t('common.edit') }} {{ $t('content.posts').toLowerCase() }}
            </h1>
            <div class="text-xs md:text-sm text-gray-500 font-normal truncate">
              {{ getLocalizedValue(form.title) }}
            </div>
          </div>
        </div>
      </div>
      <!-- Desktop Actions -->
      <div class="hidden md:flex justify-end items-center gap-2">
        <UTooltip :text="$t('common.editing_log')">
          <UButton color="secondary" variant="soft" icon="i-lucide-history" :label="$t('common.history')"
            :ui="{ label: 'hidden md:block' }" @click="showHistory = true" />
        </UTooltip>
        <UTooltip :text="$t('common.details')">
          <UButton icon="i-lucide-eye" variant="soft" color="info" :label="$t('common.details')"
            :to="localePath(`/content/posts/${route.params.id}`)" />
        </UTooltip>
        <UTooltip :text="$t('common.update')">
          <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.update')"
            :loading="storeLoading.action" @click="formComponent?.submit()" />
        </UTooltip>
      </div>
    </div>

    <!-- Scrollable Content -->
    <div class="flex-1 overflow-y-auto p-3 sm:p-5 pb-16">
      <div v-if="storeLoading.item" class="flex justify-center p-8">
        <UIcon name="i-lucide-loader-2" class="animate-spin w-8 h-8" />
      </div>
      <LazyContentPosts v-else-if="form._id" ref="formComponent" v-model="form" :loading="storeLoading.action"
        @submit="handleUpdate" />
    </div>

    <!-- Mobile Sticky Footer -->
    <div
      class="md:hidden fixed -bottom-0.5 left-0 right-0 z-50 py-3 px-5 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md flex items-center justify-between gap-3 shadow-2xl">
      <UButton color="secondary" variant="soft" icon="i-lucide-history" @click="showHistory = true" />
      <UButton icon="i-lucide-eye" variant="soft" color="info" :to="localePath(`/content/posts/${route.params.id}`)" />
      <UButton icon="i-lucide-settings" color="neutral" variant="soft" :label="$t('common.settings')"
        @click="formComponent?.openSidebar()" class="flex-1 justify-center" />
      <UButton icon="i-lucide-cloud-check" variant="soft" :label="$t('common.update')" :loading="storeLoading.action"
        @click="formComponent?.submit()" class="flex-1 justify-center" />
    </div>
  </div>
  <LazySharedHistoryModal v-if="paramsId" v-model="showHistory"
    :url="`/api/v1/admin/content/posts/${paramsId}/history`" />
</template>
